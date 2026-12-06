import type {
  CartItemId,
  CartOrderRecord,
  EquilibrioOrderRecord,
  ExcelOrderRecord,
  FaqItem,
  FunnelEventRecord,
  FunnelStep,
  GuideLeadRecord,
  SiteDailyStatRecord,
  TestimonialItem,
  UserProfile,
} from '../types/finance';

export const FUNNEL_STEPS_ORDER: FunnelStep[] = [
  'visit',
  'login',
  'onboarding',
  'first_calculation',
  'payment',
];

export const FUNNEL_STEP_LABELS: Record<FunnelStep, string> = {
  visit: 'Visita a portada',
  login: 'Inicio de sesión',
  onboarding: 'Tour / Bienvenida',
  first_calculation: 'Primer cálculo',
  payment: 'Intención o activación de pago',
};

/**
 * Normaliza un número de teléfono chileno o enlace de WhatsApp a una URL segura https://wa.me/...
 * Bloquea esquemas peligrosos (javascript:, data:, etc.) y devuelve null si no es válido.
 */
export function sanitizeWhatsappUrl(raw?: string): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;

  if (/^(javascript|data|vbscript):/i.test(trimmed)) {
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        parsed.protocol === 'https:' &&
        (host === 'wa.me' ||
          host === 'api.whatsapp.com' ||
          host === 'chat.whatsapp.com' ||
          host === 'web.whatsapp.com')
      ) {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  // Si es un número de teléfono (ej: +56 9 1234 5678 o 912345678)
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) {
    return null;
  }
  const normalizedDigits =
    digits.length === 9 && digits.startsWith('9') ? `56${digits}` : digits;

  return `https://wa.me/${normalizedDigits}`;
}

/**
 * Filtra únicamente testimonios con permiso explícito del cliente y contenido completo.
 * Si no hay testimonios aprobados, la sección de la landing NO se renderiza.
 */
export function filterApprovedTestimonials(
  items?: TestimonialItem[] | null
): TestimonialItem[] {
  if (!Array.isArray(items)) return [];
  return items.filter(
    (item) =>
      Boolean(item) &&
      item.permissionGranted === true &&
      typeof item.name === 'string' &&
      item.name.trim().length > 0 &&
      typeof item.quote === 'string' &&
      item.quote.trim().length > 0
  );
}

/**
 * Construye el esquema JSON-LD de Schema.org FAQPage solo con preguntas publicadas.
 */
export function buildFaqJsonLd(
  faqs: FaqItem[]
): Record<string, unknown> | null {
  if (!Array.isArray(faqs)) return null;
  const published = faqs.filter(
    (item) =>
      Boolean(item) &&
      item.published === true &&
      item.question.trim().length > 0 &&
      item.answer.trim().length > 0
  );
  if (published.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: published.map((faq) => ({
      '@type': 'Question',
      name: faq.question.trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer.trim(),
      },
    })),
  };
}

export interface FunnelStepMetric {
  step: FunnelStep;
  label: string;
  count: number;
  uniqueSessions: number;
  conversionFromVisitPct: number;
  conversionFromPreviousPct: number;
}

export interface FunnelSummary {
  totalEvents: number;
  uniqueSessions: number;
  steps: FunnelStepMetric[];
}

/**
 * Resume eventos anónimos de embudo (sin PII ni cookies) por sesiones únicas y conversión.
 */
export function computeFunnelSummary(
  events: FunnelEventRecord[]
): FunnelSummary {
  const safeEvents = Array.isArray(events) ? events : [];
  const allSessions = new Set<string>();
  const countByStep: Record<FunnelStep, number> = {
    visit: 0,
    login: 0,
    onboarding: 0,
    first_calculation: 0,
    payment: 0,
  };
  const sessionsByStep: Record<FunnelStep, Set<string>> = {
    visit: new Set<string>(),
    login: new Set<string>(),
    onboarding: new Set<string>(),
    first_calculation: new Set<string>(),
    payment: new Set<string>(),
  };

  for (const evt of safeEvents) {
    if (!evt || !(evt.step in countByStep)) continue;
    const session = (evt.sessionId || '').trim() || `anon-${evt.id}`;
    allSessions.add(session);
    countByStep[evt.step] += 1;
    sessionsByStep[evt.step].add(session);
  }

  const visitSessions = sessionsByStep.visit.size;

  const steps: FunnelStepMetric[] = FUNNEL_STEPS_ORDER.map((step, idx) => {
    const unique = sessionsByStep[step].size;
    const prevStep = idx > 0 ? FUNNEL_STEPS_ORDER[idx - 1] : null;
    const prevUnique = prevStep ? sessionsByStep[prevStep].size : unique;

    const conversionFromVisitPct =
      visitSessions > 0 ? Math.min(100, (unique / visitSessions) * 100) : 0;
    const conversionFromPreviousPct =
      idx === 0
        ? unique > 0
          ? 100
          : 0
        : prevUnique > 0
          ? Math.min(100, (unique / prevUnique) * 100)
          : 0;

    return {
      step,
      label: FUNNEL_STEP_LABELS[step],
      count: countByStep[step],
      uniqueSessions: unique,
      conversionFromVisitPct: Number(conversionFromVisitPct.toFixed(1)),
      conversionFromPreviousPct: Number(conversionFromPreviousPct.toFixed(1)),
    };
  });

  return {
    totalEvents: safeEvents.length,
    uniqueSessions: allSessions.size,
    steps,
  };
}

export type EmailAuthMode = 'signin' | 'signup' | 'reset';

export interface EmailAuthValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * Valida formularios de ingreso/registro/recuperación con correo y contraseña en español simple.
 */
export function validateEmailAuthFields(params: {
  mode: EmailAuthMode;
  email: string;
  password: string;
  displayName?: string;
}): EmailAuthValidationResult {
  const email = (params.email ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Ingresa un correo electrónico válido.' };
  }

  if (params.mode === 'reset') {
    return { valid: true, error: null };
  }

  if (params.mode === 'signup') {
    const cleanName = (params.displayName ?? '').trim();
    if (cleanName.length < 2) {
      return {
        valid: false,
        error: 'Escribe tu nombre o el de tu pyme (al menos 2 caracteres).',
      };
    }
  }

  const password = params.password ?? '';
  if (password.length < 6) {
    return {
      valid: false,
      error: 'La contraseña debe tener al menos 6 caracteres.',
    };
  }

  return { valid: true, error: null };
}

/* ============================================================================
 * ESTADÍSTICAS REALES PARA PANEL ADMINISTRADOR (SIN DATOS SIMULADOS)
 * ============================================================================ */

export function toEpochMs(value: unknown): number | null {
  if (!value) return null;
  try {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value > 1e12 ? value : value * 1000;
    }
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    if (value instanceof Date) {
      const ms = value.getTime();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof value === 'object' && value !== null) {
      if ('toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
        const d = (value as { toDate: () => Date }).toDate();
        const ms = d.getTime();
        return Number.isFinite(ms) ? ms : null;
      }
      if ('seconds' in value && typeof (value as { seconds: number }).seconds === 'number') {
        return (value as { seconds: number }).seconds * 1000;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function getChileDayString(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function buildPastChileDays(count: number, now: Date = new Date()): string[] {
  const days: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * 86_400_000);
    days.push(getChileDayString(d));
  }
  return days;
}

export interface UserRegistrationStats {
  total: number;
  customers: number;
  admins: number;
  activeCustomers: number;
  pendingPaymentAccounts: number;
  pendingTotal: number;
  revoked: number;
  personalBudgetActive: number;
  personalBudgetPending: number;
  registeredToday: number;
  registeredLast7d: number;
  registeredLast30d: number;
}

export function computeUserRegistrationStats(
  users: UserProfile[],
  now: Date = new Date()
): UserRegistrationStats {
  const safe = Array.isArray(users) ? users : [];
  const todayChile = getChileDayString(now);
  const nowMs = now.getTime();
  const ms7d = nowMs - 7 * 86_400_000;
  const ms30d = nowMs - 30 * 86_400_000;

  let customers = 0;
  let admins = 0;
  let activeCustomers = 0;
  let pendingPaymentAccounts = 0;
  let pendingTotal = 0;
  let revoked = 0;
  let personalBudgetActive = 0;
  let personalBudgetPending = 0;
  let registeredToday = 0;
  let registeredLast7d = 0;
  let registeredLast30d = 0;

  for (const u of safe) {
    if (!u) continue;
    if (u.role === 'admin') {
      admins += 1;
    } else {
      customers += 1;
      if (u.accessStatus === 'active') activeCustomers += 1;
      else if (u.accessStatus === 'pending') {
        pendingTotal += 1;
        if (u.paymentStatus === 'unpaid') pendingPaymentAccounts += 1;
      } else if (u.accessStatus === 'revoked') {
        revoked += 1;
      }

      if (u.personalBudgetAccessStatus === 'active') personalBudgetActive += 1;
      else if (u.personalBudgetAccessStatus === 'pending') personalBudgetPending += 1;
    }

    const createdMs = toEpochMs(u.createdAt);
    if (createdMs !== null) {
      if (getChileDayString(new Date(createdMs)) === todayChile) {
        registeredToday += 1;
      }
      if (createdMs >= ms7d) registeredLast7d += 1;
      if (createdMs >= ms30d) registeredLast30d += 1;
    }
  }

  return {
    total: safe.length,
    customers,
    admins,
    activeCustomers,
    pendingPaymentAccounts,
    pendingTotal,
    revoked,
    personalBudgetActive,
    personalBudgetPending,
    registeredToday,
    registeredLast7d,
    registeredLast30d,
  };
}

export interface SiteDailyStatsSummary {
  viewsToday: number;
  views15d: number;
  views30d: number;
  views90d: number;
  dailySeries: Array<{ day: string; views: number }>;
  hasAnyData: boolean;
}

export function computeSiteDailyStatsSummary(
  docs: SiteDailyStatRecord[],
  now: Date = new Date()
): SiteDailyStatsSummary {
  const map = new Map<string, number>();
  for (const doc of Array.isArray(docs) ? docs : []) {
    if (!doc || typeof doc.day !== 'string') continue;
    const views = typeof doc.views === 'number' && Number.isFinite(doc.views) ? Math.max(0, doc.views) : 0;
    map.set(doc.day, (map.get(doc.day) ?? 0) + views);
  }

  const days90 = buildPastChileDays(90, now);
  const days30Set = new Set(days90.slice(-30));
  const days15Set = new Set(days90.slice(-15));
  const todayStr = days90[days90.length - 1];

  let viewsToday = 0;
  let views15d = 0;
  let views30d = 0;
  let views90d = 0;

  for (const day of days90) {
    const v = map.get(day) ?? 0;
    views90d += v;
    if (days30Set.has(day)) views30d += v;
    if (days15Set.has(day)) views15d += v;
    if (day === todayStr) viewsToday = v;
  }

  const dailySeries = days90.slice(-30).map((day) => ({
    day,
    views: map.get(day) ?? 0,
  }));

  return {
    viewsToday,
    views15d,
    views30d,
    views90d,
    dailySeries,
    hasAnyData: views90d > 0 || map.size > 0,
  };
}

export interface FunnelWindowStats {
  visitsToday: number;
  visits30d: number;
  visitUniqueSessionsLoaded: number;
  paymentToday: number;
  payment30d: number;
  paymentUniqueSessionsLoaded: number;
}

export function computeFunnelWindowStats(
  events: FunnelEventRecord[],
  now: Date = new Date()
): FunnelWindowStats {
  const safe = Array.isArray(events) ? events : [];
  const todayChile = getChileDayString(now);
  const days30Set = new Set(buildPastChileDays(30, now));

  const visitTodaySessions = new Set<string>();
  const visit30dSessions = new Set<string>();
  const visitAllSessions = new Set<string>();
  const paymentTodaySessions = new Set<string>();
  const payment30dSessions = new Set<string>();
  const paymentAllSessions = new Set<string>();

  for (const evt of safe) {
    if (!evt) continue;
    const session = (evt.sessionId || '').trim() || `anon-${evt.id}`;
    const createdMs = toEpochMs(evt.createdAt);
    const day =
      typeof evt.day === 'string' && evt.day.length === 10
        ? evt.day
        : createdMs !== null
          ? getChileDayString(new Date(createdMs))
          : '';

    if (evt.step === 'visit') {
      visitAllSessions.add(session);
      if (day === todayChile) visitTodaySessions.add(session);
      if (day && days30Set.has(day)) visit30dSessions.add(session);
    } else if (evt.step === 'payment') {
      paymentAllSessions.add(session);
      if (day === todayChile) paymentTodaySessions.add(session);
      if (day && days30Set.has(day)) payment30dSessions.add(session);
    }
  }

  return {
    visitsToday: visitTodaySessions.size,
    visits30d: visit30dSessions.size,
    visitUniqueSessionsLoaded: visitAllSessions.size,
    paymentToday: paymentTodaySessions.size,
    payment30d: payment30dSessions.size,
    paymentUniqueSessionsLoaded: paymentAllSessions.size,
  };
}

const CART_ITEM_SHORT_LABELS: Record<CartItemId, string> = {
  equilibrio_monthly: 'Equilibrio Mensual',
  equilibrio_annual: 'Equilibrio Anual',
  excel_lite: 'Equilibrio Lite Excel',
  personal_budget: 'Presupuesto Personal',
};

export interface UnifiedCheckoutAttempt {
  id: string;
  sourceCollection: 'equilibrioOrders' | 'cartOrders' | 'excelOrders';
  productLabel: string;
  buyerName: string;
  buyerEmail: string;
  amountCLP: number;
  status: string;
  category: 'near_purchase' | 'completed' | 'refunded';
  createdAtMs: number;
  createdAtRaw?: unknown;
  detail?: string;
}

export interface CheckoutIntentOverview {
  totalOrders: number;
  nearPurchaseOrders: number;
  pendingOrders: number;
  failedOrErroredOrders: number;
  completedOrders: number;
  pendingCheckoutUsers: number;
  guideLeadsCount: number;
  recentAttempts: UnifiedCheckoutAttempt[];
}

export function computeCheckoutIntentOverview(params: {
  users: UserProfile[];
  equilibrioOrders: EquilibrioOrderRecord[];
  cartOrders: CartOrderRecord[];
  excelOrders: ExcelOrderRecord[];
  guideLeads: GuideLeadRecord[];
}): CheckoutIntentOverview {
  const attempts: UnifiedCheckoutAttempt[] = [];

  for (const o of Array.isArray(params.equilibrioOrders) ? params.equilibrioOrders : []) {
    if (!o) continue;
    const createdAtMs = toEpochMs(o.createdAt) ?? toEpochMs(o.paidAt) ?? 0;
    const productLabel =
      o.productCode === 'personal_budget'
        ? 'Presupuesto Personal'
        : o.planType === 'annual'
          ? 'Equilibrio Anual'
          : 'Equilibrio Mensual';
    const category: UnifiedCheckoutAttempt['category'] =
      o.status === 'pagada'
        ? 'completed'
        : o.status === 'reembolsada'
          ? 'refunded'
          : 'near_purchase';
    attempts.push({
      id: o.id,
      sourceCollection: 'equilibrioOrders',
      productLabel,
      buyerName: o.displayName || o.email || 'Usuario',
      buyerEmail: o.email || '',
      amountCLP: Number(o.amountCLP) || 0,
      status: o.status,
      category,
      createdAtMs,
      createdAtRaw: o.createdAt ?? o.paidAt,
      detail: o.lastError || (o.couponCode ? `Cupón ${o.couponCode}` : undefined),
    });
  }

  for (const o of Array.isArray(params.cartOrders) ? params.cartOrders : []) {
    if (!o) continue;
    const createdAtMs = toEpochMs(o.createdAt) ?? toEpochMs(o.paidAt) ?? 0;
    const itemLabels = Array.isArray(o.items)
      ? o.items.map((id) => CART_ITEM_SHORT_LABELS[id] || id).join(' + ')
      : 'Carrito GROWy';
    const category: UnifiedCheckoutAttempt['category'] =
      o.status === 'pagada' || o.status === 'parcial'
        ? 'completed'
        : o.status === 'reembolsada'
          ? 'refunded'
          : 'near_purchase';
    attempts.push({
      id: o.id,
      sourceCollection: 'cartOrders',
      productLabel: `Carrito: ${itemLabels}`,
      buyerName: o.buyerName || o.buyerEmail || 'Comprador carrito',
      buyerEmail: o.buyerEmail || '',
      amountCLP: Number(o.totalCLP) || 0,
      status: o.status,
      category,
      createdAtMs,
      createdAtRaw: o.createdAt ?? o.paidAt,
      detail: o.lastError || (o.couponCode ? `Cupón ${o.couponCode}` : undefined),
    });
  }

  for (const o of Array.isArray(params.excelOrders) ? params.excelOrders : []) {
    if (!o) continue;
    const createdAtMs = toEpochMs(o.createdAt) ?? toEpochMs(o.paidAt) ?? 0;
    const category: UnifiedCheckoutAttempt['category'] =
      o.status === 'pagada' || o.status === 'entregada'
        ? 'completed'
        : o.status === 'anulada'
          ? 'refunded'
          : 'near_purchase';
    attempts.push({
      id: o.id,
      sourceCollection: 'excelOrders',
      productLabel: 'Equilibrio Lite Excel',
      buyerName: o.name || o.email || 'Comprador Excel',
      buyerEmail: o.email || '',
      amountCLP: Number(o.amountCLP) || 0,
      status: o.status,
      category,
      createdAtMs,
      createdAtRaw: o.createdAt ?? o.paidAt,
      detail: o.lastError || (o.licenseId ? `Licencia ${o.licenseId}` : undefined),
    });
  }

  attempts.sort((a, b) => b.createdAtMs - a.createdAtMs);

  let nearPurchaseOrders = 0;
  let pendingOrders = 0;
  let failedOrErroredOrders = 0;
  let completedOrders = 0;

  for (const a of attempts) {
    if (a.category === 'near_purchase') {
      nearPurchaseOrders += 1;
      if (a.status === 'pendiente') pendingOrders += 1;
      else failedOrErroredOrders += 1;
    } else if (a.category === 'completed') {
      completedOrders += 1;
    }
  }

  const pendingCheckoutUsers = (Array.isArray(params.users) ? params.users : []).filter(
    (u) => u && u.role !== 'admin' && u.accessStatus === 'pending' && u.paymentStatus === 'unpaid'
  ).length;

  return {
    totalOrders: attempts.length,
    nearPurchaseOrders,
    pendingOrders,
    failedOrErroredOrders,
    completedOrders,
    pendingCheckoutUsers,
    guideLeadsCount: Array.isArray(params.guideLeads) ? params.guideLeads.length : 0,
    recentAttempts: attempts,
  };
}

