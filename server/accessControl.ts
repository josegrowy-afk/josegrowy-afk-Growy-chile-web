/**
 * Helpers puros de control de acceso y suscripciones evaluados siempre con la hora del servidor.
 */

export const BOOTSTRAPPED_ADMIN_EMAILS = ['jose.growy@gmail.com'] as const;
export const COMPLIMENTARY_CLIENT_EMAILS = ['matias.fonseca.luna@gmail.com'] as const;

export const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface UserAccessCandidate {
  email?: string | null;
  role?: string | null;
  accessStatus?: string | null;
  paymentStatus?: string | null;
  planType?: string | null;
  nextPaymentDueAt?: unknown;
  autoRenewEnabled?: unknown;
  mpSubscriptionStatus?: unknown;
  mpPreapprovalId?: unknown;
}

export type ServerAccessReason =
  | 'admin'
  | 'complimentary'
  | 'active_current'
  | 'legacy_no_due_date'
  | 'legacy_non_iso_due_date'
  | 'active_auto_debit'
  | 'expired'
  | 'not_active';

export interface ServerAccessEvaluation {
  allowed: boolean;
  reason: ServerAccessReason;
  isExpired: boolean;
  isLegacyExempt: boolean;
  hasActiveAutoDebit: boolean;
  hasPendingAutoDebit: boolean;
  serverDateISO: string;
  nextPaymentDueAt: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Devuelve la fecha calendario UTC en formato YYYY-MM-DD para comparaciones consistentes con Firestore rules.
 */
export function getServerDateISO(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
}

export function isValidIsoDateOnly(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!ISO_DATE_ONLY_REGEX.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

/**
 * Determina si la cuenta tiene un débito automático Equilibrio activo (autorizado).
 * No considera 'cancelled', 'paused', 'none' ni valores vacíos como activos.
 */
export function hasActiveEquilibrioSubscription(user?: UserAccessCandidate | null): boolean {
  if (!user) return false;
  const status = String(user.mpSubscriptionStatus || '').trim().toLowerCase();
  if (status === 'authorized' || status === 'approved') {
    return true;
  }
  if (user.autoRenewEnabled === true && status !== 'cancelled' && status !== 'paused' && status !== 'none' && status !== '') {
    return true;
  }
  return false;
}

/**
 * Determina si la cuenta tiene un preapproval Equilibrio en curso (autorizado o pendiente de autorizar).
 */
export function hasActiveOrPendingEquilibrioSubscription(
  user?: UserAccessCandidate | null
): { active: boolean; pending: boolean; preapprovalId: string | null; status: string } {
  const status = String(user?.mpSubscriptionStatus || 'none').trim().toLowerCase();
  const preapprovalId =
    typeof user?.mpPreapprovalId === 'string' && user.mpPreapprovalId.trim()
      ? user.mpPreapprovalId.trim()
      : null;
  const active = hasActiveEquilibrioSubscription(user);
  const pending = !active && status === 'pending' && Boolean(preapprovalId);
  return { active, pending, preapprovalId, status };
}

/**
 * Valida si el usuario tiene acceso vigente a Equilibrio usando la hora del servidor.
 * Contempla explícitamente a usuarios antiguos sin `nextPaymentDueAt`, con otro formato de fecha
 * o con débito automático activo para nunca bloquearlos por error.
 */
export function evaluateServerAccessStatus(
  user: UserAccessCandidate | null | undefined,
  now: Date = new Date()
): ServerAccessEvaluation {
  const serverDateISO = getServerDateISO(now);
  const subState = hasActiveOrPendingEquilibrioSubscription(user);
  const rawDue = user?.nextPaymentDueAt;
  const normalizedDue = typeof rawDue === 'string' && rawDue.trim() ? rawDue.trim() : null;

  if (!user) {
    return {
      allowed: false,
      reason: 'not_active',
      isExpired: false,
      isLegacyExempt: false,
      hasActiveAutoDebit: false,
      hasPendingAutoDebit: false,
      serverDateISO,
      nextPaymentDueAt: null,
    };
  }

  const emailLower = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (user.role === 'admin' || (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(emailLower)) {
    return {
      allowed: true,
      reason: 'admin',
      isExpired: false,
      isLegacyExempt: false,
      hasActiveAutoDebit: subState.active,
      hasPendingAutoDebit: subState.pending,
      serverDateISO,
      nextPaymentDueAt: normalizedDue,
    };
  }

  if ((COMPLIMENTARY_CLIENT_EMAILS as readonly string[]).includes(emailLower)) {
    return {
      allowed: true,
      reason: 'complimentary',
      isExpired: false,
      isLegacyExempt: false,
      hasActiveAutoDebit: subState.active,
      hasPendingAutoDebit: subState.pending,
      serverDateISO,
      nextPaymentDueAt: normalizedDue,
    };
  }

  if (user.accessStatus !== 'active') {
    return {
      allowed: false,
      reason: 'not_active',
      isExpired: false,
      isLegacyExempt: false,
      hasActiveAutoDebit: subState.active,
      hasPendingAutoDebit: subState.pending,
      serverDateISO,
      nextPaymentDueAt: normalizedDue,
    };
  }

  // Exención 1: Débito automático activo (autorizado en Mercado Pago)
  if (subState.active) {
    return {
      allowed: true,
      reason: 'active_auto_debit',
      isExpired: false,
      isLegacyExempt: false,
      hasActiveAutoDebit: true,
      hasPendingAutoDebit: false,
      serverDateISO,
      nextPaymentDueAt: normalizedDue,
    };
  }

  // Exención 2: Usuario antiguo sin fecha de vencimiento
  if (normalizedDue === null) {
    return {
      allowed: true,
      reason: 'legacy_no_due_date',
      isExpired: false,
      isLegacyExempt: true,
      hasActiveAutoDebit: false,
      hasPendingAutoDebit: subState.pending,
      serverDateISO,
      nextPaymentDueAt: null,
    };
  }

  // Exención 3: Usuario antiguo con fecha en un formato distinto a YYYY-MM-DD
  if (!isValidIsoDateOnly(normalizedDue)) {
    return {
      allowed: true,
      reason: 'legacy_non_iso_due_date',
      isExpired: false,
      isLegacyExempt: true,
      hasActiveAutoDebit: false,
      hasPendingAutoDebit: subState.pending,
      serverDateISO,
      nextPaymentDueAt: normalizedDue,
    };
  }

  // Comparación estricta con fecha calendario del servidor (YYYY-MM-DD)
  // El usuario conserva acceso hasta el cierre de su fecha de vencimiento inclusive.
  if (normalizedDue >= serverDateISO) {
    return {
      allowed: true,
      reason: 'active_current',
      isExpired: false,
      isLegacyExempt: false,
      hasActiveAutoDebit: false,
      hasPendingAutoDebit: subState.pending,
      serverDateISO,
      nextPaymentDueAt: normalizedDue,
    };
  }

  return {
    allowed: false,
    reason: 'expired',
    isExpired: true,
    isLegacyExempt: false,
    hasActiveAutoDebit: false,
    hasPendingAutoDebit: subState.pending,
    serverDateISO,
    nextPaymentDueAt: normalizedDue,
  };
}

/**
 * Construye el parche de campos de suscripción para un pago único.
 * Nunca sobrescribe `mpSubscriptionStatus` ni `autoRenewEnabled` si ya existe
 * una suscripción recurrente activa en la cuenta.
 */
export function computeNonDestructiveSubscriptionPatch(
  existingUser?: UserAccessCandidate | null
): Record<string, unknown> {
  if (hasActiveEquilibrioSubscription(existingUser)) {
    return {};
  }
  return {
    autoRenewEnabled: false,
    mpSubscriptionStatus: 'none',
  };
}

/**
 * Verifica si un usuario puede iniciar un nuevo pago o suscripción de Equilibrio
 * sin chocar con un débito automático activo existente.
 */
export function checkEquilibrioPurchaseConflict(
  existingUser?: UserAccessCandidate | null
):
  | { blocked: false }
  | { blocked: true; status: 409; error: string } {
  if (hasActiveEquilibrioSubscription(existingUser)) {
    return {
      blocked: true,
      status: 409,
      error:
        'Ya tienes un débito automático activo de Equilibrio en tu cuenta. Cancélalo primero desde Configuración → Suscripción antes de pagar otro plan.',
    };
  }
  return { blocked: false };
}
