import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type webPushType from 'web-push';
import {
  checkIpRateLimit,
  fulfillExcelOrderIdempotent,
  generatePersonalizedExcelBuffer,
  generateUniqueLicenseId,
  getPublicAppBaseUrl,
  isAdminCredentialError,
  readExcelConfigFromFirestore,
  sanitizeAndValidateBuyerInput,
  sanitizeTestExcelRecipient,
  sendTestExcelEmail,
  verifyAdminRequest,
  verifyMercadoPagoPaymentForExcelOrder,
  verifySignedDownloadParams,
  type ExcelOrderDoc,
} from './server/excelDelivery';
import {
  ensureServerPaymentFirestore,
  isServerSessionError,
  ServerFieldValue,
} from './server/firebaseServerClient';
import {
  activateEquilibrioPaymentIdempotent,
  activatePersonalBudgetPaymentIdempotent,
  createEquilibrioCheckoutOrder,
  createPersonalBudgetCheckoutOrder,
  fetchMercadoPagoPaymentById,
  handleEquilibrioNonApprovedStatus,
  readPersonalBudgetPricingFromFirestore,
  recordUnmatchedPaymentInFirestore,
  resolveEquilibrioTargetForApprovedPayment,
  searchLatestMercadoPagoPaymentByExternalRef,
  verifyAuthenticatedUserRequest,
  verifyMercadoPagoWebhookSignature,
} from './server/equilibrioPayments';
import {
  createCartCheckoutSession,
  fulfillCartOrderIdempotent,
  handleCartNonApprovedStatus,
  incrementCouponUsageBestEffort,
  validateCouponForCheckout,
  verifyCartOrderFromReturn,
} from './server/couponsAndCart';
import { getAdminTrafficStats, recordSiteAnalyticsPing } from './server/siteAnalytics';
import {
  createMercadoPagoCheckoutOrder,
  getPublicOrderStatus,
  handleMercadoPagoOrdersWebhook,
  retryExcelDeliveryForOrder,
  syncOrderDeliveryStatusByExcelOrderId,
} from './server/mercadoPagoOrders';
import {
  checkEquilibrioPurchaseConflict,
  evaluateServerAccessStatus,
  hasActiveOrPendingEquilibrioSubscription,
  type UserAccessCandidate,
} from './server/accessControl';
import {
  buildPaymentReminderNotification,
  calculateDiscountedClp,
  toISODateLocal,
} from './src/finance/subscription';
import type {
  BillingDay,
  PaymentStatus,
  PlanType,
  UserProfile,
  UserRole,
} from './src/types/finance';

const require = createRequire(import.meta.url);
const webPush = require('web-push') as typeof webPushType;

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface StoredPushRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  accessStatus: 'pending' | 'active' | 'revoked';
  paymentStatus: PaymentStatus;
  planType?: PlanType;
  billingDay?: BillingDay;
  nextPaymentDueAt?: string;
  subscription: {
    endpoint: string;
    expirationTime?: number | null;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  enabled: boolean;
  lastNotifiedDate?: string;
  updatedAt: string;
}

const VAPID_FILE_PATH = path.resolve(process.cwd(), '.vapid-keys.json');
const PUSH_STORE_PATH = path.resolve(process.cwd(), '.push-subscriptions.json');

function loadOrCreateVapidKeys(): { publicKey: string; privateKey: string; subject: string } {
  const subject =
    process.env.VAPID_SUBJECT ||
    `mailto:${process.env.ADMIN_SUPPORT_EMAIL || 'jose.growy@gmail.com'}`;

  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY.trim(),
      privateKey: process.env.VAPID_PRIVATE_KEY.trim(),
      subject,
    };
  }

  try {
    if (fs.existsSync(VAPID_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE_PATH, 'utf8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject };
      }
    }
  } catch {
    // Regenerar si falla la lectura
  }

  const generated = webPush.generateVAPIDKeys();
  try {
    fs.writeFileSync(
      VAPID_FILE_PATH,
      JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }, null, 2),
      'utf8'
    );
  } catch (err) {
    console.warn('[WebPush] No se pudo persistir .vapid-keys.json:', err);
  }
  return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
}

function readPushStore(): StoredPushRecord[] {
  try {
    if (!fs.existsSync(PUSH_STORE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(PUSH_STORE_PATH, 'utf8')) as StoredPushRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePushStore(records: StoredPushRecord[]): void {
  try {
    fs.writeFileSync(PUSH_STORE_PATH, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.warn('[WebPush] No se pudo guardar .push-subscriptions.json:', err);
  }
}

function makePushRecordId(endpoint: string): string {
  return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeBackUrl(candidate: unknown): string {
  const fallback = (process.env.APP_URL || 'https://www.growychile.cl').trim();
  const base = /^https?:\/\//i.test(fallback) ? fallback : 'https://www.growychile.cl';
  if (typeof candidate !== 'string' || !candidate.trim()) return base;
  try {
    const parsed = new URL(candidate.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return base;
  } catch {
    return base;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Nunca exponer server-assets ni plantillas internas de Excel por HTTP
  app.use('/server-assets', (_req, res) => {
    res.status(404).end();
  });

  /**
   * Webhook unificado de Mercado Pago (Equilibrio mensual/anual y Equilibrio Lite Excel).
   * Valida x-signature (MP_WEBHOOK_SECRET), consulta GET /v1/payments/{id}, aplica idempotencia
   * y revoca accesos en caso de reembolso o contracargo.
   */
  app.post(
    '/api/webhooks/payment',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
        let payload: {
          event?: string;
          type?: string;
          action?: string;
          uid?: string;
          email?: string;
          paymentId?: string;
          planType?: 'monthly' | 'annual';
          status?: string;
          external_reference?: string;
          transaction_amount?: number;
          data?: { id?: string | number };
        } = {};

        if (rawBody.length > 0) {
          try {
            payload = JSON.parse(rawBody.toString('utf8')) as typeof payload;
          } catch {
            res.status(400).json({ error: 'JSON inválido en webhook de pago.' });
            return;
          }
        }

        const sigCheck = verifyMercadoPagoWebhookSignature({
          req,
          rawBody,
          parsedBody: payload as Record<string, unknown>,
        });
        if (!sigCheck.ok) {
          res.status(401).json({ error: sigCheck.reason || 'Firma de webhook inválida.' });
          return;
        }

        const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
        if (!sigCheck.verifiedWithSecret && !mpToken) {
          res.status(401).json({
            error:
              'Webhook rechazado: configura MP_WEBHOOK_SECRET o MERCADOPAGO_ACCESS_TOKEN en el servidor para validar pagos.',
          });
          return;
        }

        const queryType =
          typeof req.query.type === 'string'
            ? req.query.type
            : typeof req.query.topic === 'string'
              ? req.query.topic
              : undefined;
        const queryDataId =
          typeof req.query['data.id'] === 'string'
            ? req.query['data.id']
            : typeof req.query.id === 'string'
              ? req.query.id
              : undefined;

        const eventType = payload.type || queryType;
        let mpPaymentId = payload.data?.id
          ? String(payload.data.id)
          : payload.paymentId || queryDataId;

        let effectiveStatus = String(
          payload.status || (payload.event === 'payment.succeeded' ? 'approved' : '')
        ).toLowerCase();
        let detectedPlan: PlanType = payload.planType === 'annual' ? 'annual' : 'monthly';
        let detectedExternalRef: string | undefined = payload.external_reference;
        let mpApprovedAmount = Number(payload.transaction_amount ?? 0);
        let mpCurrency = 'CLP';
        let payerEmail: string | undefined =
          typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : undefined;
        let mpMetadata: Record<string, unknown> | undefined;

        let isSubscriptionPreapprovalAuthorized = false;
        let preapprovalIdFromEvent: string | undefined;

        // Consultar estado autoritativo en API de Mercado Pago siempre que haya token configurado
        if (
          (eventType === 'payment' ||
            payload.action?.startsWith('payment.') ||
            Boolean(mpPaymentId)) &&
          mpPaymentId &&
          mpToken &&
          eventType !== 'subscription_preapproval' &&
          eventType !== 'subscription_authorized_payment'
        ) {
          const mpData = await fetchMercadoPagoPaymentById(mpPaymentId);
          if (mpData) {
            effectiveStatus = mpData.status;
            detectedExternalRef = mpData.external_reference || detectedExternalRef;
            mpApprovedAmount = mpData.transaction_amount;
            mpCurrency = mpData.currency_id;
            payerEmail = mpData.payerEmail || payerEmail;
            mpMetadata = mpData.metadata;
            if (mpApprovedAmount >= 45000) {
              detectedPlan = 'annual';
            }
          }
        } else if (
          eventType === 'subscription_authorized_payment' &&
          mpPaymentId &&
          mpToken
        ) {
          const authPayRes = await fetch(
            `https://api.mercadopago.com/authorized_payments/${encodeURIComponent(mpPaymentId)}`,
            {
              headers: {
                Authorization: `Bearer ${mpToken}`,
              },
            }
          );
          if (authPayRes.ok) {
            const authPayData = (await authPayRes.json()) as {
              status?: string;
              preapproval_id?: string;
              external_reference?: string;
              transaction_amount?: number;
              currency_id?: string;
              payment?: { id?: string | number; status?: string };
            };
            preapprovalIdFromEvent = authPayData.preapproval_id;
            const underlyingPaymentId = authPayData.payment?.id
              ? String(authPayData.payment.id)
              : undefined;
            if (underlyingPaymentId) {
              // Usar el ID real del pago para compartir idempotencia con eventos `type: payment`
              const mpData = await fetchMercadoPagoPaymentById(underlyingPaymentId);
              if (mpData) {
                effectiveStatus = mpData.status;
                detectedExternalRef =
                  mpData.external_reference || authPayData.external_reference || detectedExternalRef;
                mpApprovedAmount = mpData.transaction_amount;
                mpCurrency = mpData.currency_id;
                payerEmail = mpData.payerEmail || payerEmail;
                mpMetadata = mpData.metadata;
                mpPaymentId = underlyingPaymentId;
                payload.paymentId = underlyingPaymentId;
                if (payload.data) {
                  payload.data.id = underlyingPaymentId;
                }
              }
            }
            if ((!payerEmail || detectedPlan !== 'annual') && authPayData.preapproval_id) {
              const preRes = await fetch(
                `https://api.mercadopago.com/preapproval/${encodeURIComponent(authPayData.preapproval_id)}`,
                {
                  headers: { Authorization: `Bearer ${mpToken}` },
                }
              );
              if (preRes.ok) {
                const preData = (await preRes.json()) as {
                  external_reference?: string;
                  payer_email?: string;
                  auto_recurring?: {
                    frequency?: number;
                    frequency_type?: string;
                    transaction_amount?: number;
                    currency_id?: string;
                  };
                };
                detectedExternalRef = detectedExternalRef || preData.external_reference;
                payerEmail = payerEmail || preData.payer_email?.trim().toLowerCase();
                if (
                  preData.auto_recurring?.frequency === 12 ||
                  Number(preData.auto_recurring?.transaction_amount ?? 0) >= 45000
                ) {
                  detectedPlan = 'annual';
                }
              }
            }
            if (!effectiveStatus) {
              const rawAuthStatus = String(
                authPayData.payment?.status || authPayData.status || ''
              ).toLowerCase();
              effectiveStatus =
                rawAuthStatus === 'processed' || rawAuthStatus === 'authorized'
                  ? 'approved'
                  : rawAuthStatus;
            }
            if (!mpApprovedAmount) {
              mpApprovedAmount = Number(authPayData.transaction_amount ?? 0);
            }
            if (authPayData.currency_id) {
              mpCurrency = String(authPayData.currency_id).toUpperCase();
            }
            if (mpApprovedAmount >= 45000) {
              detectedPlan = 'annual';
            }
          }
        } else if (
          (eventType === 'subscription_preapproval' ||
            payload.action?.includes('preapproval')) &&
          mpPaymentId &&
          mpToken
        ) {
          preapprovalIdFromEvent = mpPaymentId;
          const preRes = await fetch(
            `https://api.mercadopago.com/preapproval/${encodeURIComponent(mpPaymentId)}`,
            {
              headers: {
                Authorization: `Bearer ${mpToken}`,
              },
            }
          );
          if (preRes.ok) {
            const preData = (await preRes.json()) as {
              status?: string;
              external_reference?: string;
              payer_email?: string;
              auto_recurring?: {
                frequency?: number;
                frequency_type?: string;
                transaction_amount?: number;
                currency_id?: string;
              };
            };
            const preStatus = String(preData.status || '').toLowerCase();
            effectiveStatus =
              preStatus === 'authorized' || preStatus === 'approved' ? 'approved' : preStatus;
            isSubscriptionPreapprovalAuthorized = effectiveStatus === 'approved';
            detectedExternalRef = preData.external_reference || detectedExternalRef;
            mpApprovedAmount = Number(preData.auto_recurring?.transaction_amount ?? 0);
            mpCurrency = String(preData.auto_recurring?.currency_id || 'CLP').toUpperCase();
            payerEmail = preData.payer_email?.trim().toLowerCase() || payerEmail;
            if (
              preData.auto_recurring?.frequency === 12 ||
              mpApprovedAmount >= 45000
            ) {
              detectedPlan = 'annual';
            }
          }
        }

        const isApproved = effectiveStatus === 'approved' || effectiveStatus === 'paid';

        // 0. Autorización de suscripción (`subscription_preapproval` authorized): solo sincroniza estado de débito automático
        // para no duplicar la extensión de vigencia que procesará el pago efectivo (`payment` / `subscription_authorized_payment`).
        if (isSubscriptionPreapprovalAuthorized && preapprovalIdFromEvent) {
          try {
            const target = await resolveEquilibrioTargetForApprovedPayment({
              mpPaymentId: preapprovalIdFromEvent,
              amountCLP: mpApprovedAmount,
              externalReference: detectedExternalRef,
              payerEmail,
              metadata: mpMetadata,
              uidHint: payload.uid,
              planHint: detectedPlan,
            });
            if (target.found) {
              const { db } = await ensureServerPaymentFirestore();
              await db.collection('users').doc(target.uid).set(
                target.productCode === 'personal_budget'
                  ? {
                      personalBudgetPreapprovalId: preapprovalIdFromEvent.slice(0, 120),
                      personalBudgetSubscriptionStatus: 'authorized',
                      updatedAt: ServerFieldValue.serverTimestamp(),
                    }
                  : {
                      mpPreapprovalId: preapprovalIdFromEvent.slice(0, 120),
                      mpSubscriptionStatus: 'authorized',
                      autoRenewEnabled: true,
                      updatedAt: ServerFieldValue.serverTimestamp(),
                    },
                { merge: true }
              );
            }
          } catch (preSyncErr) {
            if (!isServerSessionError(preSyncErr) && !isAdminCredentialError(preSyncErr)) {
              console.error('[Webhook Preapproval] Error sincronizando suscripción:', preSyncErr);
            }
          }
          res.status(200).json({
            received: true,
            subscriptionAuthorized: true,
            preapprovalId: preapprovalIdFromEvent,
          });
          return;
        }

        // 1. Manejo de estados NO aprobados (reembolsos, contracargos, rechazos, pendientes)
        if (!isApproved) {
          try {
            if (detectedExternalRef?.startsWith('cart_')) {
              const cartOutcome = await handleCartNonApprovedStatus({
                cartOrderId: detectedExternalRef,
                mpPaymentId: mpPaymentId || `evt_${Date.now()}`,
                mpStatus: effectiveStatus || 'pending',
                payerEmail,
                amountCLP: mpApprovedAmount,
              });
              res.status(200).json({
                received: true,
                cartOrder: detectedExternalRef,
                activated: false,
                status: effectiveStatus || 'pending',
                action: cartOutcome.action,
              });
              return;
            }

            if (
              detectedExternalRef?.startsWith('exl_') &&
              (effectiveStatus === 'refunded' || effectiveStatus === 'charged_back')
            ) {
              const { db } = await ensureServerPaymentFirestore();
              await db
                .collection('excelOrders')
                .doc(detectedExternalRef)
                .set(
                  {
                    status: 'anulada',
                    lastError: `Pago ${effectiveStatus} en Mercado Pago (${mpPaymentId ?? 'sin-id'})`,
                  },
                  { merge: true }
                );
              res.status(200).json({
                received: true,
                excelOrder: detectedExternalRef,
                revoked: true,
                status: effectiveStatus,
              });
              return;
            }

            if (mpPaymentId || detectedExternalRef || payload.uid || payerEmail) {
              const nonApprovedOutcome = await handleEquilibrioNonApprovedStatus({
                mpPaymentId: mpPaymentId || `evt_${Date.now()}`,
                mpStatus: effectiveStatus || 'pending',
                orderId: detectedExternalRef,
                uidHint:
                  typeof mpMetadata?.uid === 'string'
                    ? mpMetadata.uid
                    : payload.uid,
                payerEmail,
                amountCLP: mpApprovedAmount,
                isPreapprovalEvent:
                  eventType === 'subscription_preapproval' ||
                  payload.action?.includes('preapproval'),
              });
              res.status(200).json({
                received: true,
                activated: false,
                status: effectiveStatus || 'pending',
                action: nonApprovedOutcome.action,
              });
              return;
            }
          } catch (nonApprovedErr) {
            if (!isServerSessionError(nonApprovedErr) && !isAdminCredentialError(nonApprovedErr)) {
              console.error('[Webhook Pago] Error manejando estado no aprobado:', nonApprovedErr);
            }
          }

          res.status(200).json({
            received: true,
            activated: false,
            status: effectiveStatus || 'ignored',
            reason: 'Evento pendiente o ignorado',
          });
          return;
        }

        // 2. Pago aprobado para Carrito de Compra (`external_reference = cart_...`)
        if (detectedExternalRef && detectedExternalRef.startsWith('cart_')) {
          try {
            const cartResult = await fulfillCartOrderIdempotent({
              cartOrderId: detectedExternalRef,
              mpPaymentId: mpPaymentId || `wh_${Date.now().toString(36)}`,
              mpApprovedAmount,
              mpCurrency,
              payerEmail,
              baseUrl: getPublicAppBaseUrl(req),
            });
            res.status(200).json({
              received: true,
              cartOrder: detectedExternalRef,
              activated: cartResult.ok,
              alreadyProcessed: cartResult.alreadyProcessed,
              status: cartResult.status,
              equilibrioActivated: Boolean(cartResult.equilibrioActivated),
              excelDelivered: Boolean(cartResult.excelDelivered),
              personalBudgetActivated: Boolean(cartResult.personalBudgetActivated),
            });
            return;
          } catch (cartErr) {
            if (isServerSessionError(cartErr) || isAdminCredentialError(cartErr)) {
              res.status(200).json({
                received: true,
                cartOrder: detectedExternalRef,
                activated: false,
                note: 'Webhook validado. Configura FIREBASE_SERVER_EMAIL y FIREBASE_SERVER_PASSWORD para activación automática en Firestore.',
              });
              return;
            }
            console.error('[Webhook Cart] Error procesando orden del carrito:', cartErr);
            res.status(200).json({
              received: true,
              cartOrder: detectedExternalRef,
              activated: false,
            });
            return;
          }
        }

        // 3. Pago aprobado para Equilibrio Lite Excel (`external_reference = exl_...`)
        if (detectedExternalRef && detectedExternalRef.startsWith('exl_')) {
          try {
            const { db } = await ensureServerPaymentFirestore();
            const orderSnap = await db.collection('excelOrders').doc(detectedExternalRef).get();
            if (orderSnap.exists) {
              const order = orderSnap.data() as ExcelOrderDoc;
              if (
                (mpCurrency && mpCurrency !== 'CLP') ||
                (mpApprovedAmount > 0 && mpApprovedAmount < order.amountCLP)
              ) {
                res.status(200).json({
                  received: true,
                  excelOrder: detectedExternalRef,
                  delivered: false,
                  reason: 'Moneda o monto aprobado inferior al requerido.',
                });
                return;
              }
              const result = await fulfillExcelOrderIdempotent({
                orderId: detectedExternalRef,
                paymentReference: mpPaymentId ? `MP-${mpPaymentId}` : undefined,
                baseUrl: getPublicAppBaseUrl(req),
              });
              if (result.ok && !result.alreadyDelivered && order.couponCode) {
                await incrementCouponUsageBestEffort(db, order.couponCode);
              }
              if (mpPaymentId && result.ok) {
                const cleanId = mpPaymentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
                await db
                  .collection('processedPayments')
                  .doc(`mp_${cleanId}`)
                  .set(
                    {
                      id: `mp_${cleanId}`,
                      mpPaymentId: cleanId,
                      productCode: 'excel_lite',
                      email: order.email.toLowerCase(),
                      orderId: detectedExternalRef,
                      amountCLP: mpApprovedAmount || order.amountCLP,
                      status: 'approved',
                      outcome: 'activated',
                      processedAt: new Date().toISOString(),
                      createdAt: ServerFieldValue.serverTimestamp(),
                    },
                    { merge: true }
                  );
              }
              res.status(200).json({
                received: true,
                excelOrder: detectedExternalRef,
                status: result.status,
                delivered: result.ok,
                alreadyDelivered: Boolean(result.alreadyDelivered),
              });
              return;
            }
          } catch (excelWebhookErr) {
            console.error('[Webhook Excel] Error procesando entrega:', excelWebhookErr);
            res.status(200).json({ received: true, excelOrder: detectedExternalRef, delivered: false });
            return;
          }
        }

        // 3. Pago aprobado para Equilibrio SaaS (Mensual o Anual)
        try {
          const target = await resolveEquilibrioTargetForApprovedPayment({
            mpPaymentId: mpPaymentId || '',
            amountCLP: mpApprovedAmount,
            externalReference: detectedExternalRef,
            payerEmail,
            metadata: mpMetadata,
            uidHint: payload.uid,
            planHint: detectedPlan,
          });

          if (!target.found) {
            if (mpPaymentId) {
              await recordUnmatchedPaymentInFirestore({
                mpPaymentId,
                amountCLP: mpApprovedAmount,
                payerEmail,
                status: effectiveStatus,
                reason: target.reason,
                externalReference: detectedExternalRef,
              });
            }
            res.status(200).json({
              received: true,
              activated: false,
              paymentId: mpPaymentId ?? null,
              reason: target.reason,
            });
            return;
          }

          if (
            (mpCurrency && mpCurrency !== 'CLP') ||
            (mpApprovedAmount > 0 && mpApprovedAmount < target.minExpectedCLP)
          ) {
            res.status(200).json({
              received: true,
              activated: false,
              paymentId: mpPaymentId ?? null,
              reason: 'Monto o moneda menor al valor del plan.',
            });
            return;
          }

          const effectivePaymentId = mpPaymentId || `wh_${Date.now().toString(36)}`;

          if (target.productCode === 'personal_budget') {
            const pbActivation = await activatePersonalBudgetPaymentIdempotent({
              mpPaymentId: effectivePaymentId,
              uid: target.uid,
              amountCLP: mpApprovedAmount || target.minExpectedCLP,
              orderId: target.orderId,
              payerEmail,
            });

            console.info('[Webhook Presupuesto Personal $990]', {
              uid: target.uid,
              paymentId: effectivePaymentId,
              alreadyProcessed: pbActivation.alreadyProcessed,
              nextDue: pbActivation.nextPaymentDueAt,
              emailed: pbActivation.emailed,
            });

            res.status(200).json({
              received: true,
              productCode: 'personal_budget',
              activated: pbActivation.ok,
              alreadyProcessed: pbActivation.alreadyProcessed,
              paymentId: effectivePaymentId,
              nextPaymentDueAt: pbActivation.nextPaymentDueAt,
            });
            return;
          }

          const activation = await activateEquilibrioPaymentIdempotent({
            mpPaymentId: effectivePaymentId,
            uid: target.uid,
            planType: target.planType,
            billingDayHint: target.billingDayHint,
            amountCLP: mpApprovedAmount || target.minExpectedCLP,
            orderId: target.orderId,
            payerEmail,
          });

          console.info(
            `[Webhook Equilibrio ${target.planType === 'annual' ? '$49.990 Anual' : '$5.990 Mensual'}]`,
            {
              uid: target.uid,
              paymentId: effectivePaymentId,
              alreadyProcessed: activation.alreadyProcessed,
              nextDue: activation.nextPaymentDueAt,
              emailed: activation.emailed,
            }
          );

          res.status(200).json({
            received: true,
            productCode: 'equilibrio',
            activated: activation.ok,
            alreadyProcessed: activation.alreadyProcessed,
            paymentId: effectivePaymentId,
            planType: activation.planType,
            nextPaymentDueAt: activation.nextPaymentDueAt,
          });
        } catch (adminErr) {
          if (isServerSessionError(adminErr) || isAdminCredentialError(adminErr)) {
            res.status(200).json({
              received: true,
              activated: false,
              paymentId: mpPaymentId ?? null,
              planType: detectedPlan,
              note: 'Webhook validado. Configura FIREBASE_SERVER_EMAIL y FIREBASE_SERVER_PASSWORD para activación automática en Firestore.',
            });
            return;
          }
          throw adminErr;
        }
      } catch (err) {
        console.error('[Webhook Pago] Error:', err);
        res.status(400).json({ error: 'Payload inválido en webhook de pago.' });
      }
    }
  );

  app.use(express.json({ limit: '2mb' }));

  /**
   * 1) POST /api/checkout
   * API de Orders de Mercado Pago Checkout Pro (Chile, CLP).
   * Recibe solo IDs de productos, cantidades y email; devuelve únicamente { checkout_url }.
   */
  app.post('/api/checkout', async (req, res) => {
    const rate = checkIpRateLimit(req, 'create', 20, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Demasiados intentos seguidos. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    let authUid: string | undefined;
    let authEmail: string | undefined;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const authCheck = await verifyAuthenticatedUserRequest(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ error: authCheck.error });
        return;
      }
      authUid = authCheck.uid;
      authEmail = authCheck.email;
    }

    const body = (req.body ?? {}) as {
      items?: unknown;
      email?: unknown;
      buyerName?: unknown;
      name?: unknown;
    };

    const result = await createMercadoPagoCheckoutOrder({
      req,
      rawItems: body.items,
      rawEmail: body.email,
      rawBuyerName: body.buyerName ?? body.name,
      authUid,
      authEmail,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(200).json({ checkout_url: result.checkout_url });
  });

  /**
   * 2) POST /api/webhooks/mercadopago
   * Valida la firma con WebhookSignatureValidator del paquete "mercadopago",
   * consulta GET /v1/orders/{id} y actualiza el pedido de forma idempotente.
   */
  app.post('/api/webhooks/mercadopago', async (req, res) => {
    const outcome = await handleMercadoPagoOrdersWebhook(req);
    res.status(outcome.status).json(outcome.body);
  });

  /**
   * 3) GET /api/pedidos/:id/estado
   * Devuelve únicamente el estado del pedido y entrega no personal (sin datos personales).
   */
  app.get('/api/pedidos/:id/estado', async (req, res) => {
    const rate = checkIpRateLimit(req, 'verify', 60, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Demasiadas consultas. Intenta en unos segundos.' });
      return;
    }

    const outcome = await getPublicOrderStatus(String(req.params.id || '').trim());
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      estado: outcome.estado,
      hasExcel: outcome.hasExcel,
      deliveryStatus: outcome.deliveryStatus,
    });
  });

  /**
   * Punto 2: GET /api/account/access-status
   * Valida vencimiento y suscripción automática usando estrictamente la hora del servidor.
   */
  app.get('/api/account/access-status', async (req, res) => {
    const authCheck = await verifyAuthenticatedUserRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    try {
      const { db } = await ensureServerPaymentFirestore();
      const userSnap = await db.collection('users').doc(authCheck.uid).get();
      if (!userSnap.exists) {
        res.status(404).json({ ok: false, error: 'Perfil no encontrado.' });
        return;
      }
      const data = userSnap.data() as UserAccessCandidate;
      const evaluation = evaluateServerAccessStatus(
        { ...data, email: data.email || authCheck.email },
        new Date()
      );
      const subState = hasActiveOrPendingEquilibrioSubscription(data);

      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        ok: true,
        ...evaluation,
        planType: data.planType === 'annual' ? 'annual' : 'monthly',
        accessStatus: data.accessStatus || 'pending',
        mpSubscriptionStatus: subState.status,
        hasPreapprovalId: Boolean(subState.preapprovalId),
      });
    } catch (err) {
      if (isServerSessionError(err) || isAdminCredentialError(err)) {
        res.status(503).json({
          ok: false,
          error: 'Servicio de validación no disponible en este servidor.',
        });
        return;
      }
      console.error('[Access Status] Error evaluando acceso:', err);
      res.status(500).json({ ok: false, error: 'No pudimos validar tu acceso en el servidor.' });
    }
  });

  /**
   * Crear sesión Checkout Pro de Mercado Pago para Equilibrio (mensual o anual) con external_reference
   * y cupón opcional validado en servidor.
   */
  app.post('/api/payments/equilibrio-checkout', async (req, res) => {
    const rate = checkIpRateLimit(req, 'create', 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        error: `Demasiados intentos seguidos. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    const authUser = await verifyAuthenticatedUserRequest(req);
    if (!authUser.ok) {
      res.status(authUser.status).json({ ok: false, error: authUser.error });
      return;
    }

    const { planType, billingDay, couponCode } = (req.body ?? {}) as {
      planType?: PlanType;
      billingDay?: BillingDay;
      couponCode?: string;
    };
    const resolvedPlan: PlanType = planType === 'annual' ? 'annual' : 'monthly';
    const resolvedDay: BillingDay | undefined =
      billingDay === 5 || billingDay === 15 || billingDay === 30 ? billingDay : undefined;

    let validatedCoupon: { code: string; discountPercent: 15 | 50 } | undefined;
    if (typeof couponCode === 'string' && couponCode.trim()) {
      const check = await validateCouponForCheckout(couponCode);
      if (!check.valid) {
        res.status(400).json({ ok: false, error: check.message });
        return;
      }
      validatedCoupon = {
        code: check.coupon.code,
        discountPercent: check.coupon.discountPercent,
      };
    }

    try {
      const result = await createEquilibrioCheckoutOrder({
        req,
        uid: authUser.uid,
        email: authUser.email,
        displayName: authUser.displayName,
        planType: resolvedPlan,
        billingDay: resolvedDay,
        coupon: validatedCoupon,
      });
      res.status(200).json(result);
    } catch (err) {
      console.error('[Equilibrio Checkout] Error:', err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'No pudimos preparar el enlace de pago en este momento.';
      const statusCode = message.includes('MERCADOPAGO_ACCESS_TOKEN') ? 503 : 500;
      res.status(statusCode).json({
        ok: false,
        error: message,
      });
    }
  });

  /**
   * Crear sesión de checkout/suscripción de Mercado Pago para Presupuesto Personal ($990 CLP/mes)
   * usando el link configurado por el administrador o Preferencia con cupón validado en servidor.
   */
  app.post('/api/payments/personal-budget-checkout', async (req, res) => {
    const rate = checkIpRateLimit(req, 'pb_create', 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        error: `Demasiados intentos seguidos. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    const authUser = await verifyAuthenticatedUserRequest(req);
    if (!authUser.ok) {
      res.status(authUser.status).json({ ok: false, error: authUser.error });
      return;
    }

    const { couponCode } = (req.body ?? {}) as { couponCode?: string };
    let validatedCoupon: { code: string; discountPercent: 15 | 50 } | undefined;
    if (typeof couponCode === 'string' && couponCode.trim()) {
      const check = await validateCouponForCheckout(couponCode);
      if (!check.valid) {
        res.status(400).json({ ok: false, error: check.message });
        return;
      }
      validatedCoupon = {
        code: check.coupon.code,
        discountPercent: check.coupon.discountPercent,
      };
    }

    try {
      const result = await createPersonalBudgetCheckoutOrder({
        req,
        uid: authUser.uid,
        email: authUser.email,
        displayName: authUser.displayName,
        coupon: validatedCoupon,
      });
      res.status(200).json(result);
    } catch (err) {
      console.error('[PersonalBudget Checkout] Error:', err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'No pudimos preparar tu suscripción de Presupuesto Personal en este momento.';
      const statusCode = message.includes('MERCADOPAGO_ACCESS_TOKEN')
        ? 503
        : message.includes('administrador')
          ? 400
          : 500;
      res.status(statusCode).json({ ok: false, error: message });
    }
  });

  /**
   * Validar un cupón de descuento (15% o 50%) en servidor sin exponer el listado completo.
   */
  app.post('/api/coupons/validate', async (req, res) => {
    const rate = checkIpRateLimit(req, 'coupon_validate', 30, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        valid: false,
        message: `Demasiados intentos seguidos. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const check = await validateCouponForCheckout(rawCode);
    res.status(200).json(check);
  });

  /**
   * Crear sesión de checkout unificada desde el Carrito de Compra (Equilibrio y/o Equilibrio Lite Excel)
   * con aplicación de cupón de descuento validada en el servidor.
   */
  app.post('/api/cart/checkout', async (req, res) => {
    const rate = checkIpRateLimit(req, 'cart_checkout', 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        error: `Demasiados intentos seguidos. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    let authUser: { uid: string; email: string; displayName: string } | null = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const authCheck = await verifyAuthenticatedUserRequest(req);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }
      authUser = {
        uid: authCheck.uid,
        email: authCheck.email,
        displayName: authCheck.displayName,
      };
    }

    const {
      items,
      couponCode,
      billingDay,
      buyerName,
      buyerEmail,
      buyerEmailConfirm,
      termsAccepted,
    } = (req.body ?? {}) as {
      items?: unknown;
      couponCode?: unknown;
      billingDay?: unknown;
      buyerName?: unknown;
      buyerEmail?: unknown;
      buyerEmailConfirm?: unknown;
      termsAccepted?: unknown;
    };

    try {
      const outcome = await createCartCheckoutSession({
        req,
        rawItems: items,
        couponCode,
        billingDay,
        buyerName,
        buyerEmail,
        buyerEmailConfirm,
        termsAccepted,
        authUser,
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ ok: false, error: outcome.error });
        return;
      }
      res.status(200).json(outcome);
    } catch (err) {
      console.error('[Cart Checkout] Error:', err);
      res.status(500).json({
        ok: false,
        error: 'No pudimos preparar tu pago del carrito en este momento.',
      });
    }
  });

  /**
   * Verificar retorno de Mercado Pago para órdenes del Carrito de Compra (`cart_...`).
   */
  app.post('/api/cart/verify-payment', async (req, res) => {
    const rate = checkIpRateLimit(req, 'verify', 30, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        message: `Demasiadas verificaciones seguidas. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    let uidHint: string | undefined;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      const authCheck = await verifyAuthenticatedUserRequest(req);
      if (authCheck.ok) {
        uidHint = authCheck.uid;
      }
    }

    const { orderId, paymentId } = (req.body ?? {}) as {
      orderId?: unknown;
      paymentId?: unknown;
    };
    const cleanOrderId = typeof orderId === 'string' ? orderId.trim() : '';
    if (!/^cart_[a-zA-Z0-9_-]{4,120}$/.test(cleanOrderId)) {
      res.status(400).json({ ok: false, message: 'Identificador de orden del carrito inválido.' });
      return;
    }
    const cleanPaymentId =
      typeof paymentId === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(paymentId.trim())
        ? paymentId.trim()
        : undefined;

    try {
      const result = await verifyCartOrderFromReturn({
        req,
        orderId: cleanOrderId,
        paymentId: cleanPaymentId,
        uidHint,
      });
      res.status(200).json(result);
    } catch (err) {
      console.error('[Cart Verify] Error:', err);
      if (isServerSessionError(err) || isAdminCredentialError(err)) {
        res.status(200).json({
          ok: false,
          status: 'pendiente',
          message:
            'Recibimos el retorno de Mercado Pago. Si tu compra no se confirma en segundos, escríbenos a jose.growy@gmail.com.',
        });
        return;
      }
      res.status(500).json({
        ok: false,
        message: 'No pudimos verificar el pago del carrito en este momento.',
      });
    }
  });

  app.post('/api/payments/mercadopago-verify', async (req, res) => {
    const rate = checkIpRateLimit(req, 'verify', 30, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        verified: false,
        activated: false,
        message: `Demasiadas verificaciones seguidas. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    try {
      const authUser = await verifyAuthenticatedUserRequest(req);
      if (!authUser.ok) {
        res.status(authUser.status).json({
          verified: false,
          activated: false,
          message: authUser.error,
        });
        return;
      }

      const { paymentId, orderId, planType, billingDay } = req.body as {
        paymentId?: string;
        orderId?: string;
        uid?: string;
        email?: string;
        planType?: PlanType;
        billingDay?: BillingDay;
      };

      const verifiedUid = authUser.uid;
      const verifiedEmail = authUser.email;

      const cleanPaymentId =
        typeof paymentId === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(paymentId.trim())
          ? paymentId.trim()
          : '';
      const cleanOrderId =
        typeof orderId === 'string' && /^[a-zA-Z0-9_-]{6,128}$/.test(orderId.trim())
          ? orderId.trim()
          : '';

      if (!cleanPaymentId && !cleanOrderId) {
        res.status(400).json({
          verified: false,
          activated: false,
          message: 'Falta paymentId o orderId para verificar.',
        });
        return;
      }

      if (!process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()) {
        res.status(200).json({
          verified: false,
          activated: false,
          message:
            'Recibimos el retorno de Mercado Pago. Si tu cuenta no se activa automáticamente en segundos, adjunta tu comprobante abajo para que el administrador la habilite.',
        });
        return;
      }

      const mpData = cleanPaymentId
        ? await fetchMercadoPagoPaymentById(cleanPaymentId)
        : await searchLatestMercadoPagoPaymentByExternalRef(cleanOrderId);

      if (!mpData) {
        res.status(200).json({
          verified: false,
          activated: false,
          message: 'No pudimos consultar ese pago en Mercado Pago todavía. Intenta en unos segundos.',
        });
        return;
      }

      if (cleanOrderId && mpData.external_reference && mpData.external_reference !== cleanOrderId) {
        res.status(200).json({
          verified: false,
          activated: false,
          message: 'El identificador de pago no corresponde a esta orden.',
        });
        return;
      }

      if (mpData.status !== 'approved') {
        try {
          await handleEquilibrioNonApprovedStatus({
            mpPaymentId: mpData.id || cleanPaymentId,
            mpStatus: mpData.status,
            orderId: cleanOrderId || mpData.external_reference,
            uidHint: verifiedUid,
            amountCLP: mpData.transaction_amount,
          });
        } catch {
          // Ignorar si no hay credenciales Admin SDK locales
        }
        res.status(200).json({
          verified: false,
          activated: false,
          status: mpData.status,
          message: `Estado actual del pago en Mercado Pago: ${mpData.status || 'pendiente'}.`,
        });
        return;
      }

      const detectedPlan: PlanType =
        mpData.transaction_amount >= 45000 || planType === 'annual' ? 'annual' : 'monthly';

      try {
        const target = await resolveEquilibrioTargetForApprovedPayment({
          mpPaymentId: mpData.id,
          amountCLP: mpData.transaction_amount,
          externalReference: mpData.external_reference || cleanOrderId,
          payerEmail: mpData.payerEmail || verifiedEmail,
          metadata: mpData.metadata,
          uidHint: verifiedUid,
          planHint: detectedPlan,
        });

        if (!target.found) {
          res.status(200).json({
            verified: true,
            activated: false,
            planType: detectedPlan,
            message:
              'Pago aprobado en Mercado Pago, pero el correo pagador no coincide con tu cuenta. Adjunta tu comprobante abajo para vinculación instantánea.',
          });
          return;
        }

        if (verifiedUid && target.uid !== verifiedUid) {
          res.status(403).json({
            verified: false,
            activated: false,
            message: 'Este pago pertenece a otra cuenta de usuario.',
          });
          return;
        }

        if (mpData.currency_id !== 'CLP' || mpData.transaction_amount < target.minExpectedCLP) {
          res.status(200).json({
            verified: false,
            activated: false,
            message: 'El monto o moneda del pago no coincide con el plan seleccionado.',
          });
          return;
        }

        if (target.productCode === 'personal_budget') {
          const pbActivation = await activatePersonalBudgetPaymentIdempotent({
            mpPaymentId: mpData.id,
            uid: target.uid,
            amountCLP: mpData.transaction_amount,
            orderId: target.orderId,
            payerEmail: mpData.payerEmail || verifiedEmail,
          });

          res.status(200).json({
            verified: true,
            activated: pbActivation.ok,
            productCode: 'personal_budget',
            nextPaymentDueAt: pbActivation.nextPaymentDueAt,
            message: pbActivation.ok
              ? `¡Suscripción a Presupuesto Personal ($990/mes) confirmada! Tu acceso quedó activo hasta el ${pbActivation.nextPaymentDueAt}.`
              : 'Pago aprobado en Mercado Pago. Si el acceso tarda en reflejarse, escríbenos o adjunta tu comprobante.',
          });
          return;
        }

        const activation = await activateEquilibrioPaymentIdempotent({
          mpPaymentId: mpData.id,
          uid: target.uid,
          planType: target.planType,
          billingDayHint: target.billingDayHint || billingDay,
          amountCLP: mpData.transaction_amount,
          orderId: target.orderId,
          payerEmail: mpData.payerEmail || verifiedEmail,
        });

        res.status(200).json({
          verified: true,
          activated: activation.ok,
          productCode: 'equilibrio',
          planType: activation.planType,
          nextPaymentDueAt: activation.nextPaymentDueAt,
          message: activation.ok
            ? `¡Pago ${activation.planType === 'annual' ? 'anual ($49.990 · 12 meses)' : 'mensual ($5.990)'} confirmado! Tu acceso a Equilibrio + Presupuesto Personal para Creadores de Grandes Ideas gratis quedó activo automáticamente hasta el ${activation.nextPaymentDueAt}.`
            : 'Pago aprobado en Mercado Pago. Adjunta tu comprobante abajo si el acceso tarda en reflejarse.',
        });
      } catch (adminErr) {
        if (isServerSessionError(adminErr) || isAdminCredentialError(adminErr)) {
          res.status(200).json({
            verified: true,
            activated: false,
            planType: detectedPlan,
            message:
              `Pago ${detectedPlan === 'annual' ? 'anual ($49.990 · 12 meses)' : 'mensual ($5.990)'} aprobado en Mercado Pago. Si el espacio aún aparece bloqueado, adjunta la captura abajo.`,
          });
          return;
        }
        throw adminErr;
      }
    } catch {
      res.status(200).json({
        verified: false,
        activated: false,
        message: 'No se pudo verificar el pago en línea en este momento.',
      });
    }
  });

  /**
   * 3.7 Suscripción recurrente automática con Mercado Pago (Preapproval)
   * Punto 5: Restaurado para equilibrio_monthly (se renueva automáticamente cada mes).
   * equilibrio_annual usa el Checkout Pro Orders API (/api/checkout).
   */
  app.post('/api/payments/mercadopago-subscription', async (req, res) => {
    try {
      const {
        uid,
        email,
        planType,
        productCode,
        monthlyPriceClp,
        fallbackUrl,
        backUrl,
      } = req.body as {
        uid?: string;
        email?: string;
        planType?: 'monthly' | 'annual';
        productCode?: 'equilibrio' | 'personal_budget';
        monthlyPriceClp?: number;
        annualPriceClp?: number;
        fallbackUrl?: string;
        backUrl?: string;
      };

      const isPersonalBudget = productCode === 'personal_budget';
      const mpToken = (
        process.env.MERCADOPAGO_ACCESS_TOKEN ||
        process.env.MP_ACCESS_TOKEN ||
        ''
      ).trim();

      let verifiedUid = uid;
      let cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 160) : '';

      if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        const authCheck = await verifyAuthenticatedUserRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        verifiedUid = authCheck.uid;
        cleanEmail = authCheck.email;
      } else if (!isPersonalBudget) {
        res.status(401).json({
          ok: false,
          error: 'Debes iniciar sesión con tu cuenta verificada para activar el débito automático mensual.',
        });
        return;
      }

      if (isPersonalBudget) {
        let db;
        try {
          db = (await ensureServerPaymentFirestore()).db;
        } catch {
          db = undefined;
        }
        const pbPricing = await readPersonalBudgetPricingFromFirestore(db);
        const rawCandidate =
          pbPricing.subscriptionUrl || (typeof fallbackUrl === 'string' ? fallbackUrl.trim() : '');
        const hasValidPbUrl = /^https?:\/\//i.test(rawCandidate);
        const safePbFallback = hasValidPbUrl ? sanitizeBackUrl(rawCandidate) : '';

        if (!mpToken || !cleanEmail) {
          if (!safePbFallback) {
            res.status(400).json({
              ok: false,
              error:
                'El administrador aún no ha configurado el link de suscripción de Mercado Pago para Presupuesto Personal.',
            });
            return;
          }
          res.status(200).json({
            ok: true,
            mode: 'manual_fallback',
            fallbackUrl: safePbFallback,
            message: 'Redirigiendo al enlace de suscripción configurado en Mercado Pago.',
          });
          return;
        }

        const mpRes = await fetch('https://api.mercadopago.com/preapproval', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mpToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            reason: 'GROWy Presupuesto Personal · Suscripción Mensual',
            external_reference: `growy_${(verifiedUid || 'pyme').slice(0, 48)}_personal_budget`,
            payer_email: cleanEmail,
            auto_recurring: {
              frequency: 1,
              frequency_type: 'months',
              transaction_amount: pbPricing.priceClp,
              currency_id: 'CLP',
            },
            back_url: sanitizeBackUrl(backUrl),
            status: 'pending',
          }),
        });

        if (!mpRes.ok) {
          if (!safePbFallback) {
            res.status(502).json({
              ok: false,
              error:
                'No pudimos abrir el débito automático de Mercado Pago y el link de respaldo aún no está configurado en Administración.',
            });
            return;
          }
          res.status(200).json({
            ok: true,
            mode: 'manual_fallback',
            fallbackUrl: safePbFallback,
            message:
              'Abrimos el link de suscripción configurado por el administrador en Mercado Pago.',
          });
          return;
        }

        const preData = (await mpRes.json()) as {
          id?: string;
          init_point?: string;
          sandbox_init_point?: string;
        };
        const initPoint = preData.init_point || preData.sandbox_init_point;
        if (!initPoint) {
          if (!safePbFallback) {
            res.status(502).json({
              ok: false,
              error: 'Mercado Pago no devolvió un enlace válido para Presupuesto Personal.',
            });
            return;
          }
          res.status(200).json({
            ok: true,
            mode: 'manual_fallback',
            fallbackUrl: safePbFallback,
            message: 'Abrimos el link de suscripción configurado en Mercado Pago.',
          });
          return;
        }

        res.status(200).json({
          ok: true,
          mode: 'preapproval',
          preapprovalId: preData.id,
          initPoint,
          message:
            'Redirigiendo a Mercado Pago para autorizar tu suscripción mensual ($990 CLP/mes).',
        });
        return;
      }

      // Punto 5: El plan anual usa exclusivamente Checkout Pro Orders API (/api/checkout)
      if (planType === 'annual') {
        res.status(400).json({
          ok: false,
          error:
            'El plan Equilibrio Anual se contrata como pago único por 12 meses mediante Checkout Pro (/api/checkout).',
        });
        return;
      }

      // Punto 3: Verificar que no exista una suscripción automática Equilibrio activa
      let db;
      try {
        db = (await ensureServerPaymentFirestore()).db;
      } catch {
        db = undefined;
      }
      if (db && verifiedUid) {
        try {
          const userSnap = await db.collection('users').doc(verifiedUid).get();
          if (userSnap.exists) {
            const conflict = checkEquilibrioPurchaseConflict(
              userSnap.data() as UserAccessCandidate
            );
            if (conflict.blocked) {
              res.status(conflict.status).json({ ok: false, error: conflict.error });
              return;
            }
          }
        } catch (err) {
          if (!isServerSessionError(err) && !isAdminCredentialError(err)) {
            console.error('[MP Subscription] Error verificando suscripción activa:', err);
          }
        }
      }

      const defaultSubUrl =
        process.env.VITE_MERCADOPAGO_MONTHLY_SUBSCRIPTION_URL || 'https://mpago.la/2feqLfB';
      const safeFallback = sanitizeBackUrl(fallbackUrl || defaultSubUrl);

      if (!mpToken || !cleanEmail) {
        res.status(200).json({
          ok: true,
          mode: 'manual_fallback',
          fallbackUrl: safeFallback,
          message: 'Redirigiendo al plan oficial de suscripción automática de Mercado Pago.',
        });
        return;
      }

      const amount = Math.max(1000, Math.round(Number(monthlyPriceClp) || 5990));

      const mpRes = await fetch('https://api.mercadopago.com/preapproval', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${mpToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason: 'GROWy Equilibrio · Suscripción Mensual PYME (renovación automática)',
          external_reference: `growy_${(verifiedUid || 'pyme').slice(0, 48)}_monthly`,
          payer_email: cleanEmail,
          auto_recurring: {
            frequency: 1,
            frequency_type: 'months',
            transaction_amount: amount,
            currency_id: 'CLP',
          },
          back_url: sanitizeBackUrl(backUrl),
          status: 'pending',
        }),
      });

      if (!mpRes.ok) {
        res.status(200).json({
          ok: true,
          mode: 'manual_fallback',
          fallbackUrl: safeFallback,
          message:
            'No pudimos abrir el débito automático en este momento, así que te llevamos al link oficial de Mercado Pago como respaldo.',
        });
        return;
      }

      const preData = (await mpRes.json()) as {
        id?: string;
        init_point?: string;
        sandbox_init_point?: string;
      };

      const initPoint = preData.init_point || preData.sandbox_init_point;
      if (!initPoint) {
        res.status(200).json({
          ok: true,
          mode: 'manual_fallback',
          fallbackUrl: safeFallback,
          message: 'Abrimos el link oficial de Mercado Pago como respaldo.',
        });
        return;
      }

      // Persistir preapproval pendiente en el servidor sin sobrescribir una suscripción activa previa
      if (db && verifiedUid && preData.id) {
        await db
          .collection('users')
          .doc(verifiedUid)
          .set(
            {
              mpPreapprovalId: preData.id,
              mpSubscriptionStatus: 'pending',
              planType: 'monthly',
              updatedAt: ServerFieldValue.serverTimestamp(),
            },
            { merge: true }
          )
          .catch(() => undefined);
      }

      res.status(200).json({
        ok: true,
        mode: 'preapproval',
        preapprovalId: preData.id,
        initPoint,
        message: 'Redirigiendo a Mercado Pago para autorizar tu suscripción automática mensual.',
      });
    } catch {
      if (req.body?.productCode === 'personal_budget') {
        res.status(400).json({
          ok: false,
          error:
            'No pudimos abrir la suscripción de Presupuesto Personal en Mercado Pago. Verifica el link configurado en Administración.',
        });
        return;
      }
      res.status(200).json({
        ok: true,
        mode: 'manual_fallback',
        fallbackUrl: sanitizeBackUrl(
          process.env.VITE_MERCADOPAGO_MONTHLY_SUBSCRIPTION_URL || 'https://mpago.la/2feqLfB'
        ),
        message: 'Abrimos el link directo de suscripción de Mercado Pago como respaldo.',
      });
    }
  });

  app.post('/api/payments/mercadopago-subscription-status', async (req, res) => {
    try {
      const { preapprovalId } = req.body as { preapprovalId?: string };
      const mpToken = (
        process.env.MERCADOPAGO_ACCESS_TOKEN ||
        process.env.MP_ACCESS_TOKEN ||
        ''
      ).trim();

      let authUid: string | null = null;
      if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        const authCheck = await verifyAuthenticatedUserRequest(req);
        if (authCheck.ok) {
          authUid = authCheck.uid;
        }
      }

      let resolvedPreapprovalId =
        typeof preapprovalId === 'string' && preapprovalId.trim() ? preapprovalId.trim() : '';

      // Si no se envió preapprovalId pero el usuario está autenticado, usar el guardado en su perfil
      if (!resolvedPreapprovalId && authUid) {
        try {
          const { db } = await ensureServerPaymentFirestore();
          const snap = await db.collection('users').doc(authUid).get();
          const storedId = (snap.data() as { mpPreapprovalId?: unknown } | undefined)?.mpPreapprovalId;
          if (typeof storedId === 'string' && storedId.trim()) {
            resolvedPreapprovalId = storedId.trim();
          }
        } catch {
          // continuar
        }
      }

      if (!resolvedPreapprovalId || !mpToken) {
        res.status(200).json({
          verified: false,
          status: 'pending',
          message:
            'Recibimos el retorno de suscripción. Si tu cuenta sigue pendiente en unos segundos, puedes adjuntar el comprobante o usar un código de acceso.',
        });
        return;
      }

      const mpRes = await fetch(
        `https://api.mercadopago.com/preapproval/${encodeURIComponent(resolvedPreapprovalId)}`,
        {
          headers: {
            Authorization: `Bearer ${mpToken}`,
          },
        }
      );

      if (!mpRes.ok) {
        res.status(200).json({
          verified: false,
          status: 'pending',
          message: 'No pudimos consultar la suscripción en Mercado Pago todavía.',
        });
        return;
      }

      const preData = (await mpRes.json()) as {
        status?: string;
        next_payment_date?: string;
        external_reference?: string;
      };
      const rawStatus = String(preData.status || 'pending').toLowerCase();
      const mappedStatus =
        rawStatus === 'authorized' || rawStatus === 'approved'
          ? 'authorized'
          : rawStatus === 'paused'
            ? 'paused'
            : rawStatus === 'cancelled'
              ? 'cancelled'
              : 'pending';

      // Sincronizar estado verificado en Firestore vía Admin SDK si coincide el titular
      if (authUid) {
        try {
          const { db } = await ensureServerPaymentFirestore();
          const userRef = db.collection('users').doc(authUid);
          const userSnap = await userRef.get();
          const userData = (userSnap.data() ?? {}) as {
            mpPreapprovalId?: string;
            nextPaymentDueAt?: string;
          };
          const extRef = String(preData.external_reference || '');
          const belongsToUser =
            userData.mpPreapprovalId === resolvedPreapprovalId ||
            extRef.startsWith(`growy_${authUid.slice(0, 48)}_`);

          if (belongsToUser && userSnap.exists) {
            const patch: Record<string, unknown> = {
              mpPreapprovalId: resolvedPreapprovalId,
              mpSubscriptionStatus: mappedStatus,
              autoRenewEnabled: mappedStatus === 'authorized',
              updatedAt: ServerFieldValue.serverTimestamp(),
            };
            if (mappedStatus === 'authorized') {
              patch.accessStatus = 'active';
              patch.paymentStatus = 'paid';
              patch.planType = 'monthly';
              patch.personalBudgetAccessStatus = 'active';
              if (
                typeof preData.next_payment_date === 'string' &&
                /^\d{4}-\d{2}-\d{2}/.test(preData.next_payment_date)
              ) {
                patch.nextPaymentDueAt = preData.next_payment_date.slice(0, 10);
                patch.personalBudgetNextPaymentDueAt = preData.next_payment_date.slice(0, 10);
              }
            }
            await userRef.set(patch, { merge: true });
          }
        } catch (err) {
          if (!isServerSessionError(err) && !isAdminCredentialError(err)) {
            console.warn('[MP Subscription Status] No se pudo sincronizar Firestore:', err);
          }
        }
      }

      res.status(200).json({
        verified: mappedStatus === 'authorized',
        status: mappedStatus,
        nextPaymentDate: preData.next_payment_date,
        message:
          mappedStatus === 'authorized'
            ? 'Tu débito automático mensual en Mercado Pago quedó autorizado correctamente.'
            : `Estado actual en Mercado Pago: ${mappedStatus}.`,
      });
    } catch {
      res.status(200).json({
        verified: false,
        status: 'pending',
        message: 'No pudimos confirmar tu suscripción automática en este momento.',
      });
    }
  });

  /**
   * Punto 3: Cancelar débito automático Equilibrio desde el servidor (verificando titularidad).
   */
  app.post('/api/payments/mercadopago-subscription-cancel', async (req, res) => {
    const authCheck = await verifyAuthenticatedUserRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const mpToken = (
      process.env.MERCADOPAGO_ACCESS_TOKEN ||
      process.env.MP_ACCESS_TOKEN ||
      ''
    ).trim();

    if (!mpToken) {
      res.status(503).json({
        ok: false,
        error:
          'Falta configurar MERCADOPAGO_ACCESS_TOKEN en el servidor para cancelar suscripciones automáticas.',
      });
      return;
    }

    try {
      const { db } = await ensureServerPaymentFirestore();
      const userRef = db.collection('users').doc(authCheck.uid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) {
        res.status(404).json({ ok: false, error: 'Perfil de usuario no encontrado.' });
        return;
      }

      const userData = (userSnap.data() ?? {}) as {
        mpPreapprovalId?: unknown;
        mpSubscriptionStatus?: unknown;
      };
      const storedPreapprovalId =
        typeof userData.mpPreapprovalId === 'string' ? userData.mpPreapprovalId.trim() : '';
      const requestedId =
        typeof (req.body as { preapprovalId?: unknown })?.preapprovalId === 'string'
          ? (req.body as { preapprovalId: string }).preapprovalId.trim()
          : '';

      if (requestedId && storedPreapprovalId && requestedId !== storedPreapprovalId) {
        res.status(403).json({
          ok: false,
          error: 'No tienes permiso para cancelar una suscripción que no pertenece a tu cuenta.',
        });
        return;
      }

      const targetPreapprovalId = storedPreapprovalId;
      if (!targetPreapprovalId) {
        res.status(400).json({
          ok: false,
          error:
            'No encontramos un identificador de débito automático asociado a tu cuenta. Si tienes un cobro activo en Mercado Pago, cancélalo desde tu cuenta de Mercado Pago → Suscripciones.',
        });
        return;
      }

      const mpRes = await fetch(
        `https://api.mercadopago.com/preapproval/${encodeURIComponent(targetPreapprovalId)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${mpToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: 'cancelled' }),
        }
      );

      if (!mpRes.ok) {
        const errPayload = (await mpRes.json().catch(() => ({}))) as {
          message?: string;
          status?: number;
        };
        const msg =
          typeof errPayload.message === 'string' && errPayload.message.trim()
            ? errPayload.message.trim().slice(0, 200)
            : `Mercado Pago respondió HTTP ${mpRes.status}.`;
        console.error('[MP Cancel Subscription] Error:', mpRes.status, msg);
        res.status(502).json({
          ok: false,
          error: `No pudimos cancelar la suscripción en Mercado Pago (${msg}). También puedes cancelarla directamente en Mercado Pago → Suscripciones.`,
        });
        return;
      }

      await userRef.set(
        {
          mpSubscriptionStatus: 'cancelled',
          autoRenewEnabled: false,
          updatedAt: ServerFieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({
        ok: true,
        status: 'cancelled',
        autoRenewEnabled: false,
        message:
          'Tu débito automático mensual en Mercado Pago fue cancelado. Conservarás el acceso hasta la fecha de término del período ya pagado.',
      });
    } catch (err) {
      if (isServerSessionError(err) || isAdminCredentialError(err)) {
        res.status(503).json({
          ok: false,
          error: 'La sesión segura del servidor no está disponible para actualizar tu suscripción en Firestore.',
        });
        return;
      }
      console.error('[MP Cancel Subscription] Excepción:', err);
      res.status(500).json({
        ok: false,
        error: 'No pudimos cancelar la suscripción en este momento. Intenta nuevamente.',
      });
    }
  });

  /**
   * ============================================================================
   * EQUILIBRIO LITE EXCEL: CREACIÓN DE ORDEN, PAGO MERCADO PAGO, ENTREGA Y ADMIN
   * ============================================================================
   */
  app.post('/api/excel/create-order', async (req, res) => {
    const rate = checkIpRateLimit(req, 'create', 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        error: `Demasiados intentos desde esta conexión. Intenta nuevamente en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    const validated = sanitizeAndValidateBuyerInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }

    const rawCouponCode =
      typeof (req.body as { couponCode?: unknown } | undefined)?.couponCode === 'string'
        ? (req.body as { couponCode: string }).couponCode
        : '';

    let validatedCoupon: { code: string; discountPercent: 15 | 50 } | undefined;
    if (rawCouponCode.trim()) {
      const check = await validateCouponForCheckout(rawCouponCode);
      if (!check.valid) {
        res.status(400).json({ ok: false, error: check.message });
        return;
      }
      validatedCoupon = {
        code: check.coupon.code,
        discountPercent: check.coupon.discountPercent,
      };
    }

    try {
      const { db } = await ensureServerPaymentFirestore();
      const excelCfg = await readExcelConfigFromFirestore(db);
      if (!excelCfg.active) {
        res.status(400).json({
          ok: false,
          error: 'Equilibrio Lite Excel no está disponible para compra en este momento.',
        });
        return;
      }

      const finalAmountClp = calculateDiscountedClp(
        excelCfg.priceAmount,
        validatedCoupon?.discountPercent
      ).finalClp;

      const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
      const hasStaticFallback = /^https?:\/\//i.test(excelCfg.fallbackPaymentUrl);
      if (!mpToken && validatedCoupon) {
        res.status(503).json({
          ok: false,
          error:
            'Para aplicar un cupón de descuento en Mercado Pago, falta configurar MERCADOPAGO_ACCESS_TOKEN en el servidor.',
        });
        return;
      }
      if (!mpToken && !hasStaticFallback) {
        res.status(503).json({
          ok: false,
          error:
            'El cobro en línea aún se está terminando de configurar en el servidor (falta MERCADOPAGO_ACCESS_TOKEN).',
        });
        return;
      }

      const orderId = `exl_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const licenseId = await generateUniqueLicenseId(db);
      const nowISO = new Date().toISOString();

      await db.collection('excelOrders').doc(orderId).set({
        id: orderId,
        name: validated.name,
        email: validated.email,
        status: 'pendiente',
        amountCLP: finalAmountClp,
        ...(validatedCoupon
          ? {
              couponCode: validatedCoupon.code,
              discountPercent: validatedCoupon.discountPercent,
            }
          : {}),
        licenseId,
        termsAcceptedAt: nowISO,
        createdAt: ServerFieldValue.serverTimestamp(),
        deliveryAttempts: 0,
      });

      if (mpToken) {
        const baseUrl = getPublicAppBaseUrl(req);
        const backSuccess = `${baseUrl}/?excel_order=${encodeURIComponent(orderId)}&mp_return=success#equilibrio-lite-excel`;
        const backPending = `${baseUrl}/?excel_order=${encodeURIComponent(orderId)}&mp_return=pending#equilibrio-lite-excel`;
        const backFailure = `${baseUrl}/?excel_order=${encodeURIComponent(orderId)}&mp_return=failure#equilibrio-lite-excel`;

        const prefRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mpToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: [
              {
                id: 'equilibrio-lite-excel',
                title: validatedCoupon
                  ? `${excelCfg.productName} (Cupón ${validatedCoupon.code} -${validatedCoupon.discountPercent}%)`
                  : excelCfg.productName,
                description: `Licencia personal e intransferible (${licenseId})`,
                quantity: 1,
                currency_id: 'CLP',
                unit_price: finalAmountClp,
              },
            ],
            payer: {
              name: validated.name,
              email: validated.email,
            },
            external_reference: orderId,
            back_urls: {
              success: backSuccess,
              pending: backPending,
              failure: backFailure,
            },
            auto_return: 'approved',
            notification_url: `${baseUrl}/api/webhooks/payment?source_news=webhooks`,
            statement_descriptor: 'GROWY EXCEL LITE',
          }),
        });

        if (prefRes.ok) {
          const prefData = (await prefRes.json()) as {
            id?: string;
            init_point?: string;
            sandbox_init_point?: string;
          };
          const checkoutUrl = prefData.init_point || prefData.sandbox_init_point;
          if (checkoutUrl) {
            res.status(200).json({
              ok: true,
              orderId,
              checkoutUrl,
              mode: 'preference',
              message: 'Redirigiendo a Mercado Pago para completar tu pago único.',
            });
            return;
          }
        }

        if (!hasStaticFallback || validatedCoupon) {
          await db.collection('excelOrders').doc(orderId).update({
            status: 'error_envio',
            lastError: 'Mercado Pago no devolvió una preferencia de pago válida.',
          });
          res.status(502).json({
            ok: false,
            error: 'No pudimos conectar con Mercado Pago en este momento. Intenta nuevamente en unos segundos.',
          });
          return;
        }
      }

      res.status(200).json({
        ok: true,
        orderId,
        checkoutUrl: excelCfg.fallbackPaymentUrl,
        mode: 'static_fallback',
        message:
          'Te llevamos al enlace de pago. Si usas enlace manual y no llega en minutos, escríbenos a jose.growy@gmail.com.',
      });
    } catch (err) {
      console.error('[Excel CreateOrder] Error:', err);
      if (isServerSessionError(err) || isAdminCredentialError(err)) {
        res.status(503).json({
          ok: false,
          error:
            'La sesión segura del servidor no está disponible para registrar órdenes en Firestore.',
        });
        return;
      }
      res.status(500).json({
        ok: false,
        error: 'No pudimos iniciar tu orden en este momento. Intenta nuevamente.',
      });
    }
  });

  app.post('/api/excel/verify-payment', async (req, res) => {
    const rate = checkIpRateLimit(req, 'verify', 30, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        message: `Demasiadas verificaciones seguidas. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    try {
      const { orderId, paymentId } = req.body as {
        orderId?: string;
        paymentId?: string;
      };
      const cleanOrderId = typeof orderId === 'string' ? orderId.trim() : '';
      if (!/^[a-zA-Z0-9_-]{6,128}$/.test(cleanOrderId)) {
        res.status(400).json({ ok: false, message: 'Identificador de orden inválido.' });
        return;
      }

      const { db } = await ensureServerPaymentFirestore();
      const orderSnap = await db.collection('excelOrders').doc(cleanOrderId).get();
      if (!orderSnap.exists) {
        res.status(404).json({ ok: false, message: 'No encontramos esa orden.' });
        return;
      }
      const order = { ...(orderSnap.data() as Omit<ExcelOrderDoc, 'id'>), id: orderSnap.id };

      if (order.status === 'entregada') {
        res.status(200).json({
          ok: true,
          status: 'entregada',
          delivered: true,
          licenseId: order.licenseId,
          message: `Tu Equilibrio Lite Excel ya fue enviado al correo ${order.email} (Licencia ${order.licenseId}).`,
        });
        return;
      }

      if (order.status === 'anulada') {
        res.status(200).json({
          ok: false,
          status: 'anulada',
          delivered: false,
          message: 'Esta orden fue anulada. Si crees que es un error, escribe a jose.growy@gmail.com.',
        });
        return;
      }

      const cleanPaymentId =
        typeof paymentId === 'string' && /^[0-9a-zA-Z_-]{3,80}$/.test(paymentId.trim())
          ? paymentId.trim()
          : undefined;

      const mpCheck = await verifyMercadoPagoPaymentForExcelOrder({
        orderId: cleanOrderId,
        paymentId: cleanPaymentId,
        expectedAmountCLP: order.amountCLP,
      });

      if (!mpCheck.approved) {
        res.status(200).json({
          ok: false,
          status: order.status,
          delivered: false,
          message:
            order.status === 'error_envio'
              ? 'Tu pago fue registrado, pero hubo un problema enviando el correo. Escríbenos a jose.growy@gmail.com para reenviar tu planilla.'
              : 'Mercado Pago aún no confirma este pago como aprobado. Si ya pagaste, espera unos segundos o escríbenos a jose.growy@gmail.com.',
        });
        return;
      }

      const result = await fulfillExcelOrderIdempotent({
        orderId: cleanOrderId,
        paymentReference: mpCheck.mpPaymentId ? `MP-${mpCheck.mpPaymentId}` : undefined,
        baseUrl: getPublicAppBaseUrl(req),
      });
      if (result.ok && !result.alreadyDelivered && order.couponCode) {
        await incrementCouponUsageBestEffort(db, order.couponCode);
      }

      res.status(200).json({
        ok: result.ok,
        status: result.status,
        delivered: result.ok,
        licenseId: result.licenseId,
        message: result.message,
      });
    } catch (err) {
      console.error('[Excel Verify] Error:', err);
      res.status(500).json({
        ok: false,
        delivered: false,
        message: 'No pudimos verificar el pago en línea en este momento.',
      });
    }
  });

  app.get('/api/excel/download', async (req, res) => {
    const rate = checkIpRateLimit(req, 'download', 20, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).send('Demasiadas solicitudes. Intenta en unos segundos.');
      return;
    }

    try {
      const orderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
      const expRaw = typeof req.query.exp === 'string' ? req.query.exp.trim() : '';
      const sigRaw = typeof req.query.sig === 'string' ? req.query.sig.trim() : '';
      if (!/^[a-zA-Z0-9_-]{6,128}$/.test(orderId) || !expRaw || !sigRaw) {
        res.status(400).send('Enlace de descarga inválido.');
        return;
      }

      const { db } = await ensureServerPaymentFirestore();
      const orderSnap = await db.collection('excelOrders').doc(orderId).get();
      if (!orderSnap.exists) {
        res.status(404).send('Orden no encontrada.');
        return;
      }
      const order = { ...(orderSnap.data() as Omit<ExcelOrderDoc, 'id'>), id: orderSnap.id };
      if (order.status !== 'pagada' && order.status !== 'entregada') {
        res.status(403).send('Esta descarga no está habilitada.');
        return;
      }

      const validSig = verifySignedDownloadParams({
        orderId: order.id,
        licenseId: order.licenseId,
        expRaw,
        sigRaw,
      });
      if (!validSig) {
        res.status(403).send('El enlace de descarga expiró o no es válido.');
        return;
      }

      const xlsxBuffer = await generatePersonalizedExcelBuffer({
        licenseeName: order.name,
        licenseId: order.licenseId,
      });
      const filename = `Equilibrio-Lite-${order.licenseId}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(xlsxBuffer);
    } catch (err) {
      console.error('[Excel Download] Error:', err);
      res.status(500).send('No pudimos preparar tu archivo en este momento.');
    }
  });

  app.get('/api/admin/excel-orders', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    try {
      const { db } = await ensureServerPaymentFirestore();
      const snap = await db
        .collection('excelOrders')
        .orderBy('createdAt', 'desc')
        .limit(500)
        .get();
      const orders = snap.docs.map((d) => ({
        ...(d.data() as Omit<ExcelOrderDoc, 'id'>),
        id: d.id,
      }));
      res.status(200).json({ ok: true, orders });
    } catch (err) {
      if (isServerSessionError(err) || isAdminCredentialError(err)) {
        res.status(503).json({
          ok: false,
          useClientFallback: true,
          error: 'Sesión técnica del servidor no disponible.',
        });
        return;
      }
      res.status(500).json({ ok: false, error: 'Error consultando órdenes Excel.' });
    }
  });

  app.post('/api/admin/excel-orders/:orderId/resend', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'ID de orden inválido.' });
      return;
    }

    try {
      const { db } = await ensureServerPaymentFirestore();
      const orderSnap = await db.collection('excelOrders').doc(orderId).get();
      if (!orderSnap.exists) {
        res.status(404).json({ ok: false, error: 'Orden no encontrada.' });
        return;
      }
      const order = { ...(orderSnap.data() as Omit<ExcelOrderDoc, 'id'>), id: orderSnap.id };
      if (order.status === 'anulada') {
        res.status(400).json({ ok: false, error: 'No se puede reenviar una orden anulada.' });
        return;
      }
      const confirmManualPayment = Boolean(
        (req.body as { confirmManualPayment?: unknown })?.confirmManualPayment
      );
      if (order.status === 'pendiente' && !confirmManualPayment) {
        res.status(400).json({
          ok: false,
          error:
            'La orden aún está pendiente de pago confirmado en Mercado Pago. Confirma el pago manualmente o espera el webhook antes de enviar.',
        });
        return;
      }

      const result = await fulfillExcelOrderIdempotent({
        orderId,
        ...(confirmManualPayment && !order.paymentReference
          ? { paymentReference: `MP-MANUAL-${authResult.email.slice(0, 40)}` }
          : {}),
        baseUrl: getPublicAppBaseUrl(req),
        forceResend: true,
      });

      await syncOrderDeliveryStatusByExcelOrderId({
        db,
        excelOrderId: orderId,
        ok: result.ok || Boolean(result.alreadyDelivered),
        licenseId: result.licenseId,
        errorMessage: result.ok ? undefined : result.message,
      }).catch(() => undefined);

      res.status(result.ok ? 200 : 500).json({
        ok: result.ok,
        status: result.status,
        message: result.ok
          ? `Archivo enviado a ${order.email} (${order.licenseId}).`
          : result.message,
      });
    } catch (err) {
      console.error('[Admin Resend Excel] Error:', err);
      res.status(500).json({ ok: false, error: 'No se pudo reenviar la planilla.' });
    }
  });

  /**
   * Punto 1: Reintentar envío de excel_lite para un pedido en `orders/{orderId}` que quedó en `entrega_pendiente`.
   */
  app.post('/api/admin/orders/:orderId/retry-excel', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    try {
      const outcome = await retryExcelDeliveryForOrder({
        orderId: String(req.params.orderId || '').trim(),
        baseUrl: getPublicAppBaseUrl(req),
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({
          ok: false,
          deliveryStatus: outcome.deliveryStatus,
          error: outcome.error,
        });
        return;
      }
      res.status(200).json({
        ok: true,
        deliveryStatus: outcome.deliveryStatus,
        alreadyDelivered: outcome.alreadyDelivered,
        message: outcome.message,
      });
    } catch (err) {
      console.error('[Admin Retry Order Excel] Error:', err);
      res.status(500).json({ ok: false, error: 'No se pudo reintentar el envío del Excel.' });
    }
  });

  app.post('/api/admin/excel-orders/:orderId/cancel', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        ok: false,
        useClientFallback: authResult.status === 503,
        error: authResult.error,
      });
      return;
    }

    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'ID de orden inválido.' });
      return;
    }

    try {
      const { db } = await ensureServerPaymentFirestore();
      const orderRef = db.collection('excelOrders').doc(orderId);
      const snap = await orderRef.get();
      if (!snap.exists) {
        res.status(404).json({ ok: false, error: 'Orden no encontrada.' });
        return;
      }
      const rawReason =
        typeof (req.body as { reason?: unknown })?.reason === 'string'
          ? String((req.body as { reason?: string }).reason)
          : 'Anulada por administrador';
      const cleanReason = rawReason.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 240);

      await orderRef.update({
        status: 'anulada',
        lastError: cleanReason || 'Anulada por administrador',
      });

      res.status(200).json({ ok: true, message: 'Orden anulada correctamente.' });
    } catch (err) {
      if (isServerSessionError(err) || isAdminCredentialError(err)) {
        res.status(503).json({
          ok: false,
          useClientFallback: true,
          error: 'Sesión técnica del servidor no disponible.',
        });
        return;
      }
      res.status(500).json({ ok: false, error: 'No se pudo anular la orden.' });
    }
  });

  app.post('/api/admin/excel-test-send', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rate = checkIpRateLimit(req, 'verify', 15, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        error: `Demasiados envíos de prueba seguidos. Intenta en ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    const parsed = sanitizeTestExcelRecipient(req.body);
    if (parsed.ok === false) {
      res.status(400).json({ ok: false, error: parsed.error });
      return;
    }

    try {
      const result = await sendTestExcelEmail({
        name: parsed.name,
        email: parsed.email,
        baseUrl: getPublicAppBaseUrl(req),
      });
      res.status(result.ok ? 200 : result.missingResend ? 400 : 502).json({
        ok: result.ok,
        licenseId: result.licenseId,
        missingResend: Boolean(result.missingResend),
        message: result.message,
      });
    } catch (err) {
      console.error('[Admin Test Excel Send] Error:', err);
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'No pudimos preparar ni enviar la planilla de prueba.',
      });
    }
  });

  app.post('/api/admin/excel-test-download', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    const rawName =
      typeof (req.body as { name?: unknown })?.name === 'string'
        ? String((req.body as { name?: string }).name)
        : '';
    const cleanName =
      rawName.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) ||
      'Prueba Admin GROWy';

    try {
      const licenseId = 'GROWY-PRUEBA01';
      const xlsxBuffer = await generatePersonalizedExcelBuffer({
        licenseeName: cleanName,
        licenseId,
      });
      const filename = `Equilibrio-Lite-${licenseId}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(xlsxBuffer);
    } catch (err) {
      console.error('[Admin Test Excel Download] Error:', err);
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'No pudimos generar el archivo Excel de prueba.',
      });
    }
  });

  /**
   * ============================================================================
   * ESTADÍSTICAS EN VIVO Y VISITAS HISTÓRICAS (SOLO ADMINISTRADOR)
   * ============================================================================
   */
  app.post('/api/analytics/track', async (req, res) => {
    try {
      const { sessionId, path: pagePath, isPageView } = (req.body ?? {}) as {
        sessionId?: unknown;
        path?: unknown;
        isPageView?: unknown;
      };
      if (typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{4,80}$/.test(sessionId.trim())) {
        res.status(400).json({ ok: false });
        return;
      }
      const result = await recordSiteAnalyticsPing({
        sessionId: sessionId.trim(),
        path: typeof pagePath === 'string' ? pagePath : '/',
        isPageView: isPageView === true,
      });
      res.status(200).json({ ok: true, activeNow: result.activeNow, day: result.day });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  app.get('/api/admin/stats', async (req, res) => {
    const authResult = await verifyAdminRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, error: authResult.error });
      return;
    }

    try {
      const stats = await getAdminTrafficStats();
      res.status(200).json(stats);
    } catch (err) {
      console.error('[Admin Stats] Error:', err);
      res.status(500).json({ ok: false, error: 'No se pudieron obtener las estadísticas.' });
    }
  });

  app.get(['/api/health', '/health'], (_req, res) => {
    res.json({ status: 'ok', service: 'growy' });
  });

  app.get('/robots.txt', (_req, res) => {
    const robotsPath = path.resolve(process.cwd(), 'public', 'robots.txt');
    if (fs.existsSync(robotsPath)) {
      res.type('text/plain').sendFile(robotsPath);
      return;
    }
    res
      .type('text/plain')
      .send('User-agent: *\nAllow: /\n\nSitemap: https://www.growychile.cl/sitemap.xml\n');
  });

  app.get('/sitemap.xml', (_req, res) => {
    const sitemapPath = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    if (fs.existsSync(sitemapPath)) {
      res.type('application/xml').sendFile(sitemapPath);
      return;
    }
    res.type('application/xml').send(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://www.growychile.cl/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n'
    );
  });

  /**
   * Reenvía notificaciones de dudas, sugerencias o reportes de problema (con adjuntos) al administrador (jose.growy@gmail.com)
   */
  app.post('/api/support/notify', async (req, res) => {
    try {
      const { ticketId, ticketType, name, email, subject, message, attachments } = req.body as {
        ticketId?: string;
        ticketType?: string;
        name?: string;
        email?: string;
        subject?: string;
        message?: string;
        attachments?: Array<{ name?: string; mimeType?: string; dataUrl?: string }>;
      };

      if (!email || !subject || !message) {
        res.status(400).json({ error: 'Faltan campos requeridos.' });
        return;
      }

      const adminEmail = process.env.ADMIN_SUPPORT_EMAIL || 'jose.growy@gmail.com';
      const kindLabel =
        ticketType === 'sugerencia'
          ? 'Sugerencia'
          : ticketType === 'problema'
            ? 'Problema / Pago'
            : 'Duda';
      const safeAttachments = Array.isArray(attachments) ? attachments.slice(0, 2) : [];
      let emailed = false;

      if (process.env.RESEND_API_KEY) {
        const resendAttachments = safeAttachments
          .map((att) => {
            const base64Part = (att.dataUrl ?? '').split(',')[1];
            if (!base64Part) return null;
            return {
              filename: att.name || 'comprobante',
              content: base64Part,
            };
          })
          .filter(Boolean);

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'GROWy Soporte <onboarding@resend.dev>',
            to: [adminEmail],
            reply_to: email,
            subject: `[GROWy · ${kindLabel}] ${subject}`,
            text: [
              `Nuevo mensaje de soporte (${kindLabel})`,
              `Ticket: ${ticketId ?? 'sin-id'}`,
              `De: ${name || 'Usuario'} <${email}>`,
              `Asunto: ${subject}`,
              safeAttachments.length > 0
                ? `Documentos adjuntos: ${safeAttachments.map((a) => a.name).join(', ')}`
                : 'Sin adjuntos',
              '',
              message,
            ].join('\n'),
            ...(resendAttachments.length > 0 ? { attachments: resendAttachments } : {}),
          }),
        });
        emailed = resendRes.ok;
      }

      if (process.env.SUPPORT_WEBHOOK_URL) {
        await fetch(process.env.SUPPORT_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: adminEmail,
            ticketId,
            ticketType: kindLabel,
            name,
            email,
            subject,
            message,
            attachments: safeAttachments,
          }),
        });
      }

      console.info(
        `[Soporte GROWy -> ${adminEmail}] (${kindLabel}) ${subject} — de ${email} (adjuntos: ${safeAttachments.length})`
      );
      res.status(200).json({ ok: true, adminEmail, emailed });
    } catch (err) {
      console.error('[Soporte GROWy] Error notificando al admin:', err);
      res.status(200).json({ ok: false, emailed: false });
    }
  });

  /**
   * Envía comprobante oficial de pago (mensual o anual) al correo del cliente
   */
  app.post('/api/payments/send-receipt', async (req, res) => {
    try {
      const {
        email,
        displayName,
        planType,
        amountClp,
        transactionId,
        paidAt,
        periodCoveredEnd,
        paymentMethod,
        receiptNumber,
      } = req.body as {
        email?: string;
        displayName?: string;
        planType?: 'monthly' | 'annual';
        amountClp?: number;
        transactionId?: string;
        paidAt?: string;
        periodCoveredEnd?: string;
        paymentMethod?: string;
        receiptNumber?: string;
      };

      if (!email || !transactionId) {
        res.status(400).json({ ok: false, emailed: false, error: 'Faltan email o transactionId.' });
        return;
      }

      const cleanPlanLabel =
        planType === 'annual'
          ? 'Plan Anual GROWy (12 meses · Precio por lanzamiento)'
          : 'Plan Mensual GROWy (Precio por lanzamiento)';
      const safeAmount = Math.max(0, Math.round(Number(amountClp) || (planType === 'annual' ? 49990 : 5990)));
      const formattedAmount = `$${safeAmount.toLocaleString('es-CL')} CLP`;
      const methodLabel =
        paymentMethod === 'codigo_acceso'
          ? 'Código de acceso'
          : paymentMethod === 'mercadopago'
            ? 'Mercado Pago'
            : 'Registro confirmado / Mercado Pago';
      const folio =
        receiptNumber ||
        `GRW-${new Date().getFullYear()}-${transactionId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-8).padStart(4, '0')}`;
      const paidDateDisplay = (paidAt || new Date().toISOString()).slice(0, 10);
      const validUntilDisplay = periodCoveredEnd || 'Vigente';

      const textBody = [
        `Comprobante de pago GROWy — Folio ${folio}`,
        '',
        `Hola ${displayName || email},`,
        'Confirmamos la recepción de tu pago en GROWy:',
        `- Plan: ${cleanPlanLabel}`,
        `- Monto pagado: ${formattedAmount}`,
        `- ID de transacción: ${transactionId}`,
        `- Medio de pago: ${methodLabel}`,
        `- Fecha de registro: ${paidDateDisplay}`,
        `- Vigencia cubierta hasta: ${validUntilDisplay}`,
        '',
        'Mantienes el valor promocional por lanzamiento mientras tu suscripción permanezca activa.',
        'También puedes consultar y descargar este comprobante en cualquier momento desde Configuración -> Historial de pagos.',
        '',
        'Equipo GROWy',
      ].join('\n');

      const htmlBody = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #FDF4F5; color: #1A1A1E; border-radius: 16px;">
          <div style="background: #FFFFFF; border: 1px solid #EFE2E5; border-radius: 16px; padding: 24px;">
            <p style="margin: 0 0 4px; font-size: 12px; font-weight: 700; color: #C9535B; text-transform: uppercase;">Comprobante oficial de pago</p>
            <h1 style="margin: 0 0 12px; font-size: 20px;">GROWy · Folio ${folio}</h1>
            <p style="margin: 0 0 16px; font-size: 14px; color: #6E6D7A;">
              Hola <strong>${displayName || email}</strong>, registramos correctamente tu suscripción.
            </p>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px;">
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Plan</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; font-weight: 600; text-align: right;">${cleanPlanLabel}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Monto pagado</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; font-weight: 700; text-align: right;">${formattedAmount}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">ID de transacción</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; font-family: monospace; text-align: right;">${transactionId}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Medio de pago</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; text-align: right;">${methodLabel}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Fecha de pago</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; text-align: right;">${paidDateDisplay}</td></tr>
              <tr><td style="padding: 8px 0; color: #6E6D7A;">Vigencia hasta</td><td style="padding: 8px 0; font-weight: 600; text-align: right;">${validUntilDisplay}</td></tr>
            </table>
            <p style="margin: 0; font-size: 12px; color: #1E7A6B; background: #E9F5F2; padding: 10px 12px; border-radius: 10px;">
              Conservaste el valor promocional por lanzamiento de GROWy. Puedes revisar tu historial completo dentro de Configuración.
            </p>
          </div>
        </div>
      `;

      let emailed = false;
      if (process.env.RESEND_API_KEY) {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'GROWy Pagos <onboarding@resend.dev>',
            to: [email],
            subject: `[GROWy] Comprobante de pago ${folio} (${formattedAmount})`,
            text: textBody,
            html: htmlBody,
          }),
        });
        emailed = resendRes.ok;
      }

      if (process.env.SUPPORT_WEBHOOK_URL) {
        await fetch(process.env.SUPPORT_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'payment_receipt',
            to: email,
            folio,
            planType,
            amountClp: safeAmount,
            transactionId,
            paidAt: paidDateDisplay,
            periodCoveredEnd: validUntilDisplay,
          }),
        }).catch(() => {});
      }

      console.info(
        `[Comprobante GROWy -> ${email}] Folio ${folio} · ${formattedAmount} · Tx ${transactionId} · emailed=${emailed}`
      );

      res.status(200).json({
        ok: true,
        emailed,
        receiptNumber: folio,
        receiptStatus: emailed ? 'enviado_correo' : 'disponible_descarga',
        sentAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[Comprobante GROWy] Error:', err);
      res.status(200).json({
        ok: false,
        emailed: false,
        receiptStatus: 'pendiente_envio',
      });
    }
  });

  /**
   * Envía la mini-guía práctica de punto de equilibrio al correo opcional ingresado en la landing
   */
  app.post('/api/public/breakeven-guide', async (req, res) => {
    try {
      const { email, fixedCosts, variableCost, unitPrice, breakEvenUnits } = req.body as {
        email?: string;
        fixedCosts?: number;
        variableCost?: number;
        unitPrice?: number;
        breakEvenUnits?: number;
      };

      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 160) : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ ok: false, emailed: false, error: 'Correo inválido.' });
        return;
      }

      const fmtClp = (v: unknown) => {
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0) return 'Por definir';
        return `$${Math.round(n).toLocaleString('es-CL')}`;
      };

      const safeUnits =
        typeof breakEvenUnits === 'number' && Number.isFinite(breakEvenUnits) && breakEvenUnits >= 0
          ? `${Math.round(breakEvenUnits)} unidades`
          : 'Por calcular';

      const textGuide = [
        'Guía práctica GROWy: Tu punto de equilibrio en 3 pasos',
        '',
        'Resumen de lo que simulaste en www.growychile.cl:',
        `- Costos fijos del mes: ${fmtClp(fixedCosts)}`,
        `- Costo variable por unidad: ${fmtClp(variableCost)}`,
        `- Precio de venta por unidad: ${fmtClp(unitPrice)}`,
        `- Punto de equilibrio estimado: ${safeUnits}`,
        '',
        '3 ideas simples para usarlo hoy en tu pyme:',
        '1. Separa tus costos fijos (lo que pagas vendas o no) de tus costos variables (insumos, empaque, despacho, comisiones).',
        '2. Revisa cuánto te deja libre cada venta (Precio - Costo variable). Ese monto es tu margen de contribución.',
        '3. Si quieres dar el siguiente paso con varios productos, meta de ganancia y proyección mes a mes, entra a Equilibrio en https://www.growychile.cl.',
        '',
        'Un abrazo,',
        'Equipo GROWy',
      ].join('\n');

      const htmlGuide = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #FFF7F3; color: #1A1A1E; border-radius: 20px;">
          <div style="background: #FFFFFF; border: 1px solid #EFE2E5; border-radius: 18px; padding: 24px;">
            <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; color: #B4474A;">GROWy · Guía práctica</p>
            <h1 style="margin: 0 0 12px; font-size: 20px;">Tu punto de equilibrio en palabras simples</h1>
            <p style="margin: 0 0 16px; font-size: 14px; color: #6E6D7A; line-height: 1.6;">
              Aquí tienes el resumen de la simulación que hiciste en GROWy y tres pasos concretos para usarla en tu negocio:
            </p>
            <div style="background: #FFF7F3; border-radius: 14px; padding: 14px 16px; margin-bottom: 16px; font-size: 13px;">
              <p style="margin: 4px 0;"><strong>Costos fijos del mes:</strong> ${fmtClp(fixedCosts)}</p>
              <p style="margin: 4px 0;"><strong>Costo variable unitario:</strong> ${fmtClp(variableCost)}</p>
              <p style="margin: 4px 0;"><strong>Precio de venta:</strong> ${fmtClp(unitPrice)}</p>
              <p style="margin: 6px 0 0; color: #B4474A;"><strong>Punto de equilibrio:</strong> ${safeUnits}</p>
            </div>
            <ol style="margin: 0 0 16px; padding-left: 18px; font-size: 13px; color: #1A1A1E; line-height: 1.6;">
              <li>Separa siempre lo fijo (arriendo, cuentas, sueldos base) de lo que gastas por cada unidad vendida.</li>
              <li>Cuida tu margen por venta: Precio menos costo variable. Eso es lo que primero cubre el mes y luego se vuelve ganancia.</li>
              <li>Proyecta con calma tus metas reales en Equilibrio cuando quieras llevar varios productos y tu flujo mensual.</li>
            </ol>
            <p style="margin: 0; font-size: 12px; color: #6E6D7A;">
              Recibiste este correo porque lo solicitaste voluntariamente en nuestra calculadora pública. No compartimos tus datos con terceros.
            </p>
          </div>
        </div>
      `;

      let emailed = false;
      if (process.env.RESEND_API_KEY) {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'GROWy <onboarding@resend.dev>',
            to: [cleanEmail],
            subject: 'Tu guía práctica de punto de equilibrio · GROWy',
            text: textGuide,
            html: htmlGuide,
          }),
        });
        emailed = resendRes.ok;
      }

      res.status(200).json({ ok: true, emailed });
    } catch (err) {
      console.error('[Guía Pública GROWy] Error:', err);
      res.status(200).json({ ok: false, emailed: false });
    }
  });

  /**
   * 3.4 Resumen mensual por correo ("Así te fue en este mes") vía Resend
   */
  app.post('/api/reports/send-monthly-summary', async (req, res) => {
    try {
      // Punto 2: si hay token de sesión, validar vigencia del plan con hora del servidor
      if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        const authCheck = await verifyAuthenticatedUserRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, emailed: false, message: authCheck.error });
          return;
        }
        try {
          const { db } = await ensureServerPaymentFirestore();
          const userSnap = await db.collection('users').doc(authCheck.uid).get();
          if (userSnap.exists) {
            const access = evaluateServerAccessStatus(
              { ...(userSnap.data() as UserAccessCandidate), email: authCheck.email },
              new Date()
            );
            if (!access.allowed) {
              res.status(403).json({
                ok: false,
                emailed: false,
                message: 'Tu plan Equilibrio venció. Renuévalo para enviar el resumen mensual.',
              });
              return;
            }
          }
        } catch (err) {
          if (!isServerSessionError(err) && !isAdminCredentialError(err)) {
            console.warn('[Monthly Summary] No se pudo verificar vigencia en servidor:', err);
          }
        }
      }

      const {
        email,
        displayName,
        emailOptOut,
        businessName,
        monthLabel,
        incomeFormatted,
        expensesFormatted,
        profitFormatted,
        projectedIncomeFormatted,
        breakEvenUnitsLabel,
        statusLabel,
        highlights,
      } = req.body as {
        email?: string;
        displayName?: string;
        emailOptOut?: boolean;
        businessName?: string;
        monthLabel?: string;
        incomeFormatted?: string;
        expensesFormatted?: string;
        profitFormatted?: string;
        projectedIncomeFormatted?: string;
        breakEvenUnitsLabel?: string;
        statusLabel?: string;
        highlights?: string[];
      };

      if (emailOptOut) {
        res.status(200).json({
          ok: true,
          emailed: false,
          skipped: true,
          message: 'Tienes desactivado el resumen mensual por correo en Configuración.',
        });
        return;
      }

      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 160) : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ ok: false, emailed: false, message: 'Correo inválido.' });
        return;
      }

      const safeName = escapeHtml(displayName || 'Emprendedor/a');
      const safeBiz = escapeHtml(businessName || 'Tu negocio');
      const safeMonth = escapeHtml(monthLabel || 'este mes');
      const safeIncome = escapeHtml(incomeFormatted || '$0');
      const safeExpenses = escapeHtml(expensesFormatted || '$0');
      const safeProfit = escapeHtml(profitFormatted || '$0');
      const safeProjected = escapeHtml(projectedIncomeFormatted || '$0');
      const safeBreakEven = escapeHtml(breakEvenUnitsLabel || 'Por definir');
      const safeStatus = escapeHtml(statusLabel || 'Resumen mensual');
      const safeHighlights = Array.isArray(highlights) ? highlights.slice(0, 5) : [];

      const textSummary = [
        `Así te fue en ${monthLabel || 'este mes'} · ${businessName || 'Tu negocio'} (GROWy Equilibrio)`,
        '',
        `Hola ${displayName || 'Emprendedor/a'},`,
        `Estado del mes: ${statusLabel || 'Resumen listo'}`,
        `- Ingresos reales: ${incomeFormatted || '$0'} (meta proyectada: ${projectedIncomeFormatted || '$0'})`,
        `- Egresos reales: ${expensesFormatted || '$0'}`,
        `- Resultado del mes: ${profitFormatted || '$0'}`,
        `- Punto de equilibrio actual: ${breakEvenUnitsLabel || 'Por definir'}`,
        '',
        ...(safeHighlights.length > 0
          ? ['Claves del mes:', ...safeHighlights.map((h) => `• ${h}`), '']
          : []),
        'Puedes activar o desactivar este correo cuando quieras desde Configuración -> Resumen mensual por correo.',
        'Equipo GROWy',
      ].join('\n');

      const htmlHighlights = safeHighlights
        .map((h) => `<li style="margin-bottom: 6px;">${escapeHtml(h)}</li>`)
        .join('');

      const htmlSummary = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #FFF7F3; color: #1A1A1E; border-radius: 20px;">
          <div style="background: #FFFFFF; border: 1px solid #EFE2E5; border-radius: 18px; padding: 24px;">
            <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; color: #B4474A;">GROWy · Equilibrio</p>
            <h1 style="margin: 0 0 8px; font-size: 20px;">Así te fue en ${safeMonth}</h1>
            <p style="margin: 0 0 16px; font-size: 14px; color: #6E6D7A; line-height: 1.55;">
              Hola <strong>${safeName}</strong>, aquí tienes la fotografía clara de <strong>${safeBiz}</strong>: <em>${safeStatus}</em>.
            </p>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px;">
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Ingresos reales</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; font-weight: 700; text-align: right;">${safeIncome}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Meta proyectada</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; text-align: right;">${safeProjected}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Egresos reales</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; font-weight: 700; text-align: right;">${safeExpenses}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; color: #6E6D7A;">Resultado del mes</td><td style="padding: 8px 0; border-bottom: 1px solid #EFE2E5; font-weight: 700; color: #1E7A6B; text-align: right;">${safeProfit}</td></tr>
              <tr><td style="padding: 8px 0; color: #6E6D7A;">Punto de equilibrio</td><td style="padding: 8px 0; font-weight: 600; text-align: right;">${safeBreakEven}</td></tr>
            </table>
            ${
              htmlHighlights
                ? `<div style="background: #F6F4FA; border-radius: 14px; padding: 14px 16px; margin-bottom: 16px; font-size: 13px;"><p style="margin: 0 0 8px; font-weight: 700;">Lo más importante del mes:</p><ul style="margin: 0; padding-left: 18px;">${htmlHighlights}</ul></div>`
                : ''
            }
            <p style="margin: 0; font-size: 12px; color: #6E6D7A;">
              Si prefieres no recibir este resumen por correo, puedes desactivarlo en un clic dentro de Configuración en GROWy.
            </p>
          </div>
        </div>
      `;

      let emailed = false;
      if (process.env.RESEND_API_KEY) {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'GROWy Equilibrio <onboarding@resend.dev>',
            to: [cleanEmail],
            subject: `Así te fue en ${monthLabel || 'este mes'} · ${businessName || 'Tu negocio'}`,
            text: textSummary,
            html: htmlSummary,
          }),
        });
        emailed = resendRes.ok;
      }

      res.status(200).json({
        ok: true,
        emailed,
        message: emailed
          ? `Enviamos tu resumen «Así te fue en ${monthLabel || 'este mes'}» a ${cleanEmail}.`
          : 'Preparamos tu resumen del mes. Para enviarlo automáticamente al correo, configura RESEND_API_KEY en el servidor.',
      });
    } catch (err) {
      console.error('[Resumen Mensual GROWy] Error:', err);
      res.status(200).json({
        ok: false,
        emailed: false,
        message: 'No se pudo enviar el resumen mensual en este momento.',
      });
    }
  });

  /**
   * Web Push: gestión VAPID, suscripciones por usuario y recordatorios automáticos de vencimiento
   */
  const vapidConfig = loadOrCreateVapidKeys();
  webPush.setVapidDetails(vapidConfig.subject, vapidConfig.publicKey, vapidConfig.privateKey);

  const sendPushToRecord = async (
    record: StoredPushRecord,
    payload: { title: string; body: string; tag: string; url: string; requireInteraction?: boolean }
  ): Promise<'sent' | 'expired' | 'failed'> => {
    try {
      await webPush.sendNotification(record.subscription, JSON.stringify(payload), {
        TTL: 60 * 60 * 24,
      });
      return 'sent';
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        return 'expired';
      }
      console.warn('[WebPush] Falló envío a', record.email, statusCode || err);
      return 'failed';
    }
  };

  const dispatchDueReminders = async (onlyUid?: string): Promise<{ checked: number; sent: number }> => {
    const todayISO = toISODateLocal(new Date());
    const records = readPushStore();
    let changed = false;
    let sent = 0;
    const surviving: StoredPushRecord[] = [];

    for (const rec of records) {
      if (!rec.enabled) {
        surviving.push(rec);
        continue;
      }
      if (onlyUid && rec.uid !== onlyUid) {
        surviving.push(rec);
        continue;
      }

      const profileSnapshot: UserProfile = {
        uid: rec.uid,
        email: rec.email,
        displayName: rec.displayName,
        role: rec.role,
        accessStatus: rec.accessStatus,
        paymentStatus: rec.paymentStatus,
        planType: rec.planType,
        billingDay: rec.billingDay,
        nextPaymentDueAt: rec.nextPaymentDueAt,
      };

      const notification = buildPaymentReminderNotification(profileSnapshot, new Date());
      if (!notification || rec.lastNotifiedDate === todayISO) {
        surviving.push(rec);
        continue;
      }

      const result = await sendPushToRecord(rec, {
        title: notification.title,
        body: notification.body,
        tag: notification.tag,
        url: notification.url,
        requireInteraction: notification.requireInteraction,
      });

      if (result === 'expired') {
        changed = true;
        continue;
      }
      if (result === 'sent') {
        rec.lastNotifiedDate = todayISO;
        rec.updatedAt = new Date().toISOString();
        changed = true;
        sent += 1;
      }
      surviving.push(rec);
    }

    if (changed) {
      writePushStore(surviving);
    }
    return { checked: records.length, sent };
  };

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: vapidConfig.publicKey });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    try {
      const { subscription, user } = req.body as {
        subscription?: StoredPushRecord['subscription'];
        user?: Partial<UserProfile>;
      };

      if (
        !subscription?.endpoint ||
        !subscription.keys?.p256dh ||
        !subscription.keys?.auth ||
        !user?.uid ||
        !user?.email
      ) {
        res.status(400).json({ ok: false, error: 'Datos de suscripción Web Push incompletos.' });
        return;
      }

      // Punto 2: si llega token de sesión, validar vigencia del acceso con la hora del servidor
      let serverAccessOverride:
        | {
            accessStatus: 'active' | 'pending' | 'revoked';
            nextPaymentDueAt?: string;
            planType?: 'monthly' | 'annual';
          }
        | undefined;
      if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        const authCheck = await verifyAuthenticatedUserRequest(req);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }
        try {
          const { db } = await ensureServerPaymentFirestore();
          const userSnap = await db.collection('users').doc(authCheck.uid).get();
          if (userSnap.exists) {
            const rawUser = userSnap.data() as UserAccessCandidate;
            const evalResult = evaluateServerAccessStatus(
              { ...rawUser, email: authCheck.email },
              new Date()
            );
            if (evalResult.isExpired) {
              res.status(403).json({
                ok: false,
                error: 'Tu plan Equilibrio venció. Renuévalo para activar recordatorios push.',
              });
              return;
            }
            serverAccessOverride = {
              accessStatus:
                rawUser.accessStatus === 'active' || rawUser.accessStatus === 'revoked'
                  ? rawUser.accessStatus
                  : 'pending',
              nextPaymentDueAt: evalResult.nextPaymentDueAt ?? undefined,
              planType: rawUser.planType === 'annual' ? 'annual' : 'monthly',
            };
          }
        } catch (err) {
          if (!isServerSessionError(err) && !isAdminCredentialError(err)) {
            console.warn('[WebPush] Error verificando acceso en servidor:', err);
          }
        }
      }

      const id = makePushRecordId(subscription.endpoint);
      const existing = readPushStore();
      const prev = existing.find((r) => r.id === id);

      const record: StoredPushRecord = {
        id,
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email,
        role: user.role === 'admin' ? 'admin' : 'user',
        accessStatus:
          serverAccessOverride?.accessStatus ??
          (user.accessStatus === 'active' || user.accessStatus === 'revoked'
            ? user.accessStatus
            : 'pending'),
        paymentStatus: user.paymentStatus || 'unpaid',
        planType: serverAccessOverride?.planType ?? (user.planType === 'annual' ? 'annual' : 'monthly'),
        billingDay:
          user.billingDay === 5 || user.billingDay === 15 || user.billingDay === 30
            ? user.billingDay
            : undefined,
        nextPaymentDueAt: serverAccessOverride
          ? serverAccessOverride.nextPaymentDueAt
          : user.nextPaymentDueAt,
        subscription,
        enabled: true,
        lastNotifiedDate: prev?.lastNotifiedDate,
        updatedAt: new Date().toISOString(),
      };

      const updated = [...existing.filter((r) => r.id !== id), record];
      writePushStore(updated);

      const dispatch = await dispatchDueReminders(record.uid);
      res.status(200).json({ ok: true, id, dispatch });
    } catch (err) {
      console.error('[WebPush] Error al guardar suscripción:', err);
      res.status(500).json({ ok: false, error: 'No se pudo registrar la suscripción push.' });
    }
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    try {
      const { endpoint, uid } = req.body as { endpoint?: string; uid?: string };
      if (!endpoint) {
        res.status(400).json({ ok: false, error: 'Falta endpoint.' });
        return;
      }
      const records = readPushStore();
      const next = records.filter(
        (r) => r.subscription.endpoint !== endpoint && (!uid || r.uid !== uid || r.subscription.endpoint !== endpoint)
      );
      writePushStore(next);
      res.status(200).json({ ok: true });
    } catch (err) {
      console.error('[WebPush] Error al desuscribir:', err);
      res.status(500).json({ ok: false });
    }
  });

  app.post('/api/push/test', async (req, res) => {
    try {
      const { subscription, user } = req.body as {
        subscription?: StoredPushRecord['subscription'];
        user?: Partial<UserProfile>;
      };
      if (!subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
        res.status(400).json({ ok: false, error: 'Falta suscripción push del navegador.' });
        return;
      }

      const profileSnapshot: UserProfile | null = user?.uid
        ? {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'Usuario',
            role: user.role === 'admin' ? 'admin' : 'user',
            accessStatus: user.accessStatus === 'active' ? 'active' : 'pending',
            paymentStatus: user.paymentStatus || 'paid',
            planType: user.planType === 'annual' ? 'annual' : 'monthly',
            billingDay:
              user.billingDay === 5 || user.billingDay === 15 || user.billingDay === 30
                ? user.billingDay
                : undefined,
            nextPaymentDueAt: user.nextPaymentDueAt,
          }
        : null;

      const reminderPayload = buildPaymentReminderNotification(profileSnapshot, new Date());
      const payload = reminderPayload
        ? {
            title: reminderPayload.title,
            body: reminderPayload.body,
            tag: `growy-test-${Date.now()}`,
            url: reminderPayload.url,
            requireInteraction: reminderPayload.requireInteraction,
          }
        : {
            title: 'GROWy · Recordatorios de pago activos',
            body: 'Te avisaremos antes de tu fecha de vencimiento mensual o anual para que tu cuenta nunca quede bloqueada sin aviso.',
            tag: `growy-test-${Date.now()}`,
            url: '/?reminder=payment',
            requireInteraction: false,
          };

      await webPush.sendNotification(subscription, JSON.stringify(payload), { TTL: 3600 });
      res.status(200).json({ ok: true });
    } catch (err) {
      console.error('[WebPush] Error en notificación de prueba:', err);
      res.status(500).json({ ok: false, error: 'No se pudo enviar la notificación push de prueba.' });
    }
  });

  app.post('/api/push/check-reminders', async (req, res) => {
    try {
      const { uid } = (req.body ?? {}) as { uid?: string };
      const result = await dispatchDueReminders(uid);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      console.error('[WebPush] Error en check-reminders:', err);
      res.status(500).json({ ok: false });
    }
  });

  // Revisión periódica automática en segundo plano cada 6 horas (+ revisión inicial a los 15 s)
  setTimeout(() => {
    void dispatchDueReminders();
  }, 15_000);
  setInterval(() => {
    void dispatchDueReminders();
  }, 6 * 60 * 60 * 1000);

  const httpServer = http.createServer(app);

  if (!isProduction) {
    if (process.env.ENABLE_HMR !== 'true' && process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? undefined : false,
      },
      appType: 'spa',
    });
    if (!enableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    if (style.parentNode) style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Build de producción en progreso o faltante (ejecuta npm run build).');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(indexPath);
    });
  }

  const server = httpServer.listen(PORT, () => {
    const addr = server.address();
    const hostLabel = typeof addr === 'object' && addr ? addr.address : '::';
    console.log(
      `GROWy escuchando en http://${hostLabel === '::' ? '[::]' : hostLabel}:${PORT} (${isProduction ? 'production' : 'development'})`
    );
  });
}

startServer();
