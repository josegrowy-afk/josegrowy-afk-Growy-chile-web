import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import type { ServerFirestoreDb } from './firebaseServerClient';
import {
  checkEquilibrioPurchaseConflict,
  computeNonDestructiveSubscriptionPatch,
  evaluateServerAccessStatus,
} from './accessControl';
import {
  createMercadoPagoCheckoutOrder,
  processConfirmedOrderFromMercadoPago,
  retryExcelDeliveryForOrder,
  sanitizeAndPriceCheckoutItems,
} from './mercadoPagoOrders';
import {
  handleEquilibrioNonApprovedStatus,
  recordUnmatchedPaymentInFirestore,
} from './equilibrioPayments';

/**
 * Firestore in-memory mínimo para probar transacciones, idempotencia y entrega de excel_lite.
 */
function createInMemoryFirestore(seed: Record<string, Record<string, Record<string, unknown>>>) {
  const store = new Map<string, Map<string, Record<string, unknown>>>();
  for (const [colName, docs] of Object.entries(seed)) {
    const colMap = new Map<string, Record<string, unknown>>();
    for (const [id, data] of Object.entries(docs)) {
      colMap.set(id, structuredClone(data));
    }
    store.set(colName, colMap);
  }

  const getColMap = (colName: string) => {
    let m = store.get(colName);
    if (!m) {
      m = new Map();
      store.set(colName, m);
    }
    return m;
  };

  const applyMerge = (
    target: Record<string, unknown>,
    patch: Record<string, unknown>
  ): Record<string, unknown> => {
    const next = { ...target };
    for (const [k, v] of Object.entries(patch)) {
      // Handle delete sentinel from both firebase/firestore deleteField() and firebase-admin FieldValue.delete()
      const isDeleteSentinel =
        v !== null &&
        typeof v === 'object' &&
        (v.constructor?.name === 'DeleteTransform' ||
          (v as { _methodName?: unknown })._methodName === 'deleteField' ||
          (v as { constructor?: { name?: string } }).constructor?.name === 'DeleteFieldValueImpl');
      if (isDeleteSentinel) {
        delete next[k];
      } else {
        next[k] = structuredClone(v);
      }
    }
    return next;
  };

  const makeRef = (colName: string, id: string) => ({
    __col: colName,
    __id: id,
    async get() {
      const data = getColMap(colName).get(id);
      return {
        exists: data !== undefined,
        id,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
      const col = getColMap(colName);
      if (options?.merge && col.has(id)) {
        col.set(id, applyMerge(col.get(id)!, data));
      } else {
        col.set(id, applyMerge({}, data));
      }
    },
    async update(patch: Record<string, unknown>) {
      const col = getColMap(colName);
      if (!col.has(id)) {
        throw new Error(`Document ${colName}/${id} not found`);
      }
      col.set(id, applyMerge(col.get(id)!, patch));
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc(id: string) {
          return makeRef(colName, id);
        },
      };
    },
    async runTransaction<T>(fn: (tx: {
      get: (ref: ReturnType<typeof makeRef>) => ReturnType<ReturnType<typeof makeRef>['get']>;
      set: (
        ref: ReturnType<typeof makeRef>,
        data: Record<string, unknown>,
        options?: { merge?: boolean }
      ) => void;
      update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => void;
    }) => Promise<T>): Promise<T> {
      const writes: Array<() => void> = [];
      const tx = {
        get: (ref: ReturnType<typeof makeRef>) => ref.get(),
        set: (
          ref: ReturnType<typeof makeRef>,
          data: Record<string, unknown>,
          options?: { merge?: boolean }
        ) => {
          writes.push(() => {
            const col = getColMap(ref.__col);
            if (options?.merge && col.has(ref.__id)) {
              col.set(ref.__id, applyMerge(col.get(ref.__id)!, data));
            } else {
              col.set(ref.__id, applyMerge({}, data));
            }
          });
        },
        update: (ref: ReturnType<typeof makeRef>, patch: Record<string, unknown>) => {
          writes.push(() => {
            const col = getColMap(ref.__col);
            if (!col.has(ref.__id)) {
              throw new Error(`Document ${ref.__col}/${ref.__id} not found`);
            }
            col.set(ref.__id, applyMerge(col.get(ref.__id)!, patch));
          });
        },
      };
      const result = await fn(tx);
      for (const w of writes) w();
      return result;
    },
  };

  return {
    db: db as unknown as ServerFirestoreDb,
    readDoc: (colName: string, id: string) => getColMap(colName).get(id),
  };
}

test('Punto 1: excel_lite se entrega una sola vez y es idempotente ante webhooks repetidos', async () => {
  const { db, readDoc } = createInMemoryFirestore({
    orders: {
      ord_excel_1: {
        id: 'ord_excel_1',
        externalReference: 'ord_excel_1',
        estado: 'pendiente',
        email: 'camila@ejemplo.cl',
        buyerName: 'Camila Rojas',
        items: [{ id: 'excel_lite', title: 'Equilibrio Lite Excel', unit_price: '4990', quantity: 1 }],
        totalAmountClp: 4990,
        totalAmountStr: '4990',
        currency: 'CLP',
        deliveryStatus: 'pendiente_pago',
      },
    },
  });

  let sendCount = 0;
  const fulfillExcel = async (input: { orderId: string }) => {
    sendCount += 1;
    return {
      ok: true,
      status: 'entregada' as const,
      licenseId: 'GROWY-TEST1234',
      message: `Enviado ${input.orderId}`,
    };
  };

  const mpOrder = {
    status: 'processed',
    status_detail: 'accredited',
    external_reference: 'ord_excel_1',
    total_amount: '4990',
  };

  const first = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_order_101',
    mpOrder,
    baseUrl: 'https://growychile.cl',
    deps: {
      db,
      fulfillExcel,
      generateLicenseId: async () => 'GROWY-TEST1234',
      now: () => new Date('2026-12-27T12:00:00Z'),
    },
  });

  assert.equal(first.status, 200);
  assert.equal(first.body.paid, true);
  assert.equal(first.body.excelDeliveryStatus, 'entregada');
  assert.equal(sendCount, 1);

  const savedOrder = readDoc('orders', 'ord_excel_1');
  assert.equal(savedOrder?.estado, 'pagado');
  assert.equal(savedOrder?.deliveryStatus, 'entregada');
  assert.equal(savedOrder?.excelOrderId, 'ex_ord_excel_1');

  const savedExcelOrder = readDoc('excelOrders', 'ex_ord_excel_1');
  assert.equal(savedExcelOrder?.status, 'pagada');
  assert.equal(savedExcelOrder?.licenseId, 'GROWY-TEST1234');
  assert.equal(savedExcelOrder?.email, 'camila@ejemplo.cl');

  // Reintento del mismo webhook: NO debe volver a enviar el correo
  const second = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_order_101',
    mpOrder,
    baseUrl: 'https://growychile.cl',
    deps: {
      db,
      fulfillExcel,
      generateLicenseId: async () => 'GROWY-OTHER999',
      now: () => new Date('2026-12-27T12:05:00Z'),
    },
  });

  assert.equal(second.status, 200);
  assert.equal(second.body.alreadyProcessed, true);
  assert.equal(sendCount, 1);
});

test('Punto 1: si falla el envío del Excel, el pedido sigue pagado con entrega_pendiente y permite reintentar', async () => {
  const { db, readDoc } = createInMemoryFirestore({
    orders: {
      ord_excel_fail: {
        id: 'ord_excel_fail',
        externalReference: 'ord_excel_fail',
        estado: 'pendiente',
        email: 'diego@ejemplo.cl',
        buyerName: 'Diego Soto',
        items: [{ id: 'excel_lite', title: 'Equilibrio Lite Excel', unit_price: '4990', quantity: 1 }],
        totalAmountClp: 4990,
        totalAmountStr: '4990',
        currency: 'CLP',
        deliveryStatus: 'pendiente_pago',
      },
    },
  });

  const webhookResult = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_order_fail',
    mpOrder: {
      status: 'processed',
      status_detail: 'accredited',
      external_reference: 'ord_excel_fail',
      total_amount: '4990',
    },
    baseUrl: 'https://growychile.cl',
    deps: {
      db,
      fulfillExcel: async () => ({
        ok: false,
        status: 'error_envio',
        licenseId: 'GROWY-FAIL1234',
        message: 'RESEND_API_KEY temporalmente no disponible',
      }),
      generateLicenseId: async () => 'GROWY-FAIL1234',
      now: () => new Date('2026-12-27T12:00:00Z'),
    },
  });

  assert.equal(webhookResult.status, 200);
  assert.equal(webhookResult.body.paid, true);
  assert.equal(webhookResult.body.excelDeliveryStatus, 'entrega_pendiente');

  const afterFail = readDoc('orders', 'ord_excel_fail');
  assert.equal(afterFail?.estado, 'pagado');
  assert.equal(afterFail?.deliveryStatus, 'entrega_pendiente');
  assert.ok(String(afterFail?.lastDeliveryError || '').includes('RESEND_API_KEY'));

  // Reintento exitoso
  const retryResult = await retryExcelDeliveryForOrder({
    orderId: 'ord_excel_fail',
    baseUrl: 'https://growychile.cl',
    deps: {
      db,
      fulfillExcel: async () => ({
        ok: true,
        status: 'entregada',
        licenseId: 'GROWY-FAIL1234',
        message: 'Archivo reenviado correctamente',
      }),
      now: () => new Date('2026-12-27T12:15:00Z'),
    },
  });

  assert.equal(retryResult.ok, true);
  assert.equal(retryResult.deliveryStatus, 'entregada');

  const afterRetry = readDoc('orders', 'ord_excel_fail');
  assert.equal(afterRetry?.estado, 'pagado');
  assert.equal(afterRetry?.deliveryStatus, 'entregada');
  assert.equal(afterRetry?.lastDeliveryError, undefined);
});

test('Punto 2: validación de vencimiento con hora del servidor y exenciones para usuarios antiguos', () => {
  const serverNow = new Date('2026-12-27T15:00:00Z');

  // Vigente en el futuro
  const future = evaluateServerAccessStatus(
    { email: 'a@pyme.cl', role: 'user', accessStatus: 'active', nextPaymentDueAt: '2027-01-10' },
    serverNow
  );
  assert.equal(future.allowed, true);
  assert.equal(future.isExpired, false);
  assert.equal(future.reason, 'active_current');

  // Día de vencimiento exacto: sigue vigente hasta el cierre de ese día UTC
  const todayDue = evaluateServerAccessStatus(
    { email: 'a@pyme.cl', role: 'user', accessStatus: 'active', nextPaymentDueAt: '2026-12-27' },
    serverNow
  );
  assert.equal(todayDue.allowed, true);
  assert.equal(todayDue.isExpired, false);

  // Vencido ayer
  const expired = evaluateServerAccessStatus(
    { email: 'a@pyme.cl', role: 'user', accessStatus: 'active', nextPaymentDueAt: '2026-12-26' },
    serverNow
  );
  assert.equal(expired.allowed, false);
  assert.equal(expired.isExpired, true);
  assert.equal(expired.reason, 'expired');

  // Exención 1: usuario antiguo sin fecha de vencimiento
  const legacyMissing = evaluateServerAccessStatus(
    { email: 'old@pyme.cl', role: 'user', accessStatus: 'active' },
    serverNow
  );
  assert.equal(legacyMissing.allowed, true);
  assert.equal(legacyMissing.isLegacyExempt, true);
  assert.equal(legacyMissing.reason, 'legacy_no_due_date');

  // Exención 2: usuario antiguo con formato distinto a YYYY-MM-DD
  const legacyFormat = evaluateServerAccessStatus(
    { email: 'old2@pyme.cl', role: 'user', accessStatus: 'active', nextPaymentDueAt: '15/05/2025' },
    serverNow
  );
  assert.equal(legacyFormat.allowed, true);
  assert.equal(legacyFormat.isLegacyExempt, true);
  assert.equal(legacyFormat.reason, 'legacy_non_iso_due_date');

  // Exención 3: débito automático activo no se bloquea por nextPaymentDueAt antiguo
  const activeAuto = evaluateServerAccessStatus(
    {
      email: 'auto@pyme.cl',
      role: 'user',
      accessStatus: 'active',
      nextPaymentDueAt: '2026-11-01',
      autoRenewEnabled: true,
      mpSubscriptionStatus: 'authorized',
    },
    serverNow
  );
  assert.equal(activeAuto.allowed, true);
  assert.equal(activeAuto.isExpired, false);
  assert.equal(activeAuto.reason, 'active_auto_debit');

  // Admin y cliente de cortesía siempre permitidos
  assert.equal(
    evaluateServerAccessStatus({ email: 'jose.growy@gmail.com', role: 'admin', accessStatus: 'active' }, serverNow).reason,
    'admin'
  );
  assert.equal(
    evaluateServerAccessStatus({ email: 'matias.fonseca.luna@gmail.com', role: 'user', accessStatus: 'active', nextPaymentDueAt: '2025-01-01' }, serverNow).reason,
    'complimentary'
  );
});

test('Punto 3: bloqueo de compra duplicada con débito automático activo y pago único no destructivo', async () => {
  const activeSubUser = {
    email: 'cliente@pyme.cl',
    role: 'user',
    accessStatus: 'active',
    mpSubscriptionStatus: 'authorized',
    autoRenewEnabled: true,
    mpPreapprovalId: 'pre_12345',
    nextPaymentDueAt: '2026-12-30',
  };

  const conflict = checkEquilibrioPurchaseConflict(activeSubUser);
  assert.equal(conflict.blocked, true);
  if (conflict.blocked) {
    assert.equal(conflict.status, 409);
  }

  assert.deepEqual(computeNonDestructiveSubscriptionPatch(activeSubUser), {});
  assert.deepEqual(
    computeNonDestructiveSubscriptionPatch({ mpSubscriptionStatus: 'cancelled', autoRenewEnabled: false }),
    { autoRenewEnabled: false, mpSubscriptionStatus: 'none' }
  );

  // Webhook de pago único anual NO sobrescribe mpSubscriptionStatus ni autoRenewEnabled activos
  const { db, readDoc } = createInMemoryFirestore({
    users: {
      uid_sub_1: activeSubUser,
    },
    orders: {
      ord_annual_over_sub: {
        id: 'ord_annual_over_sub',
        externalReference: 'ord_annual_over_sub',
        estado: 'pendiente',
        email: 'cliente@pyme.cl',
        uid: 'uid_sub_1',
        items: [{ id: 'equilibrio_annual', title: 'GROWy Equilibrio Anual', unit_price: '49990', quantity: 1 }],
        totalAmountClp: 49990,
        totalAmountStr: '49990',
        currency: 'CLP',
      },
    },
  });

  const outcome = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_annual_99',
    mpOrder: {
      status: 'processed',
      status_detail: 'accredited',
      external_reference: 'ord_annual_over_sub',
      total_amount: '49990',
    },
    baseUrl: 'https://growychile.cl',
    deps: { db, now: () => new Date('2026-12-27T12:00:00Z') },
  });

  assert.equal(outcome.status, 200);
  assert.equal(outcome.body.paid, true);
  const updatedUser = readDoc('users', 'uid_sub_1');
  assert.equal(updatedUser?.mpSubscriptionStatus, 'authorized');
  assert.equal(updatedUser?.autoRenewEnabled, true);
  assert.equal(updatedUser?.mpPreapprovalId, 'pre_12345');
  assert.equal(updatedUser?.planType, 'annual');
  assert.equal(updatedUser?.personalBudgetAccessStatus, 'active');
});

test('Punto 5: Orders API rechaza equilibrio_monthly y acepta solo annual, excel_lite y personal_budget', () => {
  const monthlyRejected = sanitizeAndPriceCheckoutItems([{ id: 'equilibrio_monthly', quantity: 1 }]);
  assert.equal(monthlyRejected.ok, false);
  if (!monthlyRejected.ok) {
    assert.ok(monthlyRejected.error.includes('mercadopago-subscription'));
  }

  const allowedCombo = sanitizeAndPriceCheckoutItems([
    { id: 'equilibrio_annual', quantity: 1 },
    { id: 'personal_budget', quantity: 1 },
    { id: 'excel_lite', quantity: 1 },
  ]);
  assert.equal(allowedCombo.ok, true);
  if (allowedCombo.ok) {
    const ids = allowedCombo.items.map((i) => i.id).sort();
    assert.deepEqual(ids, ['equilibrio_annual', 'excel_lite']);
    assert.equal(allowedCombo.totalAmountClp, 49990 + 4990);
  }

  const pbOnly = sanitizeAndPriceCheckoutItems([{ id: 'personal_budget', quantity: 1 }]);
  assert.equal(pbOnly.ok, true);
});

test('Punto 6: checkout retorna 503 ANTES de llamar a Mercado Pago si falta la sesión técnica del servidor', async () => {
  const prevMpToken = process.env.MP_ACCESS_TOKEN;
  const prevEmail = process.env.FIREBASE_SERVER_EMAIL;
  const prevPassword = process.env.FIREBASE_SERVER_PASSWORD;
  const prevFetch = globalThis.fetch;

  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new Error('No debía llamarse a Mercado Pago sin sesión técnica de Firebase');
  }) as typeof fetch;

  process.env.MP_ACCESS_TOKEN = 'TEST-dummy-token-not-used';
  delete process.env.FIREBASE_SERVER_EMAIL;
  delete process.env.FIREBASE_SERVER_PASSWORD;

  try {
    const fakeReq = {
      protocol: 'https',
      headers: { host: 'growychile.cl' },
      get: (name: string) => (name.toLowerCase() === 'host' ? 'growychile.cl' : undefined),
    } as unknown as Request;

    const result = await createMercadoPagoCheckoutOrder({
      req: fakeReq,
      rawItems: [{ id: 'excel_lite', quantity: 1 }],
      rawEmail: 'cliente@ejemplo.cl',
    });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 503);
      assert.ok(result.error.toLowerCase().includes('no se realizó ningún cobro'));
    }
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevMpToken === undefined) delete process.env.MP_ACCESS_TOKEN;
    else process.env.MP_ACCESS_TOKEN = prevMpToken;
    if (prevEmail === undefined) delete process.env.FIREBASE_SERVER_EMAIL;
    else process.env.FIREBASE_SERVER_EMAIL = prevEmail;
    if (prevPassword === undefined) delete process.env.FIREBASE_SERVER_PASSWORD;
    else process.env.FIREBASE_SERVER_PASSWORD = prevPassword;
  }
});

test('Reembolso y contracargo en equilibrioPayments: conserva createdAt, revoca acceso y no crea equilibrioOrders incompletas', async () => {
  const originalCreatedAt = { __origTs: '2026-12-01T10:00:00Z' };
  const { db, readDoc } = createInMemoryFirestore({
    users: {
      uid_ref_1: {
        uid: 'uid_ref_1',
        email: 'juan@pyme.cl',
        role: 'user',
        accessStatus: 'active',
        personalBudgetAccessStatus: 'active',
      },
      uid_cb_pb: {
        uid: 'uid_cb_pb',
        email: 'sofia@pyme.cl',
        role: 'user',
        accessStatus: 'active',
        personalBudgetAccessStatus: 'active',
      },
    },
    processedPayments: {
      mp_pay_refund_1: {
        id: 'mp_pay_refund_1',
        mpPaymentId: 'pay_refund_1',
        productCode: 'equilibrio',
        uid: 'uid_ref_1',
        amountCLP: 49990,
        status: 'approved',
        outcome: 'activated',
        processedAt: '2026-12-01T10:00:00Z',
        createdAt: originalCreatedAt,
      },
      mp_pb_pay_cb_1: {
        id: 'mp_pb_pay_cb_1',
        mpPaymentId: 'pay_cb_1',
        productCode: 'personal_budget',
        uid: 'uid_cb_pb',
        amountCLP: 990,
        status: 'approved',
        outcome: 'activated',
        processedAt: '2026-12-02T10:00:00Z',
        createdAt: originalCreatedAt,
      },
    },
  });

  // 1) Reembolso de Equilibrio con orden eq_missing inexistente
  const refundOutcome = await handleEquilibrioNonApprovedStatus({
    mpPaymentId: 'pay_refund_1',
    mpStatus: 'refunded',
    orderId: 'eq_missing_order',
    uidHint: 'uid_ref_1',
    payerEmail: 'juan@pyme.cl',
    amountCLP: 49990,
    deps: { db },
  });
  assert.equal(refundOutcome.action, 'revoked');
  assert.equal(readDoc('equilibrioOrders', 'eq_missing_order'), undefined);
  assert.equal(readDoc('users', 'uid_ref_1')?.accessStatus, 'revoked');
  assert.equal(readDoc('users', 'uid_ref_1')?.personalBudgetAccessStatus, 'revoked');
  const refundProc = readDoc('processedPayments', 'mp_pay_refund_1');
  assert.equal(refundProc?.status, 'refunded');
  assert.equal(refundProc?.outcome, 'revoked');
  assert.deepEqual(refundProc?.createdAt, originalCreatedAt);

  // 2) Contracargo de Presupuesto Personal con orden pb_missing inexistente
  const cbOutcome = await handleEquilibrioNonApprovedStatus({
    mpPaymentId: 'pay_cb_1',
    mpStatus: 'charged_back',
    orderId: 'pb_missing_order',
    uidHint: 'uid_cb_pb',
    payerEmail: 'sofia@pyme.cl',
    amountCLP: 990,
    deps: { db },
  });
  assert.equal(cbOutcome.action, 'revoked');
  assert.equal(readDoc('equilibrioOrders', 'pb_missing_order'), undefined);
  assert.equal(readDoc('users', 'uid_cb_pb')?.accessStatus, 'active');
  assert.equal(readDoc('users', 'uid_cb_pb')?.personalBudgetAccessStatus, 'revoked');
  const cbProc = readDoc('processedPayments', 'mp_pb_pay_cb_1');
  assert.equal(cbProc?.status, 'charged_back');
  assert.equal(cbProc?.outcome, 'revoked');
  assert.deepEqual(cbProc?.createdAt, originalCreatedAt);

  // 3) Rechazo sobre equilibrioOrders inexistente no crea documento incompleto
  const rejOutcome = await handleEquilibrioNonApprovedStatus({
    mpPaymentId: 'pay_rej_1',
    mpStatus: 'rejected',
    orderId: 'eq_never_created',
    deps: { db },
  });
  assert.equal(rejOutcome.action, 'marked_rejected');
  assert.equal(readDoc('equilibrioOrders', 'eq_never_created'), undefined);
});

test('recordUnmatchedPaymentInFirestore: no sobrescribe createdAt ni outcome si ya existe el documento', async () => {
  const originalCreatedAt = { __origTs: '2026-12-05T08:00:00Z' };
  const { db, readDoc } = createInMemoryFirestore({
    processedPayments: {
      mp_existing_1: {
        id: 'mp_existing_1',
        mpPaymentId: 'existing_1',
        productCode: 'equilibrio',
        amountCLP: 4990,
        status: 'approved',
        outcome: 'activated',
        processedAt: '2026-12-05T08:00:00Z',
        createdAt: originalCreatedAt,
      },
    },
  });

  await recordUnmatchedPaymentInFirestore({
    mpPaymentId: 'existing_1',
    amountCLP: 4990,
    payerEmail: 'nadie@ejemplo.cl',
    status: 'approved',
    reason: 'no match',
    deps: { db },
  });

  const existingDoc = readDoc('processedPayments', 'mp_existing_1');
  assert.equal(existingDoc?.outcome, 'activated');
  assert.deepEqual(existingDoc?.createdAt, originalCreatedAt);

  await recordUnmatchedPaymentInFirestore({
    mpPaymentId: 'brand_new_1',
    amountCLP: 4990,
    payerEmail: 'nuevo@ejemplo.cl',
    status: 'approved',
    reason: 'correo no encontrado',
    deps: { db },
  });

  const createdDoc = readDoc('processedPayments', 'mp_brand_new_1');
  assert.equal(createdDoc?.outcome, 'unmatched_email');
  assert.equal(createdDoc?.email, 'nuevo@ejemplo.cl');
});

test('Orders API: reembolso y contracargo revocan acceso, anulan excelOrders y conservan processedAt', async () => {
  const originalProcessedAt = { __origTs: '2026-12-27T12:00:00Z' };
  const { db, readDoc } = createInMemoryFirestore({
    users: {
      uid_ord_rev: {
        uid: 'uid_ord_rev',
        email: 'valentina@pyme.cl',
        role: 'user',
        accessStatus: 'active',
        personalBudgetAccessStatus: 'active',
      },
      uid_admin_safe: {
        uid: 'uid_admin_safe',
        email: 'jose.growy@gmail.com',
        role: 'admin',
        accessStatus: 'active',
        personalBudgetAccessStatus: 'active',
      },
    },
    orders: {
      ord_combo_rev: {
        id: 'ord_combo_rev',
        externalReference: 'ord_combo_rev',
        estado: 'pagado',
        email: 'valentina@pyme.cl',
        uid: 'uid_ord_rev',
        excelOrderId: 'ex_ord_combo_rev',
        items: [
          { id: 'equilibrio_annual', title: 'Equilibrio Anual', unit_price: '49990', quantity: 1 },
          { id: 'excel_lite', title: 'Excel Lite', unit_price: '4990', quantity: 1 },
        ],
        totalAmountClp: 54980,
        totalAmountStr: '54980',
        currency: 'CLP',
        mpOrderId: 'mp_ord_rev_1',
        processedMpOrderId: 'mp_ord_rev_1',
        fulfilledAt: '2026-12-27T12:00:00Z',
        fulfillmentOutcome: 'activated',
      },
      ord_admin_cb: {
        id: 'ord_admin_cb',
        externalReference: 'ord_admin_cb',
        estado: 'pagado',
        email: 'jose.growy@gmail.com',
        uid: 'uid_admin_safe',
        items: [{ id: 'equilibrio_annual', title: 'Equilibrio Anual', unit_price: '49990', quantity: 1 }],
        totalAmountClp: 49990,
        totalAmountStr: '49990',
        currency: 'CLP',
        mpOrderId: 'mp_ord_adm_1',
        processedMpOrderId: 'mp_ord_adm_1',
        fulfilledAt: '2026-12-27T12:00:00Z',
        fulfillmentOutcome: 'activated',
      },
    },
    excelOrders: {
      ex_ord_combo_rev: {
        id: 'ex_ord_combo_rev',
        name: 'Valentina',
        email: 'valentina@pyme.cl',
        status: 'entregada',
        amountCLP: 4990,
        licenseId: 'GROWY-REV12345',
        termsAcceptedAt: '2026-12-27T12:00:00Z',
        deliveryAttempts: 1,
      },
    },
    processedPayments: {
      order_mp_ord_rev_1: {
        paymentId: 'order_mp_ord_rev_1',
        mpOrderId: 'mp_ord_rev_1',
        orderId: 'ord_combo_rev',
        uid: 'uid_ord_rev',
        source: 'mercadopago_orders_webhook',
        amountCLP: 54980,
        status: 'processed',
        statusDetail: 'accredited',
        fulfillmentOutcome: 'activated',
        processedAt: originalProcessedAt,
      },
    },
  });

  // 1) Reembolso de orden pagada
  const refRes = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_ord_rev_1',
    mpOrder: {
      status: 'refunded',
      status_detail: 'refunded',
      external_reference: 'ord_combo_rev',
      total_amount: '54980',
    },
    baseUrl: 'https://growychile.cl',
    deps: { db, now: () => new Date('2026-12-28T10:00:00Z') },
  });

  assert.equal(refRes.status, 200);
  assert.equal(refRes.body.revoked, true);
  assert.equal(readDoc('users', 'uid_ord_rev')?.accessStatus, 'revoked');
  assert.equal(readDoc('users', 'uid_ord_rev')?.personalBudgetAccessStatus, 'revoked');
  assert.equal(readDoc('excelOrders', 'ex_ord_combo_rev')?.status, 'anulada');
  assert.equal(readDoc('orders', 'ord_combo_rev')?.estado, 'rechazado');
  assert.equal(readDoc('orders', 'ord_combo_rev')?.fulfillmentOutcome, 'revoked');
  const idemp = readDoc('processedPayments', 'order_mp_ord_rev_1');
  assert.equal(idemp?.status, 'refunded');
  assert.equal(idemp?.fulfillmentOutcome, 'revoked');
  assert.deepEqual(idemp?.processedAt, originalProcessedAt);

  // 2) Reintento del mismo reembolso es idempotente
  const refRetry = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_ord_rev_1',
    mpOrder: {
      status: 'refunded',
      status_detail: 'refunded',
      external_reference: 'ord_combo_rev',
      total_amount: '54980',
    },
    baseUrl: 'https://growychile.cl',
    deps: { db, now: () => new Date('2026-12-28T10:05:00Z') },
  });
  assert.equal(refRetry.body.alreadyProcessed, true);
  assert.equal(refRetry.body.revoked, true);

  // 3) Contracargo reportado en transactions.payments NO revoca admin, pero sí crea idempotency revoked
  const cbAdminRes = await processConfirmedOrderFromMercadoPago({
    mpOrderId: 'mp_ord_adm_1',
    mpOrder: {
      status: 'processed',
      status_detail: 'accredited',
      external_reference: 'ord_admin_cb',
      total_amount: '49990',
      transactions: { payments: [{ status: 'charged_back' }] },
    },
    baseUrl: 'https://growychile.cl',
    deps: { db, now: () => new Date('2026-12-28T11:00:00Z') },
  });
  assert.equal(cbAdminRes.body.revoked, true);
  assert.equal(readDoc('users', 'uid_admin_safe')?.accessStatus, 'active');
  assert.equal(readDoc('processedPayments', 'order_mp_ord_adm_1')?.status, 'charged_back');
  assert.equal(readDoc('processedPayments', 'order_mp_ord_adm_1')?.fulfillmentOutcome, 'revoked');
});
