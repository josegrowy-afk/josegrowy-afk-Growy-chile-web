import crypto from 'node:crypto';
import type { Request } from 'express';
import {
  ANNUAL_PRICE_CLP,
  calculateDiscountedClp,
  isAllowedCouponDiscount,
  MONTHLY_PRICE_CLP,
  normalizeCouponCode,
  PERSONAL_BUDGET_PRICE_CLP,
} from '../src/finance/subscription';
import type {
  BillingDay,
  CartItemId,
  CartOrderStatus,
  DiscountPercent,
  PlanType,
} from '../src/types/finance';
import {
  fulfillExcelOrderIdempotent,
  generateUniqueLicenseId,
  getPublicAppBaseUrl,
  isAdminCredentialError,
  readAppletConfig,
  readExcelConfigFromFirestore,
} from './excelDelivery';
import {
  ensureServerPaymentFirestore,
  isServerSessionError,
  ServerFieldValue,
  type ServerFirestoreDb,
} from './firebaseServerClient';
import {
  activateEquilibrioPaymentIdempotent,
  activatePersonalBudgetPaymentIdempotent,
  fetchMercadoPagoPaymentById,
  handleEquilibrioNonApprovedStatus,
  readEquilibrioPricingFromFirestore,
  readPersonalBudgetPricingFromFirestore,
  searchLatestMercadoPagoPaymentByExternalRef,
} from './equilibrioPayments';

const DEFAULT_EXCEL_PRICE_CLP = 4990;
const DEFAULT_EXCEL_PAYMENT_URL =
  process.env.VITE_MERCADOPAGO_EXCEL_PAYMENT_URL?.trim() || 'https://mpago.la/2QPhp4N';

function clampStr(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);
}

interface FirestoreRestValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
}

function readRestString(fields: Record<string, FirestoreRestValue> | undefined, key: string): string {
  const v = fields?.[key]?.stringValue;
  return typeof v === 'string' ? v : '';
}

function readRestBool(
  fields: Record<string, FirestoreRestValue> | undefined,
  key: string
): boolean | undefined {
  const v = fields?.[key]?.booleanValue;
  return typeof v === 'boolean' ? v : undefined;
}

function readRestNumber(
  fields: Record<string, FirestoreRestValue> | undefined,
  key: string
): number | undefined {
  const entry = fields?.[key];
  if (!entry) return undefined;
  if (typeof entry.doubleValue === 'number' && Number.isFinite(entry.doubleValue)) {
    return entry.doubleValue;
  }
  if (typeof entry.integerValue === 'string') {
    const n = Number(entry.integerValue);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

async function fetchDocumentViaRestPublic(
  collectionPath: string,
  docId: string
): Promise<Record<string, FirestoreRestValue> | null> {
  const cfg = readAppletConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || cfg.projectId;
  const databaseId =
    process.env.FIRESTORE_DATABASE_ID?.trim() || cfg.firestoreDatabaseId || '(default)';
  if (!projectId) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${collectionPath}/${encodeURIComponent(docId)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreRestValue> };
    return json.fields ?? null;
  } catch {
    return null;
  }
}

export interface ValidatedCouponInfo {
  code: string;
  discountPercent: DiscountPercent;
  note?: string;
}

export async function validateCouponForCheckout(rawCode: string): Promise<
  | { valid: true; coupon: ValidatedCouponInfo }
  | { valid: false; message: string }
> {
  const code = normalizeCouponCode(rawCode);
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
    return {
      valid: false,
      message: 'Ingresa un código de cupón válido (mínimo 3 caracteres alfanuméricos).',
    };
  }

  let data: {
    code?: string;
    discountPercent?: unknown;
    active?: boolean;
    note?: string;
  } | null = null;

  try {
    const { db } = await ensureServerPaymentFirestore();
    const snap = await db.collection('discountCoupons').doc(code).get();
    if (snap.exists) {
      data = (snap.data() ?? null) as typeof data;
    } else {
      return {
        valid: false,
        message: 'Ese cupón no existe o fue eliminado.',
      };
    }
  } catch (err) {
    if (isServerSessionError(err) || isAdminCredentialError(err)) {
      const restFields = await fetchDocumentViaRestPublic('discountCoupons', code);
      if (!restFields) {
        return {
          valid: false,
          message: 'Cupón no válido o desactivado en este momento.',
        };
      }
      data = {
        code: readRestString(restFields, 'code') || code,
        discountPercent: readRestNumber(restFields, 'discountPercent'),
        active: readRestBool(restFields, 'active'),
        note: readRestString(restFields, 'note') || undefined,
      };
    } else {
      return {
        valid: false,
        message: 'No pudimos validar el cupón en este momento.',
      };
    }
  }

  if (!data || data.active !== true) {
    return {
      valid: false,
      message: 'Este cupón está desactivado en este momento.',
    };
  }

  if (!isAllowedCouponDiscount(data.discountPercent)) {
    return {
      valid: false,
      message: 'El porcentaje configurado para este cupón no es válido.',
    };
  }

  return {
    valid: true,
    coupon: {
      code,
      discountPercent: data.discountPercent,
      note: typeof data.note === 'string' && data.note.trim() ? data.note.trim().slice(0, 200) : undefined,
    },
  };
}

export async function incrementCouponUsageBestEffort(
  db: ServerFirestoreDb | undefined,
  rawCode?: string | null
): Promise<void> {
  if (!db || !rawCode) return;
  const code = normalizeCouponCode(rawCode);
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return;
  try {
    const ref = db.collection('discountCoupons').doc(code);
    const snap = await ref.get();
    if (!snap.exists) return;
    await ref.update({
      usageCount: ServerFieldValue.increment(1),
      updatedAt: ServerFieldValue.serverTimestamp(),
    });
  } catch {
    // No bloquear confirmación de pago si falla el contador de cupón
  }
}

export async function readCatalogPricingWithFallback(): Promise<{
  monthlyPriceClp: number;
  annualPriceClp: number;
  monthlyPaymentUrl: string;
  annualPaymentUrl: string;
  excelActive: boolean;
  excelProductName: string;
  excelPriceAmount: number;
  excelPaymentUrl: string;
  personalBudgetPriceClp: number;
  personalBudgetPriceLabel: string;
  personalBudgetSubscriptionUrl: string;
}> {
  let db: ServerFirestoreDb | undefined;
  try {
    db = (await ensureServerPaymentFirestore()).db;
    const [eq, ex, pb] = await Promise.all([
      readEquilibrioPricingFromFirestore(db),
      readExcelConfigFromFirestore(db),
      readPersonalBudgetPricingFromFirestore(db),
    ]);
    return {
      monthlyPriceClp: eq.monthlyPriceClp,
      annualPriceClp: eq.annualPriceClp,
      monthlyPaymentUrl: eq.monthlyPaymentUrl,
      annualPaymentUrl: eq.annualPaymentUrl,
      excelActive: ex.active,
      excelProductName: ex.productName,
      excelPriceAmount: ex.priceAmount,
      excelPaymentUrl: ex.fallbackPaymentUrl,
      personalBudgetPriceClp: pb.priceClp,
      personalBudgetPriceLabel: pb.priceLabel,
      personalBudgetSubscriptionUrl: pb.subscriptionUrl,
    };
  } catch {
    // Fallback vía Firestore REST cuando no hay FIREBASE_SERVICE_ACCOUNT_JSON local
    const restFields = await fetchDocumentViaRestPublic('appConfig', 'public');
    const monthlyRaw = readRestNumber(restFields ?? undefined, 'monthlyPriceClp');
    const annualRaw = readRestNumber(restFields ?? undefined, 'annualPriceClp');
    const excelRaw = readRestNumber(restFields ?? undefined, 'excelPriceAmount');
    const excelActive = readRestBool(restFields ?? undefined, 'excelActive');
    const monthlyUrl = readRestString(restFields ?? undefined, 'paymentUrl');
    const annualUrl = readRestString(restFields ?? undefined, 'annualPaymentUrl');
    const excelUrl = readRestString(restFields ?? undefined, 'excelPaymentUrl');
    const excelName = readRestString(restFields ?? undefined, 'excelProductName');
    const pbRaw = readRestNumber(restFields ?? undefined, 'personalBudgetPriceClp');
    const pbLabel = readRestString(restFields ?? undefined, 'personalBudgetPriceLabel');
    const pbUrl = readRestString(restFields ?? undefined, 'personalBudgetSubscriptionUrl');
    const envPbUrl = (process.env.VITE_MERCADOPAGO_PERSONAL_BUDGET_SUBSCRIPTION_URL || '').trim();
    const resolvedPbPrice =
      typeof pbRaw === 'number' && pbRaw >= 100 ? Math.round(pbRaw) : PERSONAL_BUDGET_PRICE_CLP;

    return {
      monthlyPriceClp:
        typeof monthlyRaw === 'number' && monthlyRaw >= 1000 ? Math.round(monthlyRaw) : MONTHLY_PRICE_CLP,
      annualPriceClp:
        typeof annualRaw === 'number' && annualRaw >= 1000 && annualRaw !== 50000
          ? Math.round(annualRaw)
          : ANNUAL_PRICE_CLP,
      monthlyPaymentUrl:
        /^https?:\/\//i.test(monthlyUrl)
          ? monthlyUrl
          : process.env.VITE_MERCADOPAGO_PAYMENT_URL?.trim() || 'https://mpago.la/1muS2bx',
      annualPaymentUrl:
        /^https?:\/\//i.test(annualUrl)
          ? annualUrl
          : process.env.VITE_MERCADOPAGO_ANNUAL_PAYMENT_URL?.trim() || 'https://mpago.la/1htV6zn',
      excelActive: excelActive !== false,
      excelProductName: excelName || 'Equilibrio Lite Excel',
      excelPriceAmount:
        typeof excelRaw === 'number' && excelRaw > 0 ? Math.round(excelRaw) : DEFAULT_EXCEL_PRICE_CLP,
      excelPaymentUrl:
        /^https?:\/\//i.test(excelUrl) && excelUrl !== 'https://mpago.la/2SUfb1A'
          ? excelUrl
          : DEFAULT_EXCEL_PAYMENT_URL,
      personalBudgetPriceClp: resolvedPbPrice,
      personalBudgetPriceLabel: pbLabel || `$${resolvedPbPrice.toLocaleString('es-CL')} / mes`,
      personalBudgetSubscriptionUrl: /^https?:\/\//i.test(pbUrl)
        ? pbUrl
        : /^https?:\/\//i.test(envPbUrl)
          ? envPbUrl
          : '',
    };
  }
}

export interface CartCheckoutLineSummary {
  id: CartItemId;
  title: string;
  description: string;
  basePriceClp: number;
  finalPriceClp: number;
}

export async function createCartCheckoutSession(params: {
  req: Request;
  rawItems: unknown;
  couponCode?: unknown;
  billingDay?: unknown;
  buyerName?: unknown;
  buyerEmail?: unknown;
  buyerEmailConfirm?: unknown;
  termsAccepted?: unknown;
  authUser?: { uid: string; email: string; displayName: string } | null;
}): Promise<
  | {
      ok: true;
      orderId: string;
      checkoutUrl: string;
      mode: 'preference' | 'static_fallback';
      subtotalCLP: number;
      discountCLP: number;
      totalCLP: number;
      appliedCoupon?: ValidatedCouponInfo;
      message: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
    }
> {
  if (!Array.isArray(params.rawItems) || params.rawItems.length === 0) {
    return { ok: false, status: 400, error: 'Tu carrito de compra está vacío.' };
  }

  const allowedSet = new Set<CartItemId>([
    'equilibrio_monthly',
    'equilibrio_annual',
    'excel_lite',
    'personal_budget',
  ]);
  const deduped: CartItemId[] = [];
  for (const raw of params.rawItems) {
    if (typeof raw === 'string' && allowedSet.has(raw as CartItemId)) {
      const itemId = raw as CartItemId;
      if (!deduped.includes(itemId)) {
        deduped.push(itemId);
      }
    }
  }

  if (deduped.length === 0) {
    return { ok: false, status: 400, error: 'No seleccionaste productos válidos en el carrito.' };
  }

  if (deduped.includes('equilibrio_monthly') && deduped.includes('equilibrio_annual')) {
    return {
      ok: false,
      status: 400,
      error: 'Elige solo una modalidad para Equilibrio (Plan Mensual o Plan Anual).',
    };
  }

  const hasMonthly = deduped.includes('equilibrio_monthly');
  const hasAnnual = deduped.includes('equilibrio_annual');
  const hasEquilibrio = hasMonthly || hasAnnual;
  const hasExcel = deduped.includes('excel_lite');
  // Si el carrito incluye Equilibrio (mensual o anual), Presupuesto Personal viene gratis ($0)
  const hasPersonalBudget = !hasEquilibrio && deduped.includes('personal_budget');
  const equilibrioPlanType: PlanType | undefined = hasAnnual
    ? 'annual'
    : hasMonthly
      ? 'monthly'
      : undefined;

  if ((hasEquilibrio || hasPersonalBudget) && !params.authUser) {
    return {
      ok: false,
      status: 401,
      error:
        'Inicia sesión con tu cuenta antes de pagar para vincular tu suscripción automáticamente.',
    };
  }

  const rawDay = Number(params.billingDay);
  const safeBillingDay: BillingDay | undefined =
    equilibrioPlanType === 'monthly'
      ? rawDay === 5 || rawDay === 15 || rawDay === 30
        ? rawDay
        : 5
      : undefined;

  const pricing = await readCatalogPricingWithFallback();

  if (hasExcel && !pricing.excelActive) {
    return {
      ok: false,
      status: 400,
      error: 'Equilibrio Lite Excel no está disponible para compra en este momento.',
    };
  }

  let cleanBuyerName = clampStr(params.buyerName, 100);
  let cleanBuyerEmail = clampStr(params.buyerEmail, 160).toLowerCase();
  const cleanBuyerConfirm = clampStr(params.buyerEmailConfirm, 160).toLowerCase();

  if (hasExcel) {
    if (!cleanBuyerName && params.authUser?.displayName) {
      cleanBuyerName = clampStr(params.authUser.displayName, 100);
    }
    if (!cleanBuyerEmail && params.authUser?.email) {
      cleanBuyerEmail = params.authUser.email.toLowerCase();
    }
    if (cleanBuyerName.length < 2 || cleanBuyerName.length > 100) {
      return {
        ok: false,
        status: 400,
        error: 'Ingresa tu nombre completo (2 a 100 caracteres) para tu licencia de Equilibrio Lite Excel.',
      };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanBuyerEmail)) {
      return {
        ok: false,
        status: 400,
        error: 'Ingresa un correo electrónico válido para enviarte Equilibrio Lite Excel.',
      };
    }
    if (cleanBuyerConfirm && cleanBuyerConfirm !== cleanBuyerEmail) {
      return {
        ok: false,
        status: 400,
        error: 'Los correos electrónicos ingresados no coinciden.',
      };
    }
    if (params.termsAccepted !== true) {
      return {
        ok: false,
        status: 400,
        error: 'Debes aceptar los Términos de licencia personal y la Política de privacidad.',
      };
    }
  } else if (params.authUser) {
    cleanBuyerName = clampStr(params.authUser.displayName, 100) || params.authUser.email;
    cleanBuyerEmail = params.authUser.email;
  }

  let appliedCoupon: ValidatedCouponInfo | undefined;
  if (typeof params.couponCode === 'string' && params.couponCode.trim()) {
    const check = await validateCouponForCheckout(params.couponCode);
    if (!check.valid) {
      return { ok: false, status: 400, error: check.message };
    }
    appliedCoupon = check.coupon;
  }

  const lines: CartCheckoutLineSummary[] = [];
  if (hasEquilibrio && equilibrioPlanType) {
    const baseEq =
      equilibrioPlanType === 'annual' ? pricing.annualPriceClp : pricing.monthlyPriceClp;
    const eqCalc = calculateDiscountedClp(baseEq, appliedCoupon?.discountPercent);
    lines.push({
      id: equilibrioPlanType === 'annual' ? 'equilibrio_annual' : 'equilibrio_monthly',
      title:
        equilibrioPlanType === 'annual'
          ? 'GROWy Equilibrio · Plan Anual (12 meses) + Presupuesto Personal gratis'
          : 'GROWy Equilibrio · Plan Mensual + Presupuesto Personal gratis',
      description:
        equilibrioPlanType === 'annual'
          ? 'Acceso completo por 12 meses a Equilibrio + Presupuesto Personal para Creadores gratis'
          : `Suscripción mensual Equilibrio (día ${safeBillingDay ?? 5}) + Presupuesto Personal gratis`,
      basePriceClp: eqCalc.subtotalClp,
      finalPriceClp: eqCalc.finalClp,
    });
  }

  if (hasExcel) {
    const exCalc = calculateDiscountedClp(
      pricing.excelPriceAmount,
      appliedCoupon?.discountPercent
    );
    lines.push({
      id: 'excel_lite',
      title: pricing.excelProductName,
      description: 'Planilla Excel personalizada con entrega automática por correo',
      basePriceClp: exCalc.subtotalClp,
      finalPriceClp: exCalc.finalClp,
    });
  }

  if (hasPersonalBudget) {
    const pbCalc = calculateDiscountedClp(
      pricing.personalBudgetPriceClp,
      appliedCoupon?.discountPercent
    );
    lines.push({
      id: 'personal_budget',
      title: 'GROWy Presupuesto Personal · Suscripción Mensual',
      description: 'Presupuesto Personal para Creadores de Grandes Ideas ($990 CLP / mes)',
      basePriceClp: pbCalc.subtotalClp,
      finalPriceClp: pbCalc.finalClp,
    });
  }

  const subtotalCLP = lines.reduce((sum, l) => sum + l.basePriceClp, 0);
  const totalCLP = lines.reduce((sum, l) => sum + l.finalPriceClp, 0);
  const discountCLP = Math.max(0, subtotalCLP - totalCLP);

  const cartOrderId = `cart_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const eqOrderId = hasEquilibrio
    ? `eq_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`
    : undefined;
  const exlOrderId = hasExcel
    ? `exl_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`
    : undefined;
  const pbOrderId = hasPersonalBudget
    ? `pb_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`
    : undefined;

  let db: ServerFirestoreDb | undefined;
  try {
    db = (await ensureServerPaymentFirestore()).db;
  } catch {
    db = undefined;
  }

  const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();

  // Si falta MERCADOPAGO_ACCESS_TOKEN y se intenta usar cupón o multi-producto, no podemos usar link estático
  if (!mpToken && (appliedCoupon || deduped.length > 1)) {
    return {
      ok: false,
      status: 503,
      error:
        'Para aplicar cupones de descuento o pagar varios productos juntos en Mercado Pago, falta configurar MERCADOPAGO_ACCESS_TOKEN en el servidor.',
    };
  }

  let generatedLicenseId: string | undefined;
  if (db) {
    try {
      if (hasExcel && exlOrderId) {
        generatedLicenseId = await generateUniqueLicenseId(db);
        const excelLine = lines.find((l) => l.id === 'excel_lite')!;
        await db.collection('excelOrders').doc(exlOrderId).set({
          id: exlOrderId,
          name: cleanBuyerName,
          email: cleanBuyerEmail,
          status: 'pendiente',
          amountCLP: excelLine.finalPriceClp,
          ...(appliedCoupon
            ? {
                couponCode: appliedCoupon.code,
                discountPercent: appliedCoupon.discountPercent,
              }
            : {}),
          licenseId: generatedLicenseId,
          termsAcceptedAt: new Date().toISOString(),
          createdAt: ServerFieldValue.serverTimestamp(),
          deliveryAttempts: 0,
        });
      }

      if (hasEquilibrio && eqOrderId && equilibrioPlanType && params.authUser) {
        const eqLine = lines.find(
          (l) => l.id === 'equilibrio_monthly' || l.id === 'equilibrio_annual'
        )!;
        await db.collection('equilibrioOrders').doc(eqOrderId).set({
          id: eqOrderId,
          uid: params.authUser.uid,
          email: params.authUser.email,
          displayName: clampStr(params.authUser.displayName, 100) || params.authUser.email,
          productCode: 'equilibrio',
          planType: equilibrioPlanType,
          ...(safeBillingDay ? { billingDay: safeBillingDay } : {}),
          amountCLP: eqLine.finalPriceClp,
          ...(appliedCoupon
            ? {
                couponCode: appliedCoupon.code,
                discountPercent: appliedCoupon.discountPercent,
              }
            : {}),
          status: 'pendiente',
          createdAt: ServerFieldValue.serverTimestamp(),
          updatedAt: ServerFieldValue.serverTimestamp(),
        });
      }

      if (hasPersonalBudget && pbOrderId && params.authUser) {
        const pbLine = lines.find((l) => l.id === 'personal_budget')!;
        await db.collection('equilibrioOrders').doc(pbOrderId).set({
          id: pbOrderId,
          uid: params.authUser.uid,
          email: params.authUser.email,
          displayName: clampStr(params.authUser.displayName, 100) || params.authUser.email,
          productCode: 'personal_budget',
          planType: 'monthly',
          amountCLP: pbLine.finalPriceClp,
          ...(appliedCoupon
            ? {
                couponCode: appliedCoupon.code,
                discountPercent: appliedCoupon.discountPercent,
              }
            : {}),
          status: 'pendiente',
          createdAt: ServerFieldValue.serverTimestamp(),
          updatedAt: ServerFieldValue.serverTimestamp(),
        });
      }

      await db.collection('cartOrders').doc(cartOrderId).set({
        id: cartOrderId,
        items: deduped,
        hasEquilibrio,
        hasExcel,
        hasPersonalBudget,
        ...(equilibrioPlanType ? { equilibrioPlanType } : {}),
        ...(safeBillingDay ? { billingDay: safeBillingDay } : {}),
        ...(params.authUser ? { uid: params.authUser.uid } : {}),
        ...(cleanBuyerName ? { buyerName: cleanBuyerName } : {}),
        ...(cleanBuyerEmail ? { buyerEmail: cleanBuyerEmail } : {}),
        ...(appliedCoupon
          ? {
              couponCode: appliedCoupon.code,
              discountPercent: appliedCoupon.discountPercent,
            }
          : {}),
        subtotalCLP,
        discountCLP,
        totalCLP,
        status: 'pendiente' as CartOrderStatus,
        ...(eqOrderId ? { equilibrioOrderId: eqOrderId } : {}),
        ...(exlOrderId ? { excelOrderId: exlOrderId } : {}),
        ...(pbOrderId ? { personalBudgetOrderId: pbOrderId } : {}),
        ...(generatedLicenseId ? { licenseId: generatedLicenseId } : {}),
        createdAt: ServerFieldValue.serverTimestamp(),
        updatedAt: ServerFieldValue.serverTimestamp(),
      });
    } catch (err) {
      if (!isServerSessionError(err) && !isAdminCredentialError(err)) {
        console.warn('[Cart Checkout] Error guardando orden en Firestore:', err);
      }
    }
  }

  if (mpToken) {
    const baseUrl = getPublicAppBaseUrl(params.req);
    const backSuccess = `${baseUrl}/?cart_order=${encodeURIComponent(cartOrderId)}&mp_return=success`;
    const backPending = `${baseUrl}/?cart_order=${encodeURIComponent(cartOrderId)}&mp_return=pending`;
    const backFailure = `${baseUrl}/?cart_order=${encodeURIComponent(cartOrderId)}&mp_return=failure`;

    const mpItems = lines.map((line) => ({
      id: line.id,
      title: appliedCoupon
        ? `${line.title} (Cupón ${appliedCoupon.code} -${appliedCoupon.discountPercent}%)`
        : line.title,
      description:
        line.id === 'excel_lite' && generatedLicenseId
          ? `Licencia personal (${generatedLicenseId})`
          : line.description,
      quantity: 1,
      currency_id: 'CLP',
      unit_price: line.finalPriceClp,
    }));

    try {
      const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${mpToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: mpItems,
          payer: {
            name: cleanBuyerName || params.authUser?.displayName || 'Cliente GROWy',
            email: cleanBuyerEmail || params.authUser?.email,
          },
          external_reference: cartOrderId,
          metadata: {
            cartOrderId,
            items: deduped.join(','),
            ...(params.authUser ? { uid: params.authUser.uid, email: params.authUser.email } : {}),
            ...(equilibrioPlanType ? { planType: equilibrioPlanType } : {}),
            ...(safeBillingDay ? { billingDay: safeBillingDay } : {}),
            ...(appliedCoupon
              ? {
                  couponCode: appliedCoupon.code,
                  discountPercent: appliedCoupon.discountPercent,
                }
              : {}),
            ...(eqOrderId ? { eqOrderId } : {}),
            ...(exlOrderId ? { exlOrderId } : {}),
            ...(pbOrderId ? { pbOrderId } : {}),
          },
          back_urls: {
            success: backSuccess,
            pending: backPending,
            failure: backFailure,
          },
          auto_return: 'approved',
          notification_url: `${baseUrl}/api/webhooks/payment?source_news=webhooks`,
          statement_descriptor: 'GROWY CHILE',
        }),
      });

      if (prefRes.ok) {
        const prefData = (await prefRes.json()) as {
          init_point?: string;
          sandbox_init_point?: string;
        };
        const checkoutUrl = prefData.init_point || prefData.sandbox_init_point;
        if (checkoutUrl) {
          return {
            ok: true,
            orderId: cartOrderId,
            checkoutUrl,
            mode: 'preference',
            subtotalCLP,
            discountCLP,
            totalCLP,
            ...(appliedCoupon ? { appliedCoupon } : {}),
            message: 'Redirigiendo a Mercado Pago para completar tu compra...',
          };
        }
      }
    } catch (err) {
      console.warn('[Cart Checkout] Falló creación de preferencia Mercado Pago:', err);
    }

    if (appliedCoupon || deduped.length > 1) {
      return {
        ok: false,
        status: 502,
        error: 'Mercado Pago no respondió al generar el cobro con descuento. Intenta nuevamente en unos segundos.',
      };
    }
  }

  // Fallback estático solo para 1 producto sin cupón cuando MP_ACCESS_TOKEN no está configurado
  let fallbackUrl = pricing.monthlyPaymentUrl;
  if (hasPersonalBudget && !hasEquilibrio && !hasExcel) {
    if (!pricing.personalBudgetSubscriptionUrl) {
      return {
        ok: false,
        status: 400,
        error:
          'El administrador aún no ha configurado el link de suscripción de Mercado Pago para Presupuesto Personal.',
      };
    }
    fallbackUrl = pricing.personalBudgetSubscriptionUrl;
  } else if (hasExcel && !hasEquilibrio && !hasPersonalBudget) {
    fallbackUrl = pricing.excelPaymentUrl;
  } else if (equilibrioPlanType === 'annual') {
    fallbackUrl = pricing.annualPaymentUrl;
  }

  return {
    ok: true,
    orderId: cartOrderId,
    checkoutUrl: fallbackUrl,
    mode: 'static_fallback',
    subtotalCLP,
    discountCLP,
    totalCLP,
    message: 'Abriendo el enlace oficial de Mercado Pago.',
  };
}

interface CartOrderFirestoreDoc {
  id: string;
  items: CartItemId[];
  hasEquilibrio: boolean;
  hasExcel: boolean;
  hasPersonalBudget?: boolean;
  equilibrioPlanType?: PlanType;
  billingDay?: BillingDay;
  uid?: string;
  buyerName?: string;
  buyerEmail?: string;
  couponCode?: string;
  discountPercent?: DiscountPercent;
  subtotalCLP: number;
  discountCLP: number;
  totalCLP: number;
  status: CartOrderStatus;
  mpPaymentId?: string;
  equilibrioOrderId?: string;
  excelOrderId?: string;
  personalBudgetOrderId?: string;
  licenseId?: string;
  paidAt?: string;
}

export async function fulfillCartOrderIdempotent(params: {
  cartOrderId: string;
  mpPaymentId: string;
  mpApprovedAmount: number;
  mpCurrency: string;
  payerEmail?: string;
  baseUrl: string;
}): Promise<{
  ok: boolean;
  alreadyProcessed: boolean;
  status: CartOrderStatus | 'not_found';
  hasEquilibrio?: boolean;
  hasExcel?: boolean;
  hasPersonalBudget?: boolean;
  equilibrioActivated?: boolean;
  excelDelivered?: boolean;
  personalBudgetActivated?: boolean;
  nextPaymentDueAt?: string;
  personalBudgetNextDueAt?: string;
  licenseId?: string;
  message: string;
}> {
  const { db } = await ensureServerPaymentFirestore();
  const cartRef = db.collection('cartOrders').doc(params.cartOrderId);
  const cartSnap = await cartRef.get();
  if (!cartSnap.exists) {
    return {
      ok: false,
      alreadyProcessed: false,
      status: 'not_found',
      message: 'No encontramos esa orden del carrito.',
    };
  }

  const cartOrder = cartSnap.data() as CartOrderFirestoreDoc;

  if (cartOrder.status === 'pagada') {
    return {
      ok: true,
      alreadyProcessed: true,
      status: 'pagada',
      hasEquilibrio: cartOrder.hasEquilibrio,
      hasExcel: cartOrder.hasExcel,
      hasPersonalBudget: Boolean(cartOrder.hasPersonalBudget || cartOrder.hasEquilibrio),
      equilibrioActivated: cartOrder.hasEquilibrio,
      excelDelivered: cartOrder.hasExcel,
      personalBudgetActivated: Boolean(cartOrder.hasPersonalBudget || cartOrder.hasEquilibrio),
      licenseId: cartOrder.licenseId,
      message: 'Tu compra del carrito ya fue confirmada y procesada correctamente.',
    };
  }

  if (
    (params.mpCurrency && params.mpCurrency !== 'CLP') ||
    (params.mpApprovedAmount > 0 && params.mpApprovedAmount < cartOrder.totalCLP)
  ) {
    return {
      ok: false,
      alreadyProcessed: false,
      status: cartOrder.status,
      message: 'El monto o moneda del pago no coincide con el total del carrito.',
    };
  }

  const cleanPaymentId = params.mpPaymentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  const nowISO = new Date().toISOString();

  let eqActivated = !cartOrder.hasEquilibrio;
  let nextPaymentDueAt: string | undefined;

  if (cartOrder.hasEquilibrio && cartOrder.uid) {
    const eqPricing = await readEquilibrioPricingFromFirestore(db);
    const eqBase =
      cartOrder.equilibrioPlanType === 'annual'
        ? eqPricing.annualPriceClp
        : eqPricing.monthlyPriceClp;
    const eqCalc = calculateDiscountedClp(eqBase, cartOrder.discountPercent);
    const eqResult = await activateEquilibrioPaymentIdempotent({
      mpPaymentId: cleanPaymentId || `cart_${params.cartOrderId}`,
      uid: cartOrder.uid,
      planType: cartOrder.equilibrioPlanType === 'annual' ? 'annual' : 'monthly',
      billingDayHint: cartOrder.billingDay,
      amountCLP: eqCalc.finalClp,
      orderId: cartOrder.equilibrioOrderId,
      payerEmail: params.payerEmail || cartOrder.buyerEmail,
    });
    eqActivated = eqResult.ok;
    nextPaymentDueAt = eqResult.nextPaymentDueAt;
  }

  let pbActivated = cartOrder.hasEquilibrio ? eqActivated : !cartOrder.hasPersonalBudget;
  let pbNextDueAt: string | undefined = cartOrder.hasEquilibrio ? nextPaymentDueAt : undefined;

  if (!cartOrder.hasEquilibrio && cartOrder.hasPersonalBudget && cartOrder.uid) {
    const pbPricing = await readPersonalBudgetPricingFromFirestore(db);
    const pbCalc = calculateDiscountedClp(pbPricing.priceClp, cartOrder.discountPercent);
    const pbResult = await activatePersonalBudgetPaymentIdempotent({
      mpPaymentId: cleanPaymentId || `cart_${params.cartOrderId}`,
      uid: cartOrder.uid,
      amountCLP: pbCalc.finalClp,
      orderId: cartOrder.personalBudgetOrderId,
      payerEmail: params.payerEmail || cartOrder.buyerEmail,
    });
    pbActivated = pbResult.ok;
    pbNextDueAt = pbResult.nextPaymentDueAt;
  }

  let exDelivered = !cartOrder.hasExcel;
  let licenseId = cartOrder.licenseId;
  if (cartOrder.hasExcel && cartOrder.excelOrderId) {
    const exResult = await fulfillExcelOrderIdempotent({
      orderId: cartOrder.excelOrderId,
      paymentReference: cleanPaymentId ? `MP-${cleanPaymentId}` : `CART-${params.cartOrderId}`,
      baseUrl: params.baseUrl,
    });
    exDelivered = exResult.ok;
    licenseId = exResult.licenseId || licenseId;
  }

  if (!cartOrder.hasEquilibrio && !cartOrder.hasPersonalBudget && cleanPaymentId) {
    await db
      .collection('processedPayments')
      .doc(`mp_${cleanPaymentId}`)
      .set(
        {
          id: `mp_${cleanPaymentId}`,
          mpPaymentId: cleanPaymentId,
          productCode: 'cart',
          email: (cartOrder.buyerEmail || params.payerEmail || '').toLowerCase().slice(0, 160),
          orderId: params.cartOrderId,
          amountCLP: Math.max(0, Math.round(params.mpApprovedAmount || cartOrder.totalCLP)),
          status: 'approved',
          outcome: 'activated',
          processedAt: nowISO,
          createdAt: ServerFieldValue.serverTimestamp(),
        },
        { merge: true }
      );
  }

  const allDone = eqActivated && exDelivered && pbActivated;
  const nextStatus: CartOrderStatus = allDone ? 'pagada' : 'parcial';

  await cartRef.update({
    status: nextStatus,
    ...(cleanPaymentId ? { mpPaymentId: cleanPaymentId } : {}),
    ...(licenseId ? { licenseId } : {}),
    paidAt: cartOrder.paidAt || nowISO,
    updatedAt: ServerFieldValue.serverTimestamp(),
  });

  if (!cartOrder.paidAt && cartOrder.couponCode) {
    await incrementCouponUsageBestEffort(db, cartOrder.couponCode);
  }

  const parts: string[] = [];
  if (cartOrder.hasEquilibrio && eqActivated) {
    parts.push(
      `tu acceso a Equilibrio + Presupuesto Personal gratis quedó activo${nextPaymentDueAt ? ` hasta el ${nextPaymentDueAt}` : ''}`
    );
  }
  if (!cartOrder.hasEquilibrio && cartOrder.hasPersonalBudget && pbActivated) {
    parts.push(
      `tu suscripción a Presupuesto Personal quedó activa${pbNextDueAt ? ` hasta el ${pbNextDueAt}` : ''}`
    );
  }
  if (cartOrder.hasExcel && exDelivered) {
    parts.push(
      `enviamos Equilibrio Lite Excel a ${cartOrder.buyerEmail || 'tu correo'}${licenseId ? ` (Licencia ${licenseId})` : ''}`
    );
  }

  return {
    ok: allDone,
    alreadyProcessed: false,
    status: nextStatus,
    hasEquilibrio: cartOrder.hasEquilibrio,
    hasExcel: cartOrder.hasExcel,
    hasPersonalBudget: Boolean(cartOrder.hasPersonalBudget || cartOrder.hasEquilibrio),
    equilibrioActivated: eqActivated,
    excelDelivered: exDelivered,
    personalBudgetActivated: pbActivated,
    nextPaymentDueAt,
    personalBudgetNextDueAt: pbNextDueAt,
    licenseId,
    message:
      parts.length > 0
        ? `¡Compra confirmada! ${parts.join(' y ')}.`
        : 'Pago confirmado, procesando la entrega de tu compra.',
  };
}

export async function handleCartNonApprovedStatus(params: {
  cartOrderId: string;
  mpPaymentId: string;
  mpStatus: string;
  payerEmail?: string;
  amountCLP?: number;
}): Promise<{ handled: boolean; action: string }> {
  const { db } = await ensureServerPaymentFirestore();
  const cartRef = db.collection('cartOrders').doc(params.cartOrderId);
  const snap = await cartRef.get();
  if (!snap.exists) return { handled: false, action: 'ignored' };

  const cartOrder = snap.data() as CartOrderFirestoreDoc;
  const cleanStatus = params.mpStatus.toLowerCase();

  if (cleanStatus === 'refunded' || cleanStatus === 'charged_back') {
    await cartRef.update({
      status: 'reembolsada',
      lastError: `Pago ${cleanStatus} en Mercado Pago`,
      updatedAt: ServerFieldValue.serverTimestamp(),
    });
    if (cartOrder.excelOrderId) {
      await db
        .collection('excelOrders')
        .doc(cartOrder.excelOrderId)
        .set(
          {
            status: 'anulada',
            lastError: `Pago ${cleanStatus} en Mercado Pago`,
          },
          { merge: true }
        );
    }
    if (cartOrder.equilibrioOrderId || (cartOrder.hasEquilibrio && cartOrder.uid)) {
      await handleEquilibrioNonApprovedStatus({
        mpPaymentId: params.mpPaymentId,
        mpStatus: cleanStatus,
        orderId: cartOrder.equilibrioOrderId,
        uidHint: cartOrder.uid,
        payerEmail: params.payerEmail || cartOrder.buyerEmail,
        amountCLP: params.amountCLP,
      });
    }
    if (cartOrder.personalBudgetOrderId || (cartOrder.hasPersonalBudget && cartOrder.uid)) {
      await handleEquilibrioNonApprovedStatus({
        mpPaymentId: params.mpPaymentId,
        mpStatus: cleanStatus,
        orderId:
          cartOrder.personalBudgetOrderId ||
          (cartOrder.uid ? `growy_${cartOrder.uid}_personal_budget` : undefined),
        uidHint: cartOrder.uid,
        payerEmail: params.payerEmail || cartOrder.buyerEmail,
        amountCLP: params.amountCLP,
      });
    }
    return { handled: true, action: 'revoked' };
  }

  if (cleanStatus === 'rejected' || cleanStatus === 'cancelled') {
    await cartRef.update({
      status: 'rechazada',
      lastError: `Pago ${cleanStatus} en Mercado Pago`,
      updatedAt: ServerFieldValue.serverTimestamp(),
    });
    return { handled: true, action: 'marked_rejected' };
  }

  return { handled: true, action: 'pending' };
}

export async function verifyCartOrderFromReturn(params: {
  req: Request;
  orderId: string;
  paymentId?: string;
  uidHint?: string;
}): Promise<{
  ok: boolean;
  status: string;
  hasEquilibrio?: boolean;
  hasExcel?: boolean;
  hasPersonalBudget?: boolean;
  equilibrioActivated?: boolean;
  excelDelivered?: boolean;
  personalBudgetActivated?: boolean;
  nextPaymentDueAt?: string;
  personalBudgetNextDueAt?: string;
  licenseId?: string;
  message: string;
}> {
  const { db } = await ensureServerPaymentFirestore();
  const snap = await db.collection('cartOrders').doc(params.orderId).get();
  if (!snap.exists) {
    return { ok: false, status: 'not_found', message: 'No encontramos esa orden de compra.' };
  }
  const cartOrder = snap.data() as CartOrderFirestoreDoc;

  if (cartOrder.uid && params.uidHint && cartOrder.uid !== params.uidHint) {
    return {
      ok: false,
      status: 'forbidden',
      message: 'Esta orden pertenece a otra cuenta de usuario.',
    };
  }

  if (cartOrder.status === 'pagada') {
    return {
      ok: true,
      status: 'pagada',
      hasEquilibrio: cartOrder.hasEquilibrio,
      hasExcel: cartOrder.hasExcel,
      hasPersonalBudget: Boolean(cartOrder.hasPersonalBudget),
      equilibrioActivated: cartOrder.hasEquilibrio,
      excelDelivered: cartOrder.hasExcel,
      personalBudgetActivated: Boolean(cartOrder.hasPersonalBudget),
      licenseId: cartOrder.licenseId,
      message: 'Tu compra ya fue confirmada y activada correctamente.',
    };
  }

  if (!process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()) {
    return {
      ok: false,
      status: cartOrder.status,
      message:
        'Recibimos el retorno de Mercado Pago. Si tu compra no se confirma en segundos, escríbenos a jose.growy@gmail.com.',
    };
  }

  const mpData = params.paymentId
    ? await fetchMercadoPagoPaymentById(params.paymentId)
    : await searchLatestMercadoPagoPaymentByExternalRef(params.orderId);

  if (!mpData) {
    return {
      ok: false,
      status: cartOrder.status,
      message: 'Mercado Pago aún no confirma el pago. Espera unos segundos y recarga si es necesario.',
    };
  }

  if (mpData.external_reference && mpData.external_reference !== params.orderId) {
    return {
      ok: false,
      status: 'mismatch',
      message: 'El pago consultado no corresponde a esta orden del carrito.',
    };
  }

  if (mpData.status !== 'approved') {
    await handleCartNonApprovedStatus({
      cartOrderId: params.orderId,
      mpPaymentId: mpData.id || params.paymentId || '',
      mpStatus: mpData.status,
      payerEmail: mpData.payerEmail,
      amountCLP: mpData.transaction_amount,
    });
    return {
      ok: false,
      status: mpData.status || 'pending',
      message: `Estado actual del pago en Mercado Pago: ${mpData.status || 'pendiente'}.`,
    };
  }

  return fulfillCartOrderIdempotent({
    cartOrderId: params.orderId,
    mpPaymentId: mpData.id || params.paymentId || `ret_${Date.now()}`,
    mpApprovedAmount: mpData.transaction_amount,
    mpCurrency: mpData.currency_id,
    payerEmail: mpData.payerEmail,
    baseUrl: getPublicAppBaseUrl(params.req),
  });
}
