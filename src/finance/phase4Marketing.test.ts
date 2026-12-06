import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFaqJsonLd,
  computeCheckoutIntentOverview,
  computeFunnelSummary,
  computeFunnelWindowStats,
  computeSiteDailyStatsSummary,
  computeUserRegistrationStats,
  filterApprovedTestimonials,
  getChileDayString,
  sanitizeWhatsappUrl,
  validateEmailAuthFields,
} from './phase4Marketing.ts';
import type {
  CartOrderRecord,
  EquilibrioOrderRecord,
  ExcelOrderRecord,
  FaqItem,
  FunnelEventRecord,
  GuideLeadRecord,
  TestimonialItem,
  UserProfile,
} from '../types/finance.ts';

test('sanitizeWhatsappUrl normalizes Chilean numbers, valid wa.me links, and rejects unsafe schemes', () => {
  assert.equal(sanitizeWhatsappUrl('+56 9 8765 4321'), 'https://wa.me/56987654321');
  assert.equal(sanitizeWhatsappUrl('987654321'), 'https://wa.me/56987654321');
  assert.equal(
    sanitizeWhatsappUrl('https://wa.me/56987654321?text=Hola'),
    'https://wa.me/56987654321?text=Hola'
  );
  assert.equal(sanitizeWhatsappUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeWhatsappUrl('https://evil.example/wa'), null);
  assert.equal(sanitizeWhatsappUrl('123'), null);
  assert.equal(sanitizeWhatsappUrl(''), null);
});

test('filterApprovedTestimonials hides empty or non-consented testimonials', () => {
  const items: TestimonialItem[] = [
    {
      id: 't1',
      name: 'Camila Rojas',
      businessName: 'Velas del Sur',
      quote: 'Me ordenó los costos en una tarde.',
      permissionGranted: true,
    },
    {
      id: 't2',
      name: 'Pedro Soto',
      businessName: 'Café Nube',
      quote: 'Muy útil.',
      permissionGranted: false,
    },
    {
      id: 't3',
      name: '   ',
      businessName: 'Sin nombre',
      quote: 'Texto',
      permissionGranted: true,
    },
  ];
  const approved = filterApprovedTestimonials(items);
  assert.equal(approved.length, 1);
  assert.equal(approved[0].id, 't1');
  assert.deepEqual(filterApprovedTestimonials([]), []);
  assert.deepEqual(filterApprovedTestimonials(undefined), []);
});

test('buildFaqJsonLd generates valid FAQPage JSON-LD only from published FAQs', () => {
  const faqs: FaqItem[] = [
    {
      id: '1',
      question: '¿Qué es Growy?',
      answer: 'Una plataforma simple para pymes.',
      category: 'uso',
      order: 1,
      published: true,
    },
    {
      id: '2',
      question: 'Borrador interno',
      answer: 'No publicar aún.',
      category: 'uso',
      order: 2,
      published: false,
    },
  ];

  const schema = buildFaqJsonLd(faqs) as {
    '@type': string;
    mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
  };
  assert.ok(schema);
  assert.equal(schema['@type'], 'FAQPage');
  assert.equal(schema.mainEntity.length, 1);
  assert.equal(schema.mainEntity[0].name, '¿Qué es Growy?');
  assert.equal(buildFaqJsonLd([faqs[1]]), null);
});

test('computeFunnelSummary computes conversion percentages cleanly and handles empty or zero-visit cases', () => {
  const empty = computeFunnelSummary([]);
  assert.equal(empty.totalEvents, 0);
  assert.equal(empty.uniqueSessions, 0);
  assert.equal(empty.steps[0].conversionFromVisitPct, 0);

  const events: FunnelEventRecord[] = [
    { id: '1', sessionId: 's1', step: 'visit', day: '2026-11-20' },
    { id: '2', sessionId: 's2', step: 'visit', day: '2026-11-20' },
    { id: '3', sessionId: 's1', step: 'login', day: '2026-11-20' },
    { id: '4', sessionId: 's1', step: 'onboarding', day: '2026-11-20' },
    { id: '5', sessionId: 's1', step: 'first_calculation', day: '2026-11-20' },
    { id: '6', sessionId: 's1', step: 'payment', day: '2026-11-20' },
  ];

  const summary = computeFunnelSummary(events);
  assert.equal(summary.uniqueSessions, 2);
  assert.equal(summary.steps[0].uniqueSessions, 2); // visit
  assert.equal(summary.steps[1].uniqueSessions, 1); // login
  assert.equal(summary.steps[1].conversionFromVisitPct, 50);
  assert.equal(summary.steps[4].conversionFromPreviousPct, 100);
});

test('validateEmailAuthFields validates signup, signin and reset modes with friendly errors', () => {
  assert.equal(
    validateEmailAuthFields({ mode: 'signin', email: 'malcorreo', password: '123456' }).valid,
    false
  );
  assert.equal(
    validateEmailAuthFields({ mode: 'signup', email: 'pyme@chile.cl', password: '123', displayName: 'Ana' }).valid,
    false
  );
  assert.equal(
    validateEmailAuthFields({ mode: 'signup', email: 'pyme@chile.cl', password: 'secret123', displayName: '' }).valid,
    false
  );
  assert.equal(
    validateEmailAuthFields({ mode: 'signup', email: 'pyme@chile.cl', password: 'secret123', displayName: 'Taller Sol' }).valid,
    true
  );
  assert.equal(
    validateEmailAuthFields({ mode: 'reset', email: 'pyme@chile.cl', password: '' }).valid,
    true
  );
});

test('computeUserRegistrationStats computes accurate real customer, pending, and window counts', () => {
  const now = new Date('2026-12-05T15:00:00Z'); // 12:00 Chile
  const users: UserProfile[] = [
    {
      uid: 'admin-1',
      email: 'jose.growy@gmail.com',
      displayName: 'Admin',
      role: 'admin',
      accessStatus: 'active',
      paymentStatus: 'paid',
      createdAt: '2026-10-01T10:00:00Z',
    },
    {
      uid: 'u1',
      email: 'ana@pyme.cl',
      displayName: 'Ana',
      role: 'user',
      accessStatus: 'active',
      paymentStatus: 'paid',
      personalBudgetAccessStatus: 'active',
      createdAt: { seconds: Math.floor(new Date('2026-12-05T13:00:00Z').getTime() / 1000) },
    },
    {
      uid: 'u2',
      email: 'luis@pyme.cl',
      displayName: 'Luis',
      role: 'user',
      accessStatus: 'pending',
      paymentStatus: 'unpaid',
      personalBudgetAccessStatus: 'pending',
      createdAt: '2026-12-02T10:00:00Z',
    },
    {
      uid: 'u3',
      email: 'sofia@pyme.cl',
      displayName: 'Sofia',
      role: 'user',
      accessStatus: 'revoked',
      paymentStatus: 'unpaid',
      createdAt: '2026-11-20T10:00:00Z',
    },
  ];

  const stats = computeUserRegistrationStats(users, now);
  assert.equal(stats.total, 4);
  assert.equal(stats.admins, 1);
  assert.equal(stats.customers, 3);
  assert.equal(stats.activeCustomers, 1);
  assert.equal(stats.pendingPaymentAccounts, 1);
  assert.equal(stats.revoked, 1);
  assert.equal(stats.personalBudgetActive, 1);
  assert.equal(stats.personalBudgetPending, 1);
  assert.equal(stats.registeredToday, 1);
  assert.equal(stats.registeredLast7d, 2);
  assert.equal(stats.registeredLast30d, 3);
});

test('computeSiteDailyStatsSummary & computeFunnelWindowStats aggregate Chile-time windows cleanly', () => {
  const now = new Date('2026-12-05T15:00:00Z');
  const todayChile = getChileDayString(now);
  const twoDaysAgo = getChileDayString(new Date(now.getTime() - 2 * 86_400_000));
  const twentyDaysAgo = getChileDayString(new Date(now.getTime() - 20 * 86_400_000));
  const fiftyDaysAgo = getChileDayString(new Date(now.getTime() - 50 * 86_400_000));

  const traffic = computeSiteDailyStatsSummary(
    [
      { day: todayChile, views: 12 },
      { day: twoDaysAgo, views: 8 },
      { day: twentyDaysAgo, views: 5 },
      { day: fiftyDaysAgo, views: 10 },
    ],
    now
  );
  assert.equal(traffic.viewsToday, 12);
  assert.equal(traffic.views15d, 20);
  assert.equal(traffic.views30d, 25);
  assert.equal(traffic.views90d, 35);
  assert.equal(traffic.dailySeries.length, 30);

  const funnelWin = computeFunnelWindowStats(
    [
      { id: 'e1', sessionId: 's1', step: 'visit', day: todayChile },
      { id: 'e2', sessionId: 's1', step: 'visit', day: todayChile },
      { id: 'e3', sessionId: 's2', step: 'visit', day: twentyDaysAgo },
      { id: 'e4', sessionId: 's1', step: 'payment', day: todayChile },
    ],
    now
  );
  assert.equal(funnelWin.visitsToday, 1);
  assert.equal(funnelWin.visits30d, 2);
  assert.equal(funnelWin.paymentToday, 1);
  assert.equal(funnelWin.payment30d, 1);
});

test('computeCheckoutIntentOverview merges equilibrio, cart, and excel orders and separates pending vs paid', () => {
  const users: UserProfile[] = [
    {
      uid: 'u1',
      email: 'pending@pyme.cl',
      displayName: 'Pendiente',
      role: 'user',
      accessStatus: 'pending',
      paymentStatus: 'unpaid',
    },
  ];
  const eqOrders: EquilibrioOrderRecord[] = [
    {
      id: 'eq_1',
      uid: 'u1',
      email: 'pending@pyme.cl',
      displayName: 'Pendiente',
      productCode: 'equilibrio',
      planType: 'annual',
      amountCLP: 49990,
      status: 'pendiente',
      createdAt: '2026-12-05T14:00:00Z',
    },
    {
      id: 'eq_2',
      uid: 'u2',
      email: 'ok@pyme.cl',
      displayName: 'Ok',
      productCode: 'personal_budget',
      planType: 'monthly',
      amountCLP: 990,
      status: 'pagada',
      createdAt: '2026-12-04T14:00:00Z',
    },
  ];
  const cartOrders: CartOrderRecord[] = [
    {
      id: 'cart_1',
      items: ['equilibrio_monthly', 'excel_lite'],
      hasEquilibrio: true,
      hasExcel: true,
      buyerName: 'Carla',
      buyerEmail: 'carla@pyme.cl',
      subtotalCLP: 15980,
      discountCLP: 0,
      totalCLP: 15980,
      status: 'rechazada',
      createdAt: '2026-12-05T15:00:00Z',
    },
  ];
  const excelOrders: ExcelOrderRecord[] = [
    {
      id: 'exl_1',
      name: 'Marco',
      email: 'marco@pyme.cl',
      status: 'entregada',
      amountCLP: 9990,
      licenseId: 'GROWY-1234',
      termsAcceptedAt: '2026-12-03T10:00:00Z',
      deliveryAttempts: 1,
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];
  const guideLeads: GuideLeadRecord[] = [
    { id: 'l1', email: 'lead@pyme.cl', consentAccepted: true },
  ];

  const overview = computeCheckoutIntentOverview({
    users,
    equilibrioOrders: eqOrders,
    cartOrders,
    excelOrders,
    guideLeads,
  });

  assert.equal(overview.totalOrders, 4);
  assert.equal(overview.nearPurchaseOrders, 2);
  assert.equal(overview.pendingOrders, 1);
  assert.equal(overview.failedOrErroredOrders, 1);
  assert.equal(overview.completedOrders, 2);
  assert.equal(overview.pendingCheckoutUsers, 1);
  assert.equal(overview.guideLeadsCount, 1);
  assert.equal(overview.recentAttempts[0].id, 'cart_1');
  assert.equal(overview.recentAttempts[1].id, 'eq_1');
});

