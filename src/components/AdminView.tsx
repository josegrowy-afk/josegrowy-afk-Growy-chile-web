import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Ban,
  BarChart3,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  Search,
  Shield,
  ShoppingBag,
  TicketPercent,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ALLOWED_COUPON_DISCOUNTS,
  formatISODateSpanish,
  getPersonalBudgetAccessStatus,
  getSubscriptionStatus,
  normalizeCouponCode,
} from '../finance/subscription';
import { calculatePlanComparisonFromConfig } from '../finance/phase1Insights';
import { escapeCsvCell } from '../finance/phase3Insights';
import {
  computeCheckoutIntentOverview,
  computeFunnelSummary,
  computeFunnelWindowStats,
  computeSiteDailyStatsSummary,
  computeUserRegistrationStats,
  sanitizeWhatsappUrl,
} from '../finance/phase4Marketing';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_LANDING_CONTENT,
  adminCancelExcelOrder,
  adminCreateAccessCode,
  adminCreateDiscountCoupon,
  adminDeleteDiscountCoupon,
  adminDeleteFaq,
  adminDeleteUser,
  adminDownloadTestExcelPreview,
  adminRegisterAnnualPayment,
  adminRegisterMonthlyPayment,
  adminRegisterPersonalBudgetPayment,
  adminResendExcelOrder,
  adminRevokeAccessCode,
  adminSaveAppConfig,
  adminSaveFaq,
  adminSendTestExcelEmail,
  adminToggleDiscountCoupon,
  adminUpdateSupportTicket,
  adminUpdateUserAccess,
  ensureAdminSeedDefaults,
  fetchAdminRealDatabaseCounts,
  fetchAdminTrafficStats,
  subscribeAccessCodesAdmin,
  subscribeAllFaqsAdmin,
  subscribeAllTicketsAdmin,
  subscribeAllUsersAdmin,
  subscribeAdminLogs,
  subscribeCartOrdersAdmin,
  subscribeDiscountCouponsAdmin,
  subscribeEquilibrioOrdersAdmin,
  subscribeExcelOrdersAdmin,
  subscribeFunnelEventsAdmin,
  subscribeGuideLeadsAdmin,
  subscribeSiteDailyStatsAdmin,
} from '../firebase/services';
import type {
  AccessCode,
  AccessStatus,
  AdminLogEntry,
  AdminRealDatabaseCounts,
  AdminTrafficStats,
  AppConfig,
  CartOrderRecord,
  DiscountCoupon,
  DiscountPercent,
  EquilibrioOrderRecord,
  ExcelOrderRecord,
  ExcelOrderStatus,
  FaqCategory,
  FaqItem,
  FunnelEventRecord,
  GuideLeadRecord,
  LandingContentConfig,
  PaymentStatus,
  SiteDailyStatRecord,
  SupportTicket,
  TestimonialItem,
  TicketStatus,
  TicketType,
  UserProfile,
  UserRole,
} from '../types/finance';
import { SectionTitle, SolidCard } from './design-system';

interface AdminViewProps {
  adminProfile: UserProfile;
  appConfig: AppConfig;
  onOpenPersonalBudget?: () => void;
}

type AdminSection =
  | 'overview'
  | 'users'
  | 'codes'
  | 'coupons'
  | 'faqs'
  | 'config'
  | 'excel'
  | 'tickets'
  | 'logs';

function formatOrderTimestamp(value: unknown): string {
  if (!value) return '—';
  try {
    let d: Date | null = null;
    if (typeof value === 'string') {
      d = new Date(value);
    } else if (value instanceof Date) {
      d = value;
    } else if (
      typeof value === 'object' &&
      value !== null &&
      'toDate' in value &&
      typeof (value as { toDate: () => Date }).toDate === 'function'
    ) {
      d = (value as { toDate: () => Date }).toDate();
    } else if (
      typeof value === 'object' &&
      value !== null &&
      'seconds' in value &&
      typeof (value as { seconds: number }).seconds === 'number'
    ) {
      d = new Date((value as { seconds: number }).seconds * 1000);
    }
    if (!d || Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('es-CL', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return '—';
  }
}

export const AdminView: React.FC<AdminViewProps> = ({
  adminProfile,
  appConfig,
  onOpenPersonalBudget,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [funnelEvents, setFunnelEvents] = useState<FunnelEventRecord[]>([]);
  const [excelOrders, setExcelOrders] = useState<ExcelOrderRecord[]>([]);
  const [equilibrioOrders, setEquilibrioOrders] = useState<EquilibrioOrderRecord[]>([]);
  const [cartOrders, setCartOrders] = useState<CartOrderRecord[]>([]);
  const [siteDailyStats, setSiteDailyStats] = useState<SiteDailyStatRecord[]>([]);
  const [guideLeads, setGuideLeads] = useState<GuideLeadRecord[]>([]);
  const [realCounts, setRealCounts] = useState<AdminRealDatabaseCounts | null>(null);
  const [intentFilter, setIntentFilter] = useState<'all' | 'near_purchase' | 'completed'>('all');
  const [trafficStats, setTrafficStats] = useState<AdminTrafficStats | null>(null);
  const [trafficLoading, setTrafficLoading] = useState(true);
  const [trafficError, setTrafficError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filtros de usuarios e ID de transacción opcional al registrar pago
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<AccessStatus | 'all'>('all');
  const [paymentTxDraft, setPaymentTxDraft] = useState('');

  // Filtros y acciones de órdenes Equilibrio Lite Excel
  const [excelSearch, setExcelSearch] = useState('');
  const [excelStatusFilter, setExcelStatusFilter] = useState<ExcelOrderStatus | 'all'>('all');
  const [resendingOrderId, setResendingOrderId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null);
  const [confirmManualOrderId, setConfirmManualOrderId] = useState<string | null>(null);
  const [savingExcelConfig, setSavingExcelConfig] = useState(false);
  const [testExcelName, setTestExcelName] = useState(
    () => adminProfile.displayName?.trim() || 'Prueba Admin GROWy'
  );
  const [testExcelEmail, setTestExcelEmail] = useState(
    () => adminProfile.email?.trim() || BOOTSTRAPPED_ADMIN_EMAIL
  );
  const [sendingTestExcel, setSendingTestExcel] = useState(false);
  const [downloadingTestExcel, setDownloadingTestExcel] = useState(false);
  const [testExcelFeedback, setTestExcelFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Códigos
  const [codeNote, setCodeNote] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Cupones de descuento (50% y 15%)
  const [coupons, setCoupons] = useState<DiscountCoupon[]>([]);
  const [couponCodeDraft, setCouponCodeDraft] = useState('');
  const [couponPercentDraft, setCouponPercentDraft] = useState<DiscountPercent>(15);
  const [couponNoteDraft, setCouponNoteDraft] = useState('');
  const [couponSaving, setCouponSaving] = useState(false);
  const [couponBusyCode, setCouponBusyCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [copiedCoupon, setCopiedCoupon] = useState<string | null>(null);

  // FAQs
  const [editFaqId, setEditFaqId] = useState<string | null>(null);
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [faqCat, setFaqCat] = useState<FaqCategory>('uso');
  const [faqOrder, setFaqOrder] = useState('1');
  const [faqPub, setFaqPub] = useState(true);

  // Config global editable
  const [draftConfig, setDraftConfig] = useState<AppConfig>(() => ({
    ...appConfig,
    testimonials: Array.isArray(appConfig.testimonials) ? appConfig.testimonials : [],
    landingContent: {
      ...DEFAULT_LANDING_CONTENT,
      ...(appConfig.landingContent ?? {}),
    },
  }));

  // Respuestas y filtros soporte
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [ticketTypeFilter, setTicketTypeFilter] = useState<TicketType | 'all'>('all');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<TicketStatus | 'all'>('all');

  useEffect(() => {
    setDraftConfig({
      ...appConfig,
      testimonials: Array.isArray(appConfig.testimonials) ? appConfig.testimonials : [],
      landingContent: {
        ...DEFAULT_LANDING_CONTENT,
        ...(appConfig.landingContent ?? {}),
      },
    });
  }, [appConfig]);

  const draftLanding: LandingContentConfig = {
    ...DEFAULT_LANDING_CONTENT,
    ...(draftConfig.landingContent ?? {}),
  };

  const draftTestimonials = Array.isArray(draftConfig.testimonials)
    ? draftConfig.testimonials
    : [];

  const updateLandingField = <K extends keyof LandingContentConfig>(
    field: K,
    value: LandingContentConfig[K]
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      landingContent: {
        ...DEFAULT_LANDING_CONTENT,
        ...(prev.landingContent ?? {}),
        [field]: value,
      },
    }));
  };

  const handleAddTestimonial = () => {
    if (draftTestimonials.length >= 8) return;
    const nextItem: TestimonialItem = {
      id: `test-${Date.now()}`,
      name: '',
      businessName: '',
      city: '',
      quote: '',
      resultHighlight: '',
      permissionGranted: false,
    };
    setDraftConfig((prev) => ({
      ...prev,
      testimonials: [...(Array.isArray(prev.testimonials) ? prev.testimonials : []), nextItem],
    }));
  };

  const handleUpdateTestimonial = <K extends keyof TestimonialItem>(
    id: string,
    field: K,
    value: TestimonialItem[K]
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      testimonials: (Array.isArray(prev.testimonials) ? prev.testimonials : []).map((t) =>
        t.id === id ? { ...t, [field]: value } : t
      ),
    }));
  };

  const handleRemoveTestimonial = (id: string) => {
    setDraftConfig((prev) => ({
      ...prev,
      testimonials: (Array.isArray(prev.testimonials) ? prev.testimonials : []).filter(
        (t) => t.id !== id
      ),
    }));
  };

  const loadTrafficStats = async () => {
    setTrafficLoading(true);
    setTrafficError(null);
    try {
      const [data, counts] = await Promise.all([
        fetchAdminTrafficStats().catch((err) => {
          setTrafficError(
            err instanceof Error ? err.message : 'No pudimos cargar las visitas en este momento.'
          );
          return null;
        }),
        fetchAdminRealDatabaseCounts().catch(() => null),
      ]);
      if (data) setTrafficStats(data);
      if (counts) setRealCounts(counts);
    } finally {
      setTrafficLoading(false);
    }
  };

  useEffect(() => {
    ensureAdminSeedDefaults();
    const unsubs = [
      subscribeAllUsersAdmin(setUsers),
      subscribeAccessCodesAdmin(setCodes),
      subscribeDiscountCouponsAdmin(setCoupons),
      subscribeAllFaqsAdmin(setFaqs),
      subscribeAllTicketsAdmin(setTickets),
      subscribeAdminLogs(setLogs),
      subscribeFunnelEventsAdmin(setFunnelEvents),
      subscribeExcelOrdersAdmin(setExcelOrders),
      subscribeEquilibrioOrdersAdmin(setEquilibrioOrders),
      subscribeCartOrdersAdmin(setCartOrders),
      subscribeSiteDailyStatsAdmin(setSiteDailyStats),
      subscribeGuideLeadsAdmin(setGuideLeads),
    ];
    void loadTrafficStats();
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadTrafficStats();
      }
    }, 30_000);
    return () => {
      unsubs.forEach((u) => u());
      window.clearInterval(pollId);
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const funnelSummary = useMemo(() => computeFunnelSummary(funnelEvents), [funnelEvents]);
  const funnelWindow = useMemo(() => computeFunnelWindowStats(funnelEvents), [funnelEvents]);
  const registrationStats = useMemo(() => computeUserRegistrationStats(users), [users]);
  const siteDailySummary = useMemo(
    () => computeSiteDailyStatsSummary(siteDailyStats),
    [siteDailyStats]
  );
  const checkoutIntent = useMemo(
    () =>
      computeCheckoutIntentOverview({
        users,
        equilibrioOrders,
        cartOrders,
        excelOrders,
        guideLeads,
      }),
    [users, equilibrioOrders, cartOrders, excelOrders, guideLeads]
  );

  // Combinar métricas en vivo del servidor con datos persistentes directos de Firestore
  const effectiveTraffic = useMemo<AdminTrafficStats | null>(() => {
    if (!trafficStats && !siteDailySummary.hasAnyData) return null;
    const useFirestoreClient =
      siteDailySummary.hasAnyData &&
      (!trafficStats ||
        trafficStats.persistenceMode !== 'firestore' ||
        siteDailySummary.views90d >= trafficStats.views90d);

    if (useFirestoreClient) {
      return {
        activeNow: trafficStats?.activeNow ?? 0,
        activeWindowSeconds: trafficStats?.activeWindowSeconds ?? 90,
        viewsToday: Math.max(siteDailySummary.viewsToday, trafficStats?.viewsToday ?? 0),
        views15d: Math.max(siteDailySummary.views15d, trafficStats?.views15d ?? 0),
        views30d: Math.max(siteDailySummary.views30d, trafficStats?.views30d ?? 0),
        views90d: Math.max(siteDailySummary.views90d, trafficStats?.views90d ?? 0),
        dailySeries:
          siteDailySummary.views30d >= (trafficStats?.views30d ?? 0)
            ? siteDailySummary.dailySeries
            : trafficStats?.dailySeries ?? siteDailySummary.dailySeries,
        persistenceMode: 'firestore',
        generatedAt: trafficStats?.generatedAt ?? new Date().toISOString(),
      };
    }

    return trafficStats;
  }, [trafficStats, siteDailySummary]);

  const totalRegisteredReal = Math.max(
    realCounts?.usersTotal ?? 0,
    registrationStats.total
  );
  const totalSiteVisitsReal = Math.max(
    realCounts?.funnelVisit ?? 0,
    funnelWindow.visitUniqueSessionsLoaded
  );
  const totalNearPurchaseFunnelReal = Math.max(
    realCounts?.funnelPayment ?? 0,
    funnelWindow.paymentUniqueSessionsLoaded
  );
  const totalNearPurchaseOrdersReal = Math.max(
    (realCounts?.equilibrioOrdersPending ?? 0) +
      (realCounts?.cartOrdersPending ?? 0) +
      (realCounts?.excelOrdersPending ?? 0),
    checkoutIntent.nearPurchaseOrders
  );
  const totalCompletedOrdersReal = Math.max(
    (realCounts?.equilibrioOrdersPaid ?? 0) +
      (realCounts?.cartOrdersPaid ?? 0) +
      (realCounts?.excelOrdersPaid ?? 0) +
      (realCounts?.excelOrdersDelivered ?? 0),
    checkoutIntent.completedOrders
  );
  const totalGuideLeadsReal = Math.max(
    realCounts?.guideLeadsTotal ?? 0,
    checkoutIntent.guideLeadsCount
  );

  const filteredCheckoutAttempts = useMemo(() => {
    if (intentFilter === 'all') return checkoutIntent.recentAttempts;
    return checkoutIntent.recentAttempts.filter((a) => a.category === intentFilter);
  }, [checkoutIntent.recentAttempts, intentFilter]);

  const stats = useMemo(() => {
    const active = users.filter((u) => u.accessStatus === 'active').length;
    const pending = users.filter((u) => u.accessStatus === 'pending').length;
    const unusedCodes = codes.filter((c) => c.status === 'unused').length;
    const openTickets = tickets.filter((t) => t.status === 'nuevo').length;
    const openProblems = tickets.filter(
      (t) => t.status === 'nuevo' && t.ticketType === 'problema'
    ).length;
    const openDoubts = tickets.filter(
      (t) => t.status === 'nuevo' && (!t.ticketType || t.ticketType === 'duda')
    ).length;
    const openSuggestions = tickets.filter(
      (t) => t.status === 'nuevo' && t.ticketType === 'sugerencia'
    ).length;
    const resolvedTickets = tickets.filter((t) => t.status === 'cerrado').length;
    return {
      totalUsers: users.length,
      active,
      pending,
      unusedCodes,
      openTickets,
      openProblems,
      openDoubts,
      openSuggestions,
      resolvedTickets,
    };
  }, [users, codes, tickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const kind: TicketType =
        t.ticketType === 'sugerencia'
          ? 'sugerencia'
          : t.ticketType === 'problema'
            ? 'problema'
            : 'duda';
      if (ticketTypeFilter !== 'all' && kind !== ticketTypeFilter) return false;
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      return true;
    });
  }, [tickets, ticketTypeFilter, ticketStatusFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter !== 'all' && u.accessStatus !== userFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q)
      );
    });
  }, [users, userFilter, userSearch]);

  const excelStats = useMemo(() => {
    let entregadas = 0;
    let pendientes = 0;
    let errorEnvio = 0;
    let anuladas = 0;
    let pagadas = 0;
    for (const o of excelOrders) {
      if (o.status === 'entregada') entregadas += 1;
      else if (o.status === 'pendiente') pendientes += 1;
      else if (o.status === 'error_envio') errorEnvio += 1;
      else if (o.status === 'anulada') anuladas += 1;
      else if (o.status === 'pagada') pagadas += 1;
    }
    return {
      total: excelOrders.length,
      entregadas,
      pendientes,
      pagadas,
      errorEnvio,
      anuladas,
    };
  }, [excelOrders]);

  const filteredExcelOrders = useMemo(() => {
    const q = excelSearch.trim().toLowerCase();
    return excelOrders.filter((o) => {
      if (excelStatusFilter !== 'all' && o.status !== excelStatusFilter) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        o.licenseId.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.paymentReference ?? '').toLowerCase().includes(q)
      );
    });
  }, [excelOrders, excelSearch, excelStatusFilter]);

  const handleToggleUserStatus = async (
    target: UserProfile,
    nextAccess: AccessStatus,
    nextPayment: PaymentStatus,
    nextRole: UserRole
  ) => {
    await adminUpdateUserAccess({
      admin: adminProfile,
      targetUser: target,
      accessStatus: nextAccess,
      paymentStatus: nextPayment,
      role: nextRole,
    });
    showNotice(`Usuario ${target.email} actualizado.`);
  };

  const handleRegisterMonthlyPayment = async (target: UserProfile) => {
    const cleanTx = paymentTxDraft.trim() || undefined;
    const { nextDue, emailed } = await adminRegisterMonthlyPayment({
      admin: adminProfile,
      targetUser: target,
      transactionId: cleanTx,
    });
    if (cleanTx) setPaymentTxDraft('');
    showNotice(
      `Pago mensual ($5.990) registrado para ${target.email}. Vence: ${formatISODateSpanish(nextDue)}. ${
        emailed ? 'Comprobante enviado al correo.' : 'Comprobante disponible en su historial.'
      }`
    );
  };

  const handleRegisterAnnualPayment = async (target: UserProfile) => {
    const cleanTx = paymentTxDraft.trim() || undefined;
    const { nextDue, emailed } = await adminRegisterAnnualPayment({
      admin: adminProfile,
      targetUser: target,
      transactionId: cleanTx,
    });
    if (cleanTx) setPaymentTxDraft('');
    showNotice(
      `Pago anual ($49.990 · 12 meses) registrado para ${target.email}. Vence: ${formatISODateSpanish(nextDue)}. ${
        emailed ? 'Comprobante enviado al correo.' : 'Comprobante disponible en su historial.'
      }`
    );
  };

  const handleRegisterPersonalBudgetPayment = async (target: UserProfile) => {
    const cleanTx = paymentTxDraft.trim() || undefined;
    const priceClp =
      typeof appConfig.personalBudgetPriceClp === 'number' &&
      appConfig.personalBudgetPriceClp >= 100
        ? Math.round(appConfig.personalBudgetPriceClp)
        : 990;
    const { nextDue, emailed } = await adminRegisterPersonalBudgetPayment({
      admin: adminProfile,
      targetUser: target,
      transactionId: cleanTx,
      amountClp: priceClp,
    });
    if (cleanTx) setPaymentTxDraft('');
    showNotice(
      `Suscripción Presupuesto Personal ($${priceClp.toLocaleString('es-CL')}/mes) activada para ${target.email}. Vence: ${formatISODateSpanish(nextDue)}. ${
        emailed ? 'Comprobante enviado al correo.' : 'Comprobante disponible en su historial.'
      }`
    );
  };

  const handleCopyRenewalMessage = async (target: UserProfile) => {
    const monthlyUrl = appConfig.paymentUrl;
    const annualUrl = appConfig.annualPaymentUrl || appConfig.paymentUrl;
    const pbUrl = (appConfig.personalBudgetSubscriptionUrl || '').trim();
    const pbLine = pbUrl
      ? `\n• Presupuesto Personal (${appConfig.personalBudgetPriceLabel || '$990 / mes'}): ${pbUrl}`
      : '';
    const msg = `Hola ${target.displayName}, tu acceso en GROWy está listo para renovar. Elige tu plan y paga aquí:\n• Equilibrio Plan Mensual ($5.990 / mes): ${monthlyUrl}\n• Equilibrio Plan Anual ($49.990 / año · 12 meses): ${annualUrl}${pbLine}\nAl pagar, entra con tu cuenta Google (${target.email}) o envíanos tu comprobante para reactivar de inmediato.`;
    await navigator.clipboard.writeText(msg);
    showNotice(`Mensaje con links de pago copiado para ${target.email}.`);
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const generated = await adminCreateAccessCode({
      admin: adminProfile,
      note: codeNote.trim(),
    });
    setCodeNote('');
    showNotice(`Código ${generated} generado.`);
  };

  const handleCopyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleSuggestCouponCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setCouponCodeDraft(`GROWY${couponPercentDraft}-${suffix}`);
    setCouponError(null);
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    const clean = normalizeCouponCode(couponCodeDraft);
    if (!/^[A-Z0-9_-]{3,32}$/.test(clean)) {
      setCouponError(
        'Ingresa un código entre 3 y 32 caracteres (solo letras, números, guión o guión bajo).'
      );
      return;
    }
    setCouponSaving(true);
    try {
      const created = await adminCreateDiscountCoupon(adminProfile, {
        code: clean,
        discountPercent: couponPercentDraft,
        note: couponNoteDraft.trim() || undefined,
      });
      setCouponCodeDraft('');
      setCouponNoteDraft('');
      showNotice(`Cupón ${created.code} (${created.discountPercent}% dcto) creado y activado.`);
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : 'No pudimos crear el cupón en este momento.'
      );
    } finally {
      setCouponSaving(false);
    }
  };

  const handleToggleCouponActive = async (coupon: DiscountCoupon) => {
    setCouponBusyCode(coupon.code);
    setCouponError(null);
    try {
      await adminToggleDiscountCoupon(adminProfile, coupon.code, !coupon.active);
      showNotice(
        `Cupón ${coupon.code} ${!coupon.active ? 'activado' : 'desactivado'} correctamente.`
      );
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : 'No pudimos actualizar el estado del cupón.'
      );
    } finally {
      setCouponBusyCode(null);
    }
  };

  const handleDeleteCoupon = async (coupon: DiscountCoupon) => {
    setCouponBusyCode(coupon.code);
    setCouponError(null);
    try {
      await adminDeleteDiscountCoupon(adminProfile, coupon.code);
      showNotice(`Cupón ${coupon.code} eliminado.`);
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : 'No pudimos eliminar el cupón.'
      );
    } finally {
      setCouponBusyCode(null);
    }
  };

  const handleCopyCoupon = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCoupon(code);
    setTimeout(() => setCopiedCoupon(null), 2000);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (faqQ.trim().length < 3 || faqA.trim().length < 3) return;
    await adminSaveFaq({
      admin: adminProfile,
      id: editFaqId ?? undefined,
      question: faqQ.trim(),
      answer: faqA.trim(),
      category: faqCat,
      order: Number(faqOrder) || 1,
      published: faqPub,
    });
    setEditFaqId(null);
    setFaqQ('');
    setFaqA('');
    setFaqOrder('1');
    setFaqPub(true);
    showNotice('Pregunta frecuente guardada.');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminSaveAppConfig(adminProfile, draftConfig);
    showNotice('Configuración global y textos de la landing actualizados.');
  };

  const handleSaveExcelConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExcelConfig(true);
    try {
      await adminSaveAppConfig(adminProfile, draftConfig);
      showNotice('Configuración y textos de Equilibrio Lite Excel guardados.');
    } catch (err) {
      showNotice(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar la configuración de Equilibrio Lite Excel.'
      );
    } finally {
      setSavingExcelConfig(false);
    }
  };

  const handleResendExcelOrder = async (
    order: ExcelOrderRecord,
    confirmManualPayment = false
  ) => {
    setResendingOrderId(order.id);
    try {
      const res = await adminResendExcelOrder({
        admin: adminProfile,
        order,
        confirmManualPayment,
      });
      setConfirmManualOrderId(null);
      showNotice(res.message);
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'No se pudo enviar la planilla por correo.'
      );
    } finally {
      setResendingOrderId(null);
    }
  };

  const handleConfirmCancelExcelOrder = async (order: ExcelOrderRecord) => {
    setCancellingOrderId(order.id);
    try {
      const res = await adminCancelExcelOrder({
        admin: adminProfile,
        order,
        reason: 'Anulada manualmente desde pestaña Excel del Panel Administrador',
      });
      setConfirmCancelOrderId(null);
      showNotice(res.message);
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'No se pudo anular la orden.'
      );
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleSendTestExcelEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTestExcel(true);
    setTestExcelFeedback(null);
    try {
      const res = await adminSendTestExcelEmail({
        admin: adminProfile,
        recipientName: testExcelName,
        recipientEmail: testExcelEmail,
      });
      setTestExcelFeedback({ ok: res.ok, text: res.message });
      showNotice(res.message);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No pudimos enviar el correo de prueba.';
      setTestExcelFeedback({ ok: false, text: msg });
      showNotice(msg);
    } finally {
      setSendingTestExcel(false);
    }
  };

  const handleDownloadTestExcel = async () => {
    setDownloadingTestExcel(true);
    setTestExcelFeedback(null);
    try {
      const res = await adminDownloadTestExcelPreview({
        recipientName: testExcelName,
      });
      if (res.ok) {
        const msg = `Archivo ${res.filename} descargado correctamente con licencia GROWY-PRUEBA01.`;
        setTestExcelFeedback({ ok: true, text: msg });
        showNotice(msg);
      } else {
        const msg = res.message || 'No pudimos generar la planilla de prueba.';
        setTestExcelFeedback({ ok: false, text: msg });
        showNotice(msg);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No pudimos generar la planilla de prueba.';
      setTestExcelFeedback({ ok: false, text: msg });
      showNotice(msg);
    } finally {
      setDownloadingTestExcel(false);
    }
  };

  const handleExportExcelOrdersCsv = () => {
    const delimiter = ';';
    const headers = [
      'ID Orden',
      'Nombre',
      'Correo',
      'ID Licencia',
      'Estado',
      'Monto CLP',
      'Referencia Pago',
      'Acepto Terminos',
      'Creada',
      'Pagada',
      'Entregada',
      'Intentos Envio',
      'Ultimo Error',
    ];
    const rows: string[] = [
      headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter),
      ...filteredExcelOrders.map((o) =>
        [
          o.id,
          o.name,
          o.email,
          o.licenseId,
          o.status,
          o.amountCLP,
          o.paymentReference ?? '',
          o.termsAcceptedAt,
          formatOrderTimestamp(o.createdAt),
          formatOrderTimestamp(o.paidAt),
          formatOrderTimestamp(o.deliveredAt),
          o.deliveryAttempts ?? 0,
          o.lastError ?? '',
        ]
          .map((cell) => escapeCsvCell(cell, delimiter))
          .join(delimiter)
      ),
    ];
    const csvContent = `\uFEFF${rows.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ordenes-equilibrio-lite-excel-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice(`CSV exportado (${filteredExcelOrders.length} orden/es).`);
  };

  const handleSaveTicketReply = async (ticket: SupportTicket, status: TicketStatus) => {
    await adminUpdateSupportTicket({
      admin: adminProfile,
      ticket,
      status,
      adminReply: replyDrafts[ticket.id] ?? ticket.adminReply ?? '',
    });
    const statusLabel =
      status === 'cerrado' ? 'resuelto' : status === 'respondido' ? 'respondido' : status;
    showNotice(`Mensaje de ${ticket.email} marcado como ${statusLabel}.`);
  };

  const activeCouponsCount = useMemo(
    () => coupons.filter((c) => c.active).length,
    [coupons]
  );

  const TABS: Array<{ id: AdminSection; label: string }> = [
    { id: 'overview', label: 'Resumen' },
    { id: 'users', label: `Usuarios (${users.length})` },
    { id: 'codes', label: `Códigos (${stats.unusedCodes})` },
    { id: 'coupons', label: `Cupones (${activeCouponsCount})` },
    { id: 'faqs', label: `FAQ (${faqs.length})` },
    { id: 'config', label: 'Configuración y Landing' },
    { id: 'excel', label: `Excel (${excelOrders.length})` },
    { id: 'tickets', label: `Soporte (${stats.openTickets})` },
    { id: 'logs', label: 'Actividad' },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Panel de administración protegido en servidor</span>
          </p>
          <SectionTitle
            as="h1"
            size="md"
            title="Administración de *GROWy.*"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenPersonalBudget && (
            <button
              type="button"
              onClick={onOpenPersonalBudget}
              style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
              className="min-h-[40px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-xs hover:opacity-92 transition-opacity"
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span>Abrir Presupuesto Personal (Gratis)</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          {notice && (
            <p className="text-xs font-bold bg-[var(--pos-soft)] border border-[var(--pos-border)] text-[var(--pos-text)] px-4 py-2 rounded-full">
              {notice}
            </p>
          )}
        </div>
      </header>

      <div className="growy-tab-track">
        {TABS.map((t) => {
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              style={
                active
                  ? { backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }
                  : undefined
              }
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* RESUMEN */}
      {section === 'overview' && (
        <div className="space-y-6">
          {onOpenPersonalBudget && (
            <SolidCard className="p-5 sm:p-6 bg-[var(--sec-soft)]/55 border-[var(--sec-border)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold text-[var(--sec-text)] inline-flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span>Producto 02 · Acceso gratuito Administrador</span>
                </p>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  Presupuesto Personal para Creadores de Grandes Ideas
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Tu cuenta de administrador tiene acceso directo, completo y gratuito a todo el módulo (asistente inicial, diagnóstico, ingresos fijos/variables, gastos, deudas, ahorro, cierre mensual y PDF).
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPersonalBudget}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="min-h-[44px] px-5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-xs hover:opacity-92 transition-opacity"
              >
                <Wallet className="w-4 h-4 shrink-0" />
                <span>Abrir producto gratis</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </SolidCard>
          )}

          {/* INDICADORES REALES: REGISTROS, VISUALIZACIONES E INTENCIÓN DE COMPRA */}
          <SolidCard as="section" className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-[var(--sec-text)] shrink-0" />
                <SectionTitle
                  as="h2"
                  size="sm"
                  title="Números *reales* de tu negocio"
                  subtitle="Conteos directos desde Firestore sin datos estimados ni simulados."
                />
              </div>
              <button
                type="button"
                disabled={trafficLoading}
                onClick={() => void loadTrafficStats()}
                className="min-h-[36px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] hover:bg-[var(--bg-soft)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${trafficLoading ? 'animate-spin' : ''}`} />
                <span>{trafficLoading ? 'Actualizando...' : 'Actualizar datos'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* 1. PERSONAS REGISTRADAS */}
              <div className="rounded-[24px] p-5 bg-[var(--sec-soft)] border border-[var(--sec-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.04em] text-[var(--sec-text)]">
                    1. Personas registradas
                  </p>
                  <UserPlus className="w-4 h-4 text-[var(--sec-text)] shrink-0" />
                </div>
                <div className="flex items-baseline gap-2">
                  <p className="font-mono tabular-nums text-4xl font-extrabold text-[var(--text-primary)]">
                    {totalRegisteredReal.toLocaleString('es-CL')}
                  </p>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    cuentas totales
                  </span>
                </div>
                <div className="text-xs text-[var(--text-secondary)] space-y-1 pt-2 border-t border-[var(--sec-border)]/60">
                  <p>
                    <strong className="text-[var(--text-primary)]">
                      {registrationStats.customers}
                    </strong>{' '}
                    clientes ({registrationStats.activeCustomers} activos ·{' '}
                    <strong className="text-[var(--warn-text)]">
                      {registrationStats.pendingPaymentAccounts} sin pagar
                    </strong>
                    {registrationStats.revoked > 0
                      ? ` · ${registrationStats.revoked} suspendidos`
                      : ''}
                    ) + {registrationStats.admins} admin
                  </p>
                  <p className="font-mono tabular-nums text-[11px]">
                    Hoy: <strong>{registrationStats.registeredToday}</strong> · 7d:{' '}
                    <strong>{registrationStats.registeredLast7d}</strong> · 30d:{' '}
                    <strong>{registrationStats.registeredLast30d}</strong>
                  </p>
                  <p className="text-[11px]">
                    Dejaron correo en calculadora gratis:{' '}
                    <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                      {totalGuideLeadsReal.toLocaleString('es-CL')}
                    </strong>
                  </p>
                </div>
              </div>

              {/* 2. INGRESOS Y VISUALIZACIONES AL SITIO */}
              <div className="rounded-[24px] p-5 bg-[var(--pos-soft)] border border-[var(--pos-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.04em] text-[var(--pos-text)]">
                    2. Ingresos al sitio
                  </p>
                  <Eye className="w-4 h-4 text-[var(--pos-text)] shrink-0" />
                </div>
                <div className="flex items-baseline gap-2">
                  <p className="font-mono tabular-nums text-4xl font-extrabold text-[var(--pos-text)]">
                    {totalSiteVisitsReal.toLocaleString('es-CL')}
                  </p>
                  <span className="text-xs font-semibold text-[var(--pos-muted)]">
                    sesiones registradas
                  </span>
                </div>
                <div className="text-xs text-[var(--pos-muted)] space-y-1 pt-2 border-t border-[var(--pos-border)]/60">
                  <p className="font-mono tabular-nums">
                    Sesiones hoy: <strong className="text-[var(--text-primary)]">{funnelWindow.visitsToday}</strong> ·
                    Últ. 30 días: <strong className="text-[var(--text-primary)]">{funnelWindow.visits30d}</strong>
                  </p>
                  <p className="font-mono tabular-nums text-[11px]">
                    Vistas servidor/Firestore — Hoy:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {(effectiveTraffic?.viewsToday ?? 0).toLocaleString('es-CL')}
                    </strong>{' '}
                    · 30d:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {(effectiveTraffic?.views30d ?? 0).toLocaleString('es-CL')}
                    </strong>{' '}
                    · 90d:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {(effectiveTraffic?.views90d ?? 0).toLocaleString('es-CL')}
                    </strong>
                  </p>
                  <p className="text-[11px]">
                    En la página ahora:{' '}
                    <strong className="font-mono tabular-nums text-[var(--pos-text)]">
                      {effectiveTraffic?.activeNow ?? 0}
                    </strong>{' '}
                    ({effectiveTraffic?.persistenceMode === 'firestore' ? 'Firestore activo' : 'solo memoria servidor'})
                  </p>
                </div>
              </div>

              {/* 3. A PUNTO DE COMPRAR */}
              <div className="rounded-[24px] p-5 bg-[var(--warn-soft)] border border-[var(--warn-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.04em] text-[var(--warn-text)]">
                    3. A punto de comprar
                  </p>
                  <ShoppingBag className="w-4 h-4 text-[var(--warn-text)] shrink-0" />
                </div>
                <div className="flex items-baseline gap-2">
                  <p className="font-mono tabular-nums text-4xl font-extrabold text-[var(--warn-text)]">
                    {totalNearPurchaseFunnelReal.toLocaleString('es-CL')}
                  </p>
                  <span className="text-xs font-semibold text-[var(--warn-muted)]">
                    intentos de pago/carrito
                  </span>
                </div>
                <div className="text-xs text-[var(--warn-muted)] space-y-1 pt-2 border-t border-[var(--warn-border)]/60">
                  <p>
                    Órdenes MP abiertas sin completar:{' '}
                    <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                      {totalNearPurchaseOrdersReal}
                    </strong>{' '}
                    ({checkoutIntent.pendingOrders} pendientes · {checkoutIntent.failedOrErroredOrders} rechazadas/error)
                  </p>
                  <p>
                    Cuentas creadas sin pagar aún:{' '}
                    {checkoutIntent.pendingCheckoutUsers > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setUserFilter('pending');
                          setSection('users');
                        }}
                        className="font-mono tabular-nums font-bold text-[var(--text-primary)] underline cursor-pointer"
                      >
                        {checkoutIntent.pendingCheckoutUsers} (ver)
                      </button>
                    ) : (
                      <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                        0
                      </strong>
                    )}
                  </p>
                  <p className="text-[11px]">
                    Compras pagadas/entregadas:{' '}
                    <strong className="font-mono tabular-nums text-[var(--pos-text)]">
                      {totalCompletedOrdersReal}
                    </strong>{' '}
                    · Hoy intentos embudo: <strong className="font-mono tabular-nums">{funnelWindow.paymentToday}</strong>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-[20px] p-3.5 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Equilibrio activos</p>
                <p className="font-mono tabular-nums text-xl font-bold text-[var(--pos-text)] mt-0.5">
                  {registrationStats.activeCustomers}
                </p>
              </div>
              <div className="rounded-[20px] p-3.5 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Presupuesto Personal</p>
                <p className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-0.5">
                  {registrationStats.personalBudgetActive}{' '}
                  <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                    act. ({registrationStats.personalBudgetPending} pend.)
                  </span>
                </p>
              </div>
              <div className="rounded-[20px] p-3.5 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Códigos sin usar</p>
                <p className="font-mono tabular-nums text-xl font-bold text-[var(--text-primary)] mt-0.5">
                  {stats.unusedCodes}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSection('tickets')}
                className="text-left rounded-[20px] p-3.5 bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-[var(--accent-soft-muted)]">
                  Soporte abierto
                </p>
                <p className="font-mono tabular-nums text-xl font-bold text-[var(--accent-strong)] mt-0.5">
                  {stats.openTickets}{' '}
                  <span className="text-[11px] font-normal">
                    ({stats.openProblems} prob. · {stats.openDoubts} dudas)
                  </span>
                </p>
              </button>
            </div>
          </SolidCard>

          {/* DETALLE DE QUIÉNES ESTUVIERON A PUNTO DE COMPRAR (ÓRDENES REALES + CUENTAS PENDIENTES) */}
          <SolidCard as="section" className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-[var(--warn-text)] shrink-0" />
                <SectionTitle
                  as="h2"
                  size="sm"
                  title="Detalle de *intentos de compra* y cuentas sin pagar"
                  subtitle="Órdenes reales iniciadas en Mercado Pago (Equilibrio, Presupuesto Personal, Carrito y Excel) y cuentas verificadas pendientes."
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `Todas (${checkoutIntent.recentAttempts.length})` },
                    { id: 'near_purchase', label: `A punto de comprar (${checkoutIntent.nearPurchaseOrders})` },
                    { id: 'completed', label: `Pagadas (${checkoutIntent.completedOrders})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setIntentFilter(tab.id)}
                    style={
                      intentFilter === tab.id
                        ? { backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }
                        : undefined
                    }
                    className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                      intentFilter === tab.id
                        ? 'border-transparent'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredCheckoutAttempts.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                No hay órdenes registradas en esta categoría todavía. Cada vez que una persona inicie un pago hacia Mercado Pago (Equilibrio, Presupuesto Personal, Carrito o Excel) quedará registrada aquí con su estado real.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[20px] border border-[var(--border-hairline)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--bg-soft-alt)] border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                      <th className="py-2.5 px-3 font-bold">Fecha</th>
                      <th className="py-2.5 px-3 font-bold">Persona / Correo</th>
                      <th className="py-2.5 px-3 font-bold">Producto</th>
                      <th className="py-2.5 px-3 font-bold text-right">Monto</th>
                      <th className="py-2.5 px-3 font-bold">Estado real</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredCheckoutAttempts.slice(0, 25).map((attempt) => {
                      const badgeCls =
                        attempt.category === 'completed'
                          ? 'bg-[var(--pos-soft)] text-[var(--pos-text)] border-[var(--pos-border)]'
                          : attempt.category === 'near_purchase'
                            ? 'bg-[var(--warn-soft)] text-[var(--warn-text)] border-[var(--warn-border)]'
                            : 'bg-[var(--bg-soft-alt)] text-[var(--text-secondary)] border-[var(--border-hairline)]';
                      return (
                        <tr key={`${attempt.sourceCollection}-${attempt.id}`} className="hover:bg-[var(--bg-soft-alt)]/60">
                          <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[var(--text-secondary)]">
                            {formatOrderTimestamp(attempt.createdAtRaw)}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[var(--text-primary)]">{attempt.buyerName}</p>
                            {attempt.buyerEmail && (
                              <p className="text-[11px] text-[var(--text-secondary)]">{attempt.buyerEmail}</p>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[var(--text-primary)]">{attempt.productLabel}</p>
                            {attempt.detail && (
                              <p className="text-[11px] text-[var(--text-secondary)] truncate max-w-[220px]">
                                {attempt.detail}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[var(--text-primary)] whitespace-nowrap">
                            ${attempt.amountCLP.toLocaleString('es-CL')}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${badgeCls}`}>
                              {attempt.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SolidCard>

          {/* ESTADÍSTICAS EN VIVO Y VISUALIZACIONES HISTÓRICAS (SOLO ADMIN) */}
          <SolidCard as="section" className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Activity className="w-5 h-5 text-[var(--pos-text)] shrink-0" />
                <SectionTitle
                  as="h2"
                  size="sm"
                  title="Visitas en *tiempo real* y audiencia"
                  subtitle="Visible solo para tu cuenta de administrador · actualización cada 30 s sin cookies."
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {effectiveTraffic && (
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    {effectiveTraffic.persistenceMode === 'firestore'
                      ? 'Historial guardado en Firestore'
                      : 'Registro activo en memoria del servidor (se reinicia con cada deploy)'}
                  </span>
                )}
                <button
                  type="button"
                  disabled={trafficLoading}
                  onClick={() => void loadTrafficStats()}
                  className="min-h-[36px] px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] hover:bg-[var(--bg-soft)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${trafficLoading ? 'animate-spin' : ''}`} />
                  <span>{trafficLoading ? 'Actualizando...' : 'Actualizar'}</span>
                </button>
              </div>
            </div>

            {trafficError && !effectiveTraffic ? (
              <p className="text-xs font-semibold p-3.5 rounded-[18px] bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger-border)]">
                {trafficError}
              </p>
            ) : !effectiveTraffic ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-24 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="rounded-[22px] p-4 bg-[var(--pos-soft)] border border-[var(--pos-border)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--pos-muted)]">
                        En la página ahora
                      </p>
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-[var(--pos-text)]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[var(--pos-text)] mt-1">
                      {effectiveTraffic.activeNow.toLocaleString('es-CL')}
                    </p>
                    <p className="text-[11px] text-[var(--pos-muted)] mt-1">
                      activas últimos {effectiveTraffic.activeWindowSeconds} s
                    </p>
                  </div>

                  <div className="rounded-[22px] p-4 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Últimos 15 días
                    </p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[var(--text-primary)] mt-1">
                      {effectiveTraffic.views15d.toLocaleString('es-CL')}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                      visualizaciones de página
                    </p>
                  </div>

                  <div className="rounded-[22px] p-4 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Últimos 30 días
                    </p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[var(--text-primary)] mt-1">
                      {effectiveTraffic.views30d.toLocaleString('es-CL')}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                      visualizaciones de página
                    </p>
                  </div>

                  <div className="rounded-[22px] p-4 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      Últimos 3 meses (90 días)
                    </p>
                    <p className="font-mono tabular-nums text-3xl font-bold text-[var(--text-primary)] mt-1">
                      {effectiveTraffic.views90d.toLocaleString('es-CL')}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                      visualizaciones de página
                    </p>
                  </div>
                </div>

                {effectiveTraffic.dailySeries.length > 0 && (
                  <div className="p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-[var(--sec-text)]" />
                        <span>Visualizaciones por día (últimos 30 días)</span>
                      </span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                        Hoy:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {effectiveTraffic.viewsToday.toLocaleString('es-CL')}
                        </strong>{' '}
                        vistas
                      </span>
                    </div>

                    {(() => {
                      const maxViews = Math.max(
                        1,
                        ...effectiveTraffic.dailySeries.map((item) => item.views)
                      );
                      return (
                        <div className="space-y-1.5">
                          <div
                            className="h-24 flex items-end gap-1 pt-2"
                            role="img"
                            aria-label="Gráfico de visualizaciones diarias de los últimos 30 días"
                          >
                            {effectiveTraffic.dailySeries.map((entry, idx) => {
                              const heightPct =
                                entry.views > 0
                                  ? Math.max(12, Math.round((entry.views / maxViews) * 100))
                                  : 4;
                              const isToday = idx === effectiveTraffic.dailySeries.length - 1;
                              return (
                                <div
                                  key={entry.day}
                                  title={`${entry.day}: ${entry.views} visualizaciones`}
                                  className="flex-1 h-full flex items-end"
                                >
                                  <div
                                    className={`w-full rounded-t-sm transition-all ${
                                      isToday
                                        ? 'bg-[var(--pos-text)]'
                                        : entry.views > 0
                                          ? 'bg-[var(--accent-strong)]/80 hover:bg-[var(--accent-strong)]'
                                          : 'bg-[var(--border-hairline)]'
                                    }`}
                                    style={{ height: `${heightPct}%` }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                            <span>{effectiveTraffic.dailySeries[0]?.day}</span>
                            <span>
                              {
                                effectiveTraffic.dailySeries[
                                  Math.floor(effectiveTraffic.dailySeries.length / 2)
                                ]?.day
                              }
                            </span>
                            <span>Hoy ({effectiveTraffic.dailySeries[effectiveTraffic.dailySeries.length - 1]?.day})</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
          </SolidCard>

          <SolidCard as="section" className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-5 h-5 text-[var(--sec-text)] shrink-0" />
                <SectionTitle
                  as="h2"
                  size="sm"
                  title="Embudo de *conversión* real"
                  subtitle="Totales históricos exactos en Firestore más desglose por sesión reciente (hasta 2.000 eventos)."
                />
              </div>
              <div className="text-right font-mono tabular-nums text-xs text-[var(--text-secondary)]">
                <span className="font-bold text-[var(--text-primary)]">
                  {funnelSummary.uniqueSessions}
                </span>{' '}
                sesiones recientes ·{' '}
                <span className="font-bold text-[var(--text-primary)]">
                  {funnelSummary.totalEvents}
                </span>{' '}
                eventos cargados
              </div>
            </div>

            {funnelSummary.totalEvents === 0 && !realCounts ? (
              <p className="text-xs text-[var(--text-secondary)] p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                Aún no hay eventos registrados en el embudo. Se irán guardando cuando alguien visite
                el sitio, inicie sesión, complete el tour, haga su primer cálculo o inicie un pago.
              </p>
            ) : (
              <div className="space-y-2.5">
                {funnelSummary.steps.map((step, idx) => {
                  const exactAllTimeCount =
                    step.step === 'visit'
                      ? Math.max(realCounts?.funnelVisit ?? 0, step.count)
                      : step.step === 'login'
                        ? Math.max(realCounts?.funnelLogin ?? 0, step.count)
                        : step.step === 'onboarding'
                          ? Math.max(realCounts?.funnelOnboarding ?? 0, step.count)
                          : step.step === 'first_calculation'
                            ? Math.max(realCounts?.funnelFirstCalculation ?? 0, step.count)
                            : Math.max(realCounts?.funnelPayment ?? 0, step.count);

                  const maxAllTime = Math.max(
                    1,
                    realCounts?.funnelVisit ?? 0,
                    ...funnelSummary.steps.map((s) => s.count)
                  );
                  const widthPct = Math.max(
                    exactAllTimeCount === 0 ? 0 : 4,
                    Math.round((exactAllTimeCount / maxAllTime) * 100)
                  );
                  return (
                    <div
                      key={step.step}
                      className="p-3.5 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {idx + 1}. {step.label}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                          Total histórico:{' '}
                          <strong className="text-[var(--text-primary)]">
                            {exactAllTimeCount.toLocaleString('es-CL')}
                          </strong>{' '}
                          · Sesiones recientes:{' '}
                          <strong className="text-[var(--text-primary)]">
                            {step.uniqueSessions}
                          </strong>{' '}
                          ·{' '}
                          <span className="text-[var(--pos-text)] font-semibold">
                            {step.conversionFromVisitPct}% vs visita
                          </span>
                          {idx > 0 && ` · ${step.conversionFromPreviousPct}% paso anterior`}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent-strong)] transition-all"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SolidCard>

          <SolidCard as="section" className="p-6 space-y-3">
            <SectionTitle
              as="h2"
              size="sm"
              title="Registros *recientes*"
            />
            <div className="divide-y divide-[var(--border-hairline)]">
              {users.slice(0, 12).map((u) => (
                <div key={u.uid} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-semibold">{u.displayName}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{u.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-mono">
                      {u.role} · {u.accessStatus} · {u.paymentStatus}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] font-mono">
                      Registrado: {formatOrderTimestamp(u.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </SolidCard>
        </div>
      )}

      {/* USUARIOS */}
      {section === 'users' && (
        <SolidCard as="section" className="p-6 space-y-4">
          <div className="flex flex-col lg:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                placeholder="Buscar por nombre o correo..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="boho-input w-full !rounded-full pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="ID transacción MP (opcional)"
                value={paymentTxDraft}
                onChange={(e) => setPaymentTxDraft(e.target.value)}
                className="boho-input text-xs font-mono min-w-[210px]"
              />
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value as AccessStatus | 'all')}
                className="boho-input text-xs font-semibold"
              >
                <option value="all">Todos los estados</option>
                <option value="active">Activos</option>
                <option value="pending">Pendientes</option>
                <option value="revoked">Suspendidos</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse min-w-[880px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-3">Usuario</th>
                  <th className="py-2.5 px-3">Rol</th>
                  <th className="py-2.5 px-3">Acceso</th>
                  <th className="py-2.5 px-3">Día y Vencimiento</th>
                  <th className="py-2.5 pl-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const isPrimaryAdmin =
                    u.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                  const sub = getSubscriptionStatus(u);
                  return (
                    <tr
                      key={u.uid}
                      className="border-b border-[var(--border-hairline)] last:border-0"
                    >
                      <td className="py-3 pr-3">
                        <p className="font-semibold">
                          {u.displayName}
                          {isPrimaryAdmin && (
                            <span className="ml-2 text-[11px] font-semibold text-[var(--sec-text)]">
                              (Admin principal)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">{u.email}</p>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={u.role}
                          disabled={isPrimaryAdmin}
                          onChange={(e) =>
                            handleToggleUserStatus(
                              u,
                              u.accessStatus,
                              u.paymentStatus,
                              e.target.value as UserRole
                            )
                          }
                          className="boho-input py-1 min-h-[36px] text-xs disabled:opacity-60"
                        >
                          <option value="user">Usuario</option>
                          <option value="admin">Administrador</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={u.accessStatus}
                          disabled={isPrimaryAdmin}
                          onChange={(e) => {
                            const nextStatus = e.target.value as AccessStatus;
                            const nextPay =
                              nextStatus === 'active' && u.paymentStatus === 'unpaid'
                                ? 'manual_admin'
                                : u.paymentStatus;
                            handleToggleUserStatus(u, nextStatus, nextPay, u.role);
                          }}
                          className="boho-input py-1 min-h-[36px] text-xs disabled:opacity-60"
                        >
                          <option value="active">Activo</option>
                          <option value="pending">Pendiente</option>
                          <option value="revoked">Suspendido</option>
                        </select>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {isPrimaryAdmin || u.role === 'admin' ? (
                          <span className="text-[var(--text-secondary)]">Exento (Admin)</span>
                        ) : sub.isComplimentary ? (
                          <div className="space-y-0.5">
                            <p className="font-semibold text-[var(--pos-text)]">
                              Cliente de prueba (sin cobro)
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              {u.billingDay ? `Día elegido: ${u.billingDay}` : 'Acceso continuo'}
                            </p>
                          </div>
                        ) : sub.isAnnual ? (
                          <div className="space-y-0.5">
                            <p className="font-semibold text-[var(--sec-text)]">
                              Plan Anual (12M · $49.990)
                            </p>
                            <p
                              className={`text-[11px] font-mono ${
                                sub.isExpired
                                  ? 'text-[var(--danger-text)] font-bold'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {u.nextPaymentDueAt
                                ? `${sub.isExpired ? 'Venció' : 'Vence'}: ${formatISODateSpanish(u.nextPaymentDueAt)}`
                                : 'Sin fecha'}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <p className="font-semibold">
                              {u.billingDay ? `Mensual · Día ${u.billingDay}` : 'Mensual · Sin día'}
                            </p>
                            <p
                              className={`text-[11px] font-mono ${
                                sub.isExpired
                                  ? 'text-[var(--danger-text)] font-bold'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {u.nextPaymentDueAt
                                ? `${sub.isExpired ? 'Venció' : 'Vence'}: ${formatISODateSpanish(u.nextPaymentDueAt)}`
                                : u.paymentStatus}
                            </p>
                          </div>
                        )}
                        {!isPrimaryAdmin && u.role !== 'admin' && !sub.isComplimentary && (() => {
                          const pb = getPersonalBudgetAccessStatus(u);
                          return (
                            <p
                              className={`mt-1 text-[11px] font-medium ${
                                pb.hasAccess
                                  ? 'text-[var(--pos-text)]'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              Personal ($990):{' '}
                              {pb.hasAccess
                                ? pb.nextDueISO
                                  ? `Activo hasta ${formatISODateSpanish(pb.nextDueISO)}`
                                  : 'Activo'
                                : pb.isExpired
                                  ? 'Vencido'
                                  : 'Inactivo'}
                            </p>
                          );
                        })()}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex flex-wrap items-center gap-1.5 justify-end">
                          {!isPrimaryAdmin && u.role !== 'admin' && !sub.isComplimentary && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopyRenewalMessage(u)}
                                title="Copiar mensaje y links de cobro ($5.990/mes, $49.990/año y $990/mes)"
                                className={`min-h-[36px] px-3.5 rounded-full border text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                                  sub.isExpired
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger-border)]'
                                    : 'bg-[var(--bg-soft-alt)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                                }`}
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>{sub.isExpired ? 'Enviar cobro' : 'Link cobro'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegisterMonthlyPayment(u)}
                                className="min-h-[36px] px-3.5 rounded-full bg-[var(--pos-soft)] text-[var(--pos-text)] border border-[var(--pos-border)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                                <span>Mes $5.990</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegisterAnnualPayment(u)}
                                className="min-h-[36px] px-3.5 rounded-full bg-[var(--sec-soft)] text-[var(--sec-text)] border border-[var(--sec-border)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                                <span>Año $49.990</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegisterPersonalBudgetPayment(u)}
                                title="Activar 1 mes de Presupuesto Personal ($990 CLP)"
                                className="min-h-[36px] px-3.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)] border border-[var(--accent-soft-border)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>Personal $990</span>
                              </button>
                            </>
                          )}
                          {u.uid !== adminProfile.uid && !isPrimaryAdmin && (
                            <button
                              type="button"
                              onClick={() => adminDeleteUser(adminProfile, u)}
                              aria-label={`Eliminar cuenta de ${u.email}`}
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-full text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SolidCard>
      )}

      {/* CÓDIGOS DE ACCESO */}
      {section === 'codes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <SolidCard className="lg:col-span-4 p-6">
            <form onSubmit={handleGenerateCode} className="space-y-4">
              <SectionTitle
                as="h2"
                size="sm"
                title="Generar *código* único"
                subtitle="Crea códigos de un solo uso para entregar acceso tras pagos por transferencia o becas."
              />
              <div>
                <label className="block text-xs font-semibold mb-1">Nota interna (opcional)</label>
                <input
                  type="text"
                  placeholder="Ej. Pago transferencia Ana"
                  value={codeNote}
                  onChange={(e) => setCodeNote(e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <button
                type="submit"
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="w-full min-h-[44px] rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-92 transition-opacity"
              >
                <KeyRound className="w-4 h-4" />
                <span>Generar nuevo código</span>
              </button>
            </form>
          </SolidCard>

          <SolidCard as="section" className="lg:col-span-8 p-6 space-y-5">
            <div className="space-y-3">
              <SectionTitle
                as="h2"
                size="sm"
                title={`Listado de *códigos* de acceso (${codes.length})`}
              />
              <div className="divide-y divide-[var(--border-hairline)]">
                {codes.map((c) => {
                  return (
                    <div key={c.code} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-mono font-semibold text-sm flex flex-wrap items-center gap-2">
                          <span>{c.code}</span>
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          <span>Estado: {c.status}</span>
                          {c.note ? ` · ${c.note}` : ''}
                          {c.usedByEmail ? ` · Usado por ${c.usedByEmail}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(c.code)}
                          className="min-h-[38px] px-4 rounded-full border border-[var(--border-hairline)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-soft)]"
                        >
                          {copiedCode === c.code ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--pos-text)]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                        {c.status === 'unused' && (
                          <button
                            type="button"
                            onClick={() => adminRevokeAccessCode(adminProfile, c.code)}
                            className="min-h-[38px] px-4 rounded-full text-xs font-semibold text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            Revocar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </SolidCard>
        </div>
      )}

      {/* CUPONES DE DESCUENTO (50% Y 15%, ACTIVAR / DESACTIVAR) */}
      {section === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <SolidCard className="lg:col-span-4 p-6">
            <form onSubmit={handleCreateCoupon} className="space-y-4">
              <SectionTitle
                as="h2"
                size="sm"
                title="Crear *cupón* de descuento"
                subtitle="Configuración interna de cupones de 50% o 15% (solo visible y administrable por el administrador)."
              />

              <div>
                <span className="block text-xs font-semibold mb-1.5 text-[var(--text-primary)]">
                  Porcentaje de descuento
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {ALLOWED_COUPON_DISCOUNTS.map((pct) => {
                    const selected = couponPercentDraft === pct;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          setCouponPercentDraft(pct);
                          setCouponError(null);
                        }}
                        style={
                          selected
                            ? {
                                backgroundColor: 'var(--btn-navy-bg)',
                                color: 'var(--btn-navy-text)',
                              }
                            : undefined
                        }
                        className={`min-h-[46px] px-3 rounded-2xl border font-mono tabular-nums text-sm font-extrabold transition-colors cursor-pointer ${
                          selected
                            ? 'border-transparent shadow-xs'
                            : 'bg-[var(--bg-soft-alt)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-soft)]'
                        }`}
                      >
                        {pct}% dcto
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-[var(--text-primary)]">
                    Código del cupón
                  </label>
                  <button
                    type="button"
                    onClick={handleSuggestCouponCode}
                    className="text-[11px] font-bold text-[var(--sec-text)] hover:underline cursor-pointer"
                  >
                    Sugerir código
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  placeholder={`Ej. PYME${couponPercentDraft}`}
                  value={couponCodeDraft}
                  onChange={(e) => {
                    setCouponCodeDraft(e.target.value.toUpperCase());
                    setCouponError(null);
                  }}
                  className="boho-input w-full font-mono uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-[var(--text-primary)]">
                  Nota interna o campaña (opcional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="Ej. Lanzamiento Instagram mayo"
                  value={couponNoteDraft}
                  onChange={(e) => setCouponNoteDraft(e.target.value)}
                  className="boho-input w-full"
                />
              </div>

              {couponError && (
                <p className="text-xs font-semibold p-3 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger-text)]">
                  {couponError}
                </p>
              )}

              <button
                type="submit"
                disabled={couponSaving}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="w-full min-h-[44px] rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm hover:opacity-92 transition-opacity disabled:opacity-60"
              >
                <TicketPercent className="w-4 h-4" />
                <span>
                  {couponSaving
                    ? 'Creando cupón...'
                    : `Crear cupón ${couponPercentDraft}% activo`}
                </span>
              </button>
            </form>
          </SolidCard>

          <SolidCard as="section" className="lg:col-span-8 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle
                as="h2"
                size="sm"
                title={`Cupones configurados (${coupons.length})`}
                subtitle="Activa o desactiva cada cupón en un clic sin borrarlo. Los cupones desactivados no pueden usarse al comprar."
              />
              <span className="font-mono tabular-nums text-xs font-bold text-[var(--pos-text)]">
                Activos: {activeCouponsCount} / {coupons.length}
              </span>
            </div>

            {coupons.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                Aún no has creado cupones de descuento. Crea tu primer cupón de 50% o 15% a la
                izquierda.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {coupons.map((c) => {
                  const busy = couponBusyCode === c.code;
                  return (
                    <div
                      key={c.code}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-extrabold text-sm text-[var(--text-primary)]">
                            {c.code}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--sec-soft)] border border-[var(--sec-border)] text-[var(--sec-text)]">
                            {c.discountPercent}% dcto
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              c.active ? 'text-[var(--pos-text)]' : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {c.active ? 'Activo' : 'Desactivado'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                          Usos: {c.usageCount ?? 0}
                          {c.note ? ` · ${c.note}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyCoupon(c.code)}
                          className="min-h-[38px] px-3.5 rounded-full border border-[var(--border-hairline)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-soft)]"
                        >
                          {copiedCoupon === c.code ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--pos-text)]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleCouponActive(c)}
                          className={`min-h-[38px] px-4 rounded-full border text-xs font-bold cursor-pointer disabled:opacity-55 transition-colors ${
                            c.active
                              ? 'border-[var(--warn-border)] bg-[var(--warn-soft)] text-[var(--warn-text)] hover:opacity-90'
                              : 'border-[var(--pos-border)] bg-[var(--pos-soft)] text-[var(--pos-text)] hover:opacity-90'
                          }`}
                        >
                          {busy ? 'Guardando...' : c.active ? 'Desactivar' : 'Activar'}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteCoupon(c)}
                          aria-label={`Eliminar cupón ${c.code}`}
                          className="min-w-[38px] min-h-[38px] rounded-full text-[var(--danger-text)] hover:bg-[var(--danger-soft)] inline-flex items-center justify-center cursor-pointer disabled:opacity-55"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SolidCard>
        </div>
      )}

      {/* GESTIÓN FAQ */}
      {section === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <SolidCard className="lg:col-span-5 p-6">
            <form onSubmit={handleSaveFaq} className="space-y-4">
              <SectionTitle
                as="h2"
                size="sm"
                title={editFaqId ? 'Editar *pregunta*' : 'Nueva *pregunta* frecuente'}
              />
              <div>
                <label className="block text-xs font-semibold mb-1">Pregunta</label>
                <input
                  type="text"
                  value={faqQ}
                  onChange={(e) => setFaqQ(e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Respuesta</label>
                <textarea
                  rows={4}
                  value={faqA}
                  onChange={(e) => setFaqA(e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Categoría</label>
                  <select
                    value={faqCat}
                    onChange={(e) => setFaqCat(e.target.value as FaqCategory)}
                    className="boho-input w-full text-xs"
                  >
                    <option value="pagos">Pagos</option>
                    <option value="uso">Uso de la app</option>
                    <option value="calculos">Cálculos financieros</option>
                    <option value="cuenta">Cuenta y datos</option>
                    <option value="soporte">Soporte</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Orden</label>
                  <input
                    type="number"
                    min={1}
                    value={faqOrder}
                    onChange={(e) => setFaqOrder(e.target.value)}
                    className="boho-input w-full font-mono"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={faqPub}
                  onChange={(e) => setFaqPub(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent-strong)]"
                />
                <span>Publicada (visible en landing y ayuda)</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                  className="flex-1 min-h-[44px] rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm hover:opacity-92 transition-opacity"
                >
                  <Plus className="w-4 h-4" />
                  <span>{editFaqId ? 'Actualizar FAQ' : 'Guardar FAQ'}</span>
                </button>
                {editFaqId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditFaqId(null);
                      setFaqQ('');
                      setFaqA('');
                    }}
                    className="min-h-[44px] px-4 rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          </SolidCard>

          <SolidCard as="section" className="lg:col-span-7 p-6 space-y-3">
            <SectionTitle
              as="h2"
              size="sm"
              title="Preguntas *actuales*"
            />
            <div className="divide-y divide-[var(--border-hairline)]">
              {faqs.map((f) => (
                <div key={f.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      #{f.order} · {f.category} · {f.published ? 'Publicada' : 'Oculta'}
                    </p>
                    <p className="font-semibold text-sm mt-0.5">{f.question}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditFaqId(f.id);
                        setFaqQ(f.question);
                        setFaqA(f.answer);
                        setFaqCat(f.category);
                        setFaqOrder(String(f.order));
                        setFaqPub(f.published);
                      }}
                      aria-label={`Editar ${f.question}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[var(--bg-soft)] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => adminDeleteFaq(adminProfile, f)}
                      aria-label={`Eliminar ${f.question}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </SolidCard>
        </div>
      )}

      {/* CONFIGURACIÓN GLOBAL Y TEXTOS DE LA LANDING EDITABLES SIN CÓDIGO */}
      {section === 'config' && (
        <form onSubmit={handleSaveConfig} className="space-y-6 max-w-4xl">
          <SolidCard className="p-6 space-y-5">
            <SectionTitle
              as="h2"
              size="sm"
              title="Planes ($5.990/mes y $49.990/año), *links* de pago y contacto"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Link de pago Mensual ($5.990 / mes) · Mercado Pago
                </label>
                <input
                  type="text"
                  placeholder="https://mpago.la/1muS2bx"
                  value={draftConfig.paymentUrl}
                  onChange={(e) => setDraftConfig({ ...draftConfig, paymentUrl: e.target.value })}
                  className="boho-input w-full"
                />
                <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                  Se usa en el botón del plan mensual y en avisos de renovación.
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Link de pago Anual ($49.990 / año · 12 meses) · Mercado Pago
                </label>
                <input
                  type="text"
                  placeholder="https://mpago.la/1htV6zn"
                  value={draftConfig.annualPaymentUrl ?? 'https://mpago.la/1htV6zn'}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, annualPaymentUrl: e.target.value })
                  }
                  className="boho-input w-full"
                />
                <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                  Se usa en el plan anual de 12 meses y al vencer para renovar.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Link de Suscripción Automática Mensual · Mercado Pago
                </label>
                <input
                  type="text"
                  placeholder="https://mpago.la/2feqLfB"
                  value={draftConfig.monthlySubscriptionUrl ?? 'https://mpago.la/2feqLfB'}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, monthlySubscriptionUrl: e.target.value })
                  }
                  className="boho-input w-full"
                />
                <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                  Link del plan recurrente mensual en Mercado Pago (débito automático).
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Link de Suscripción Automática Anual · Mercado Pago
                </label>
                <input
                  type="text"
                  placeholder="https://mpago.la/2CSA14N"
                  value={draftConfig.annualSubscriptionUrl ?? 'https://mpago.la/2CSA14N'}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, annualSubscriptionUrl: e.target.value })
                  }
                  className="boho-input w-full"
                />
                <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                  Link del plan recurrente anual en Mercado Pago (débito automático cada 12 meses).
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Precio mensual mostrado</label>
                <input
                  type="text"
                  value={draftConfig.priceLabel}
                  onChange={(e) => setDraftConfig({ ...draftConfig, priceLabel: e.target.value })}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Correo de contacto</label>
                <input
                  type="email"
                  value={draftConfig.contactEmail}
                  onChange={(e) => setDraftConfig({ ...draftConfig, contactEmail: e.target.value })}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-[var(--pos-text)]" />
                <span>WhatsApp de soporte humano (opcional · +569... o https://wa.me/...)</span>
              </label>
              <input
                type="text"
                placeholder="Ej. +56912345678 o https://wa.me/56912345678"
                value={draftConfig.whatsappUrl ?? ''}
                onChange={(e) => setDraftConfig({ ...draftConfig, whatsappUrl: e.target.value })}
                className="boho-input w-full"
              />
              <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                {(() => {
                  const raw = (draftConfig.whatsappUrl ?? '').trim();
                  if (!raw) {
                    return 'Si lo dejas vacío, se mostrará el botón de correo y formulario de soporte.';
                  }
                  const normalized = sanitizeWhatsappUrl(raw);
                  return normalized
                    ? `Enlace válido listo para la landing: ${normalized}`
                    : 'Formato no reconocido. Usa un número (+569...) o un enlace https://wa.me/...';
                })()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Valor mensual CLP (para anclaje automático)
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={draftConfig.monthlyPriceClp ?? 5990}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      monthlyPriceClp: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="boho-input w-full font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Valor anual CLP (12 meses)
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={draftConfig.annualPriceClp ?? 49990}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      annualPriceClp: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="boho-input w-full font-mono tabular-nums"
                />
              </div>
              <p className="sm:col-span-2 text-xs text-[var(--pos-text)] font-medium">
                Vista previa en landing y renovación:{' '}
                <strong className="font-mono">
                  {calculatePlanComparisonFromConfig(draftConfig).anchorComparisonText}
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Nota debajo del precio</label>
              <input
                type="text"
                value={draftConfig.currencyNote}
                onChange={(e) => setDraftConfig({ ...draftConfig, currencyNote: e.target.value })}
                className="boho-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Texto de garantía / respaldo</label>
              <textarea
                rows={2}
                value={draftConfig.guaranteeText}
                onChange={(e) => setDraftConfig({ ...draftConfig, guaranteeText: e.target.value })}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Mensaje de bienvenida para cuentas pendientes
              </label>
              <textarea
                rows={2}
                value={draftConfig.welcomeMessage}
                onChange={(e) => setDraftConfig({ ...draftConfig, welcomeMessage: e.target.value })}
                className="boho-input w-full py-2"
              />
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <label className="inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.mpRecurringEnabled !== false}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, mpRecurringEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-[var(--accent-strong)]"
                />
                <span>
                  Ofrecer suscripción recurrente automática con Mercado Pago (manteniendo link manual y códigos como respaldo)
                </span>
              </label>

              <label className="inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.announcementActive}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, announcementActive: e.target.checked })
                  }
                  className="w-4 h-4 accent-[var(--accent-strong)]"
                />
                <span>Mostrar anuncio global dentro de la app</span>
              </label>
              <input
                type="text"
                placeholder="Ej. Nueva guía de costos variables disponible en Ayuda."
                value={draftConfig.announcementText}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, announcementText: e.target.value })
                }
                className="boho-input w-full"
              />
            </div>
          </SolidCard>

          {/* 0B. PRODUCTO 02: PRESUPUESTO PERSONAL ($990 CLP / MES) Y LINK DE SUSCRIPCIÓN MERCADO PAGO */}
          <SolidCard className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[var(--sec-text)]" />
                  <span>Producto 02 · Presupuesto Personal ($990 CLP / mes)</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Configura el link oficial de suscripción mensual de Mercado Pago y el valor para
                  este producto. Como administrador mantienes siempre acceso gratuito.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[var(--pos-soft)] border border-[var(--pos-border)] text-[11px] font-bold text-[var(--pos-text)]">
                Admin gratis siempre
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Link de suscripción Mercado Pago (Presupuesto Personal · $990 CLP/mes)
              </label>
              <input
                type="url"
                placeholder="https://www.mercadopago.cl/subscriptions/checkout?preapproval_plan_id=..."
                value={draftConfig.personalBudgetSubscriptionUrl ?? ''}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    personalBudgetSubscriptionUrl: e.target.value,
                  })
                }
                className="boho-input w-full font-mono text-xs"
              />
              <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                {(() => {
                  const raw = (draftConfig.personalBudgetSubscriptionUrl ?? '').trim();
                  if (!raw) {
                    return 'Pega aquí tu enlace de suscripción mensual ($990 CLP) creado en tu cuenta de Mercado Pago.';
                  }
                  return /^https?:\/\//i.test(raw)
                    ? 'Enlace válido listo para cobrar suscripción mensual de Presupuesto Personal.'
                    : 'El enlace debe comenzar con https:// o http://';
                })()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Valor mensual CLP (Presupuesto Personal)
                </label>
                <input
                  type="number"
                  min={100}
                  step="1"
                  value={draftConfig.personalBudgetPriceClp ?? 990}
                  onChange={(e) => {
                    const nextVal = Math.max(0, Number(e.target.value) || 0);
                    setDraftConfig({
                      ...draftConfig,
                      personalBudgetPriceClp: nextVal,
                      personalBudgetPriceLabel:
                        nextVal >= 100
                          ? `$${Math.round(nextVal).toLocaleString('es-CL')} / mes`
                          : draftConfig.personalBudgetPriceLabel,
                    });
                  }}
                  className="boho-input w-full font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Etiqueta visible del precio
                </label>
                <input
                  type="text"
                  placeholder="$990 / mes"
                  value={draftConfig.personalBudgetPriceLabel ?? '$990 / mes'}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      personalBudgetPriceLabel: e.target.value,
                    })
                  }
                  className="boho-input w-full"
                />
              </div>
            </div>
          </SolidCard>

          {/* 1. HERO Y 2. QUÉ ES GROWY */}
          <SolidCard className="p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              1. Hero y 2. Qué es Growy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Píldora superior del Hero</label>
                <input
                  type="text"
                  value={draftLanding.heroEyebrow}
                  onChange={(e) => updateLandingField('heroEyebrow', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Botón principal del Hero</label>
                <input
                  type="text"
                  value={draftLanding.heroPrimaryCta}
                  onChange={(e) => updateLandingField('heroPrimaryCta', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Título principal (Hero) — usa *palabra* para destacar en cursiva Fraunces
              </label>
              <input
                type="text"
                value={draftConfig.heroTitle}
                onChange={(e) => setDraftConfig({ ...draftConfig, heroTitle: e.target.value })}
                className="boho-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Subtítulo (Hero)</label>
              <textarea
                rows={2}
                value={draftConfig.heroSubtitle}
                onChange={(e) => setDraftConfig({ ...draftConfig, heroSubtitle: e.target.value })}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                3 checks verdes del Hero (una línea por check)
              </label>
              <textarea
                rows={3}
                value={draftLanding.heroChecks}
                onChange={(e) => updateLandingField('heroChecks', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <p className="text-xs font-bold text-[var(--sec-text)]">
                Tres pasos bajo el Hero (1 · 2 · 3)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={draftLanding.step1Title}
                    onChange={(e) => updateLandingField('step1Title', e.target.value)}
                    className="boho-input w-full"
                    placeholder="Paso 1 título"
                  />
                  <textarea
                    rows={2}
                    value={draftLanding.step1Desc}
                    onChange={(e) => updateLandingField('step1Desc', e.target.value)}
                    className="boho-input w-full py-2"
                    placeholder="Paso 1 descripción"
                  />
                </div>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={draftLanding.step2Title}
                    onChange={(e) => updateLandingField('step2Title', e.target.value)}
                    className="boho-input w-full"
                    placeholder="Paso 2 título"
                  />
                  <textarea
                    rows={2}
                    value={draftLanding.step2Desc}
                    onChange={(e) => updateLandingField('step2Desc', e.target.value)}
                    className="boho-input w-full py-2"
                    placeholder="Paso 2 descripción"
                  />
                </div>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={draftLanding.step3Title}
                    onChange={(e) => updateLandingField('step3Title', e.target.value)}
                    className="boho-input w-full"
                    placeholder="Paso 3 título"
                  />
                  <textarea
                    rows={2}
                    value={draftLanding.step3Desc}
                    onChange={(e) => updateLandingField('step3Desc', e.target.value)}
                    className="boho-input w-full py-2"
                    placeholder="Paso 3 descripción"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Etiqueta &ldquo;Qué es Growy&rdquo;</label>
                  <input
                    type="text"
                    value={draftLanding.whatIsEyebrow}
                    onChange={(e) => updateLandingField('whatIsEyebrow', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Título &ldquo;Qué es Growy&rdquo;</label>
                  <input
                    type="text"
                    value={draftLanding.whatIsTitle}
                    onChange={(e) => updateLandingField('whatIsTitle', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Descripción de Growy</label>
                <textarea
                  rows={3}
                  value={draftLanding.whatIsBody}
                  onChange={(e) => updateLandingField('whatIsBody', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold">Pilar 1 (Título y texto)</label>
                  <input
                    type="text"
                    value={draftLanding.whatIsPillar1Title}
                    onChange={(e) => updateLandingField('whatIsPillar1Title', e.target.value)}
                    className="boho-input w-full"
                  />
                  <textarea
                    rows={2}
                    value={draftLanding.whatIsPillar1Desc}
                    onChange={(e) => updateLandingField('whatIsPillar1Desc', e.target.value)}
                    className="boho-input w-full py-2"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-semibold">Pilar 2 (Título y texto)</label>
                  <input
                    type="text"
                    value={draftLanding.whatIsPillar2Title}
                    onChange={(e) => updateLandingField('whatIsPillar2Title', e.target.value)}
                    className="boho-input w-full"
                  />
                  <textarea
                    rows={2}
                    value={draftLanding.whatIsPillar2Desc}
                    onChange={(e) => updateLandingField('whatIsPillar2Desc', e.target.value)}
                    className="boho-input w-full py-2"
                  />
                </div>
              </div>
            </div>
          </SolidCard>

          {/* 3. SECCIÓN EDUCATIVA: PUNTO DE EQUILIBRIO */}
          <SolidCard className="p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              3. Sección educativa: ¿Qué es el punto de equilibrio?
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Antetítulo</label>
                <input
                  type="text"
                  value={draftLanding.breakevenEyebrow}
                  onChange={(e) => updateLandingField('breakevenEyebrow', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Título principal</label>
                <input
                  type="text"
                  value={draftLanding.breakevenTitle}
                  onChange={(e) => updateLandingField('breakevenTitle', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Definición simple</label>
              <textarea
                rows={2}
                value={draftLanding.breakevenDefinition}
                onChange={(e) => updateLandingField('breakevenDefinition', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Título importancia</label>
                <input
                  type="text"
                  value={draftLanding.breakevenImportanceTitle}
                  onChange={(e) => updateLandingField('breakevenImportanceTitle', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Título 3 números</label>
                <input
                  type="text"
                  value={draftLanding.breakevenPillarsTitle}
                  onChange={(e) => updateLandingField('breakevenPillarsTitle', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Por qué es importante (una línea por punto)
              </label>
              <textarea
                rows={4}
                value={draftLanding.breakevenImportancePoints}
                onChange={(e) => updateLandingField('breakevenImportancePoints', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">Número 1 (Fijos)</label>
                <input
                  type="text"
                  value={draftLanding.breakevenFixedTitle}
                  onChange={(e) => updateLandingField('breakevenFixedTitle', e.target.value)}
                  className="boho-input w-full"
                />
                <textarea
                  rows={2}
                  value={draftLanding.breakevenFixedDesc}
                  onChange={(e) => updateLandingField('breakevenFixedDesc', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">Número 2 (Variables)</label>
                <input
                  type="text"
                  value={draftLanding.breakevenVariableTitle}
                  onChange={(e) => updateLandingField('breakevenVariableTitle', e.target.value)}
                  className="boho-input w-full"
                />
                <textarea
                  rows={2}
                  value={draftLanding.breakevenVariableDesc}
                  onChange={(e) => updateLandingField('breakevenVariableDesc', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">Número 3 (Precio)</label>
                <input
                  type="text"
                  value={draftLanding.breakevenPriceTitle}
                  onChange={(e) => updateLandingField('breakevenPriceTitle', e.target.value)}
                  className="boho-input w-full"
                />
                <textarea
                  rows={2}
                  value={draftLanding.breakevenPriceDesc}
                  onChange={(e) => updateLandingField('breakevenPriceDesc', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Título del ejemplo visual</label>
              <input
                type="text"
                value={draftLanding.breakevenExampleTitle}
                onChange={(e) => updateLandingField('breakevenExampleTitle', e.target.value)}
                className="boho-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Texto del ejemplo visual</label>
              <textarea
                rows={3}
                value={draftLanding.breakevenExampleBody}
                onChange={(e) => updateLandingField('breakevenExampleBody', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">De la realidad a la proyección</label>
              <textarea
                rows={2}
                value={draftLanding.breakevenRealityToProjection}
                onChange={(e) => updateLandingField('breakevenRealityToProjection', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Frase de cierre / Franja oscura</label>
              <input
                type="text"
                value={draftLanding.breakevenClosingQuote}
                onChange={(e) => updateLandingField('breakevenClosingQuote', e.target.value)}
                className="boho-input w-full"
              />
            </div>
          </SolidCard>

          {/* 4. PRODUCTO EQUILIBRIO Y 5. PRÓXIMAMENTE */}
          <SolidCard className="p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              4. Producto Equilibrio y 5. Próximamente
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Antetítulo Equilibrio</label>
                <input
                  type="text"
                  value={draftLanding.equilibrioEyebrow}
                  onChange={(e) => updateLandingField('equilibrioEyebrow', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Nombre del producto</label>
                <input
                  type="text"
                  value={draftLanding.equilibrioTitle}
                  onChange={(e) => updateLandingField('equilibrioTitle', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Descripción de Equilibrio</label>
              <textarea
                rows={2}
                value={draftLanding.equilibrioSubtitle}
                onChange={(e) => updateLandingField('equilibrioSubtitle', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Lista de qué permite hacer (una línea por punto)
              </label>
              <textarea
                rows={5}
                value={draftLanding.equilibrioFeatures}
                onChange={(e) => updateLandingField('equilibrioFeatures', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Texto botón comprar</label>
                <input
                  type="text"
                  value={draftLanding.equilibrioCtaLabel}
                  onChange={(e) => updateLandingField('equilibrioCtaLabel', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Nota de confianza post-pago</label>
                <input
                  type="text"
                  value={draftLanding.equilibrioTrustNote}
                  onChange={(e) => updateLandingField('equilibrioTrustNote', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Antetítulo Próximamente</label>
                  <input
                    type="text"
                    value={draftLanding.upcomingEyebrow}
                    onChange={(e) => updateLandingField('upcomingEyebrow', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Título Próximamente</label>
                  <input
                    type="text"
                    value={draftLanding.upcomingTitle}
                    onChange={(e) => updateLandingField('upcomingTitle', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Texto Próximamente</label>
                <textarea
                  rows={2}
                  value={draftLanding.upcomingSubtitle}
                  onChange={(e) => updateLandingField('upcomingSubtitle', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
            </div>
          </SolidCard>

          {/* 4B. DOLORES DEL CLIENTE, COMPARACIÓN COTIDIANA, PRIVACIDAD Y SOPORTE HUMANO */}
          <SolidCard className="p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              4B. Dolores reales, comparación de precio, privacidad y soporte humano
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Antetítulo dolores reales</label>
                <input
                  type="text"
                  value={draftLanding.painEyebrow}
                  onChange={(e) => updateLandingField('painEyebrow', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Título dolores reales</label>
                <input
                  type="text"
                  value={draftLanding.painTitle}
                  onChange={(e) => updateLandingField('painTitle', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Lista de dolores cotidianos (una línea por tarjeta)
              </label>
              <textarea
                rows={4}
                value={draftLanding.painPoints}
                onChange={(e) => updateLandingField('painPoints', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Comparación cotidiana del precio (junto a los planes)
              </label>
              <input
                type="text"
                value={draftLanding.priceComparisonText}
                onChange={(e) => updateLandingField('priceComparisonText', e.target.value)}
                className="boho-input w-full"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-hairline)]">
              <div className="space-y-2">
                <label className="block text-xs font-semibold">Título bloque privacidad</label>
                <input
                  type="text"
                  value={draftLanding.privacyTitle}
                  onChange={(e) => updateLandingField('privacyTitle', e.target.value)}
                  className="boho-input w-full"
                />
                <label className="block text-xs font-semibold">Texto bloque privacidad</label>
                <textarea
                  rows={3}
                  value={draftLanding.privacyBody}
                  onChange={(e) => updateLandingField('privacyBody', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-semibold">Título soporte humano</label>
                <input
                  type="text"
                  value={draftLanding.supportHumanTitle}
                  onChange={(e) => updateLandingField('supportHumanTitle', e.target.value)}
                  className="boho-input w-full"
                />
                <label className="block text-xs font-semibold">Texto soporte humano</label>
                <textarea
                  rows={3}
                  value={draftLanding.supportHumanBody}
                  onChange={(e) => updateLandingField('supportHumanBody', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
            </div>
          </SolidCard>

          {/* 4C. TESTIMONIOS Y CASOS REALES (CON PERMISO DEL CLIENTE) */}
          <SolidCard className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Quote className="w-5 h-5 text-[var(--accent-strong)]" />
                  <span>4C. Testimonios y casos reales ({draftTestimonials.length}/8)</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Solo se publican en la landing si marcas la casilla{' '}
                  <strong>«Tengo permiso del cliente»</strong>. Si no hay testimonios con permiso,
                  la sección no se muestra.
                </p>
              </div>
              <button
                type="button"
                disabled={draftTestimonials.length >= 8}
                onClick={handleAddTestimonial}
                className="min-h-[40px] px-4 rounded-full bg-[var(--sec-soft)] text-[var(--sec-text)] border border-[var(--sec-border)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar testimonio</span>
              </button>
            </div>

            {draftTestimonials.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                No hay testimonios cargados. La sección de testimonios permanecerá oculta en la
                landing hasta que agregues al menos uno con permiso del cliente.
              </p>
            ) : (
              <div className="space-y-4">
                {draftTestimonials.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Caso #{idx + 1}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            item.permissionGranted
                              ? 'bg-[var(--pos-soft)] text-[var(--pos-text)]'
                              : 'bg-[var(--warn-soft)] text-[var(--warn-text)]'
                          }`}
                        >
                          {item.permissionGranted
                            ? 'Publicado en landing'
                            : 'Oculto (sin permiso)'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveTestimonial(item.id)}
                        aria-label={`Eliminar testimonio ${idx + 1}`}
                        className="min-h-[34px] px-3 rounded-xl text-xs font-semibold text-[var(--danger-text)] hover:bg-[var(--danger-soft)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Nombre del emprendedor/a
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Camila Rojas"
                          value={item.name}
                          onChange={(e) =>
                            handleUpdateTestimonial(item.id, 'name', e.target.value)
                          }
                          className="boho-input w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Nombre de la pyme / rubro
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Pastelería Canela"
                          value={item.businessName}
                          onChange={(e) =>
                            handleUpdateTestimonial(item.id, 'businessName', e.target.value)
                          }
                          className="boho-input w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">
                          Ciudad / comuna (opcional)
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. Valdivia"
                          value={item.city ?? ''}
                          onChange={(e) =>
                            handleUpdateTestimonial(item.id, 'city', e.target.value)
                          }
                          className="boho-input w-full"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Logro concreto destacado (opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. Ajustó 3 precios y subió su margen en 18%"
                        value={item.resultHighlight ?? ''}
                        onChange={(e) =>
                          handleUpdateTestimonial(item.id, 'resultHighlight', e.target.value)
                        }
                        className="boho-input w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Testimonio en palabras del cliente
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Ej. Por fin supe cuántas tortas tenía que vender al mes antes de empezar a ganar..."
                        value={item.quote}
                        onChange={(e) =>
                          handleUpdateTestimonial(item.id, 'quote', e.target.value)
                        }
                        className="boho-input w-full py-2"
                      />
                    </div>

                    <label className="inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={item.permissionGranted}
                        onChange={(e) =>
                          handleUpdateTestimonial(
                            item.id,
                            'permissionGranted',
                            e.target.checked
                          )
                        }
                        className="w-4 h-4 accent-[var(--pos-text)]"
                      />
                      <UserCheck className="w-4 h-4 text-[var(--pos-text)] shrink-0" />
                      <span>
                        Tengo permiso explícito del cliente para publicar este testimonio en la
                        portada
                      </span>
                    </label>
                  </div>
                ))}
              </div>
            )}
          </SolidCard>

          {/* 6. QUIÉN ESTÁ DETRÁS Y 8. CIERRE CTA */}
          <SolidCard className="p-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
              6. Quién está detrás de Growy y 8. Cierre CTA
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Antetítulo sección creador</label>
                <input
                  type="text"
                  value={draftLanding.creatorEyebrow}
                  onChange={(e) => updateLandingField('creatorEyebrow', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Nombre del creador</label>
                <input
                  type="text"
                  value={draftLanding.creatorName}
                  onChange={(e) => updateLandingField('creatorName', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Título de la sección</label>
                <input
                  type="text"
                  value={draftLanding.creatorTitle}
                  onChange={(e) => updateLandingField('creatorTitle', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Rol / especialidad</label>
                <input
                  type="text"
                  value={draftLanding.creatorRole}
                  onChange={(e) => updateLandingField('creatorRole', e.target.value)}
                  className="boho-input w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Botón franja oscura</label>
              <input
                type="text"
                value={draftLanding.creatorQuoteCta}
                onChange={(e) => updateLandingField('creatorQuoteCta', e.target.value)}
                className="boho-input w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Biografía del creador (separa párrafos con una línea en blanco)
              </label>
              <textarea
                rows={5}
                value={draftLanding.creatorBio}
                onChange={(e) => updateLandingField('creatorBio', e.target.value)}
                className="boho-input w-full py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Nota final del creador</label>
              <input
                type="text"
                value={draftLanding.creatorClosingNote}
                onChange={(e) => updateLandingField('creatorClosingNote', e.target.value)}
                className="boho-input w-full"
              />
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Título cierre CTA</label>
                  <input
                    type="text"
                    value={draftLanding.closingTitle}
                    onChange={(e) => updateLandingField('closingTitle', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Botón cierre CTA</label>
                  <input
                    type="text"
                    value={draftLanding.closingCtaLabel}
                    onChange={(e) => updateLandingField('closingCtaLabel', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Subtítulo cierre CTA</label>
                <textarea
                  rows={2}
                  value={draftLanding.closingSubtitle}
                  onChange={(e) => updateLandingField('closingSubtitle', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>
            </div>
          </SolidCard>

          <button
            type="submit"
            style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
            className="min-h-[46px] px-7 rounded-full text-sm font-bold cursor-pointer shadow-sm hover:opacity-92 transition-opacity"
          >
            Guardar toda la configuración y textos de la landing
          </button>
        </form>
      )}

      {/* EQUILIBRIO LITE EXCEL: ÓRDENES, REENVÍO, ANULACIÓN, CSV Y CONFIGURACIÓN */}
      {section === 'excel' && (
        <section className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-[24px] p-4 bg-[var(--sec-soft)] border border-[var(--sec-border)]">
              <p className="text-xs font-semibold text-[var(--sec-muted)]">Total órdenes</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)] mt-1">
                {excelStats.total}
              </p>
            </div>
            <div className="rounded-[24px] p-4 bg-[var(--pos-soft)] border border-[var(--pos-border)]">
              <p className="text-xs font-semibold text-[var(--pos-muted)]">Entregadas</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--pos-text)] mt-1">
                {excelStats.entregadas}
              </p>
            </div>
            <div className="rounded-[24px] p-4 bg-[var(--warn-soft)] border border-[var(--warn-border)]">
              <p className="text-xs font-semibold text-[var(--warn-muted)]">Pendientes</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--warn-text)] mt-1">
                {excelStats.pendientes + excelStats.pagadas}
              </p>
            </div>
            <div className="rounded-[24px] p-4 bg-[var(--danger-soft)] border border-[var(--danger-border)]">
              <p className="text-xs font-semibold text-[var(--danger-muted)]">Error de envío</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--danger-text)] mt-1">
                {excelStats.errorEnvio}
              </p>
            </div>
            <div className="rounded-[24px] p-4 bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">Anuladas</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[var(--text-primary)] mt-1">
                {excelStats.anuladas}
              </p>
            </div>
          </div>

          <SolidCard className="p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <Mail className="w-5 h-5 text-[var(--accent-strong)] mt-0.5 shrink-0" />
              <SectionTitle
                as="h2"
                size="sm"
                title="Prueba rápida de envío y archivo · *Equilibrio Lite Excel*"
                subtitle="Envía una copia real por correo con licencia de prueba (GROWY-PRUEBA01) sin pasar por Mercado Pago ni crear órdenes en la tabla, o descarga el .xlsx personalizado directo."
              />
            </div>

            <form
              onSubmit={handleSendTestExcelEmail}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold mb-1 text-[var(--text-primary)]">
                  Nombre en la licencia de prueba
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={testExcelName}
                  onChange={(e) => setTestExcelName(e.target.value)}
                  placeholder="Tu nombre o negocio"
                  className="boho-input w-full"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold mb-1 text-[var(--text-primary)]">
                  Correo destino
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={testExcelEmail}
                  onChange={(e) => setTestExcelEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                  className="boho-input w-full"
                />
              </div>
              <div className="md:col-span-4 flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={sendingTestExcel || downloadingTestExcel}
                  style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                  className="min-h-[44px] px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 flex-1 whitespace-nowrap"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>{sendingTestExcel ? 'Enviando prueba...' : 'Enviar Excel al correo'}</span>
                </button>
                <button
                  type="button"
                  disabled={sendingTestExcel || downloadingTestExcel}
                  onClick={handleDownloadTestExcel}
                  className="min-h-[44px] px-4 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] hover:bg-[var(--bg-soft)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{downloadingTestExcel ? 'Generando...' : 'Descargar .xlsx'}</span>
                </button>
              </div>
            </form>

            {testExcelFeedback && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs font-medium border flex items-start gap-2 ${
                  testExcelFeedback.ok
                    ? 'bg-[var(--pos-soft)] text-[var(--pos-text)] border-[var(--pos-border)]'
                    : 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger-border)]'
                }`}
              >
                {testExcelFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{testExcelFeedback.text}</span>
              </div>
            )}
          </SolidCard>

          <SolidCard className="p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[var(--accent-strong)] mt-0.5 shrink-0" />
                <SectionTitle
                  as="h2"
                  size="sm"
                  title="Órdenes de *Equilibrio Lite Excel*"
                  subtitle="Cada compra confirmada genera un ID único (GROWY-XXXXXXXX) y envía la planilla personalizada por correo."
                />
              </div>

              <button
                type="button"
                onClick={handleExportExcelOrdersCsv}
                disabled={filteredExcelOrders.length === 0}
                className="min-h-[42px] px-4 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] hover:bg-[var(--bg-soft)] disabled:opacity-50 text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Exportar CSV ({filteredExcelOrders.length})</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Buscar por nombre, correo o ID de licencia (GROWY-...)..."
                  value={excelSearch}
                  onChange={(e) => setExcelSearch(e.target.value)}
                  className="boho-input w-full !rounded-full pl-10"
                />
              </div>
              <select
                value={excelStatusFilter}
                onChange={(e) => setExcelStatusFilter(e.target.value as ExcelOrderStatus | 'all')}
                aria-label="Filtrar órdenes Excel por estado"
                className="boho-input text-xs font-semibold min-w-[200px]"
              >
                <option value="all">Todos los estados ({excelOrders.length})</option>
                <option value="entregada">Entregadas ({excelStats.entregadas})</option>
                <option value="pagada">Pagadas ({excelStats.pagadas})</option>
                <option value="pendiente">Pendientes ({excelStats.pendientes})</option>
                <option value="error_envio">Error de envío ({excelStats.errorEnvio})</option>
                <option value="anulada">Anuladas ({excelStats.anuladas})</option>
              </select>
            </div>

            {filteredExcelOrders.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)] p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)]">
                No hay órdenes registradas que coincidan con el filtro actual.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse min-w-[920px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                      <th className="py-2.5 pr-3">Comprador y licencia</th>
                      <th className="py-2.5 px-3">Estado</th>
                      <th className="py-2.5 px-3">Pago</th>
                      <th className="py-2.5 px-3">Fechas y envíos</th>
                      <th className="py-2.5 pl-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredExcelOrders.map((order) => {
                      const canResend =
                        order.status !== 'pendiente' && order.status !== 'anulada';
                      const canCancel = order.status !== 'anulada';
                      const statusStyle =
                        order.status === 'entregada'
                          ? 'bg-[var(--pos-soft)] text-[var(--pos-text)] border-[var(--pos-border)]'
                          : order.status === 'error_envio'
                            ? 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger-border)]'
                            : order.status === 'pagada'
                              ? 'bg-[var(--sec-soft)] text-[var(--sec-text)] border-[var(--sec-border)]'
                              : order.status === 'anulada'
                                ? 'bg-[var(--bg-soft-alt)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                                : 'bg-[var(--warn-soft)] text-[var(--warn-text)] border-[var(--warn-border)]';

                      const statusText =
                        order.status === 'entregada'
                          ? 'Entregada'
                          : order.status === 'error_envio'
                            ? 'Error envío'
                            : order.status === 'pagada'
                              ? 'Pagada'
                              : order.status === 'anulada'
                                ? 'Anulada'
                                : 'Pendiente';

                      return (
                        <tr key={order.id} className="align-top">
                          <td className="py-3.5 pr-3 space-y-1">
                            <p className="font-semibold text-[var(--text-primary)]">{order.name}</p>
                            <p className="text-xs text-[var(--text-secondary)]">{order.email}</p>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] text-[var(--text-primary)]">
                                {order.licenseId}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                {order.id}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 space-y-1.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${statusStyle}`}
                            >
                              {statusText}
                            </span>
                            {order.lastError && (
                              <p className="text-[11px] text-[var(--danger-text)] max-w-[230px] leading-snug flex items-start gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{order.lastError}</span>
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-3 font-mono text-xs space-y-1">
                            <p className="font-bold text-[var(--text-primary)]">
                              ${Math.round(order.amountCLP || 0).toLocaleString('es-CL')} CLP
                            </p>
                            <p className="text-[var(--text-secondary)]">
                              Ref: {order.paymentReference || 'Sin ref. aún'}
                            </p>
                          </td>

                          <td className="py-3.5 px-3 text-xs text-[var(--text-secondary)] space-y-0.5">
                            <p>Creada: {formatOrderTimestamp(order.createdAt)}</p>
                            <p>Pagada: {formatOrderTimestamp(order.paidAt)}</p>
                            <p>Entregada: {formatOrderTimestamp(order.deliveredAt)}</p>
                            <p className="font-mono text-[11px]">
                              Intentos envío: {order.deliveryAttempts ?? 0}
                            </p>
                          </td>

                          <td className="py-3.5 pl-3 text-right">
                            <div className="flex flex-wrap justify-end gap-2">
                              {canResend && (
                                <button
                                  type="button"
                                  disabled={resendingOrderId === order.id}
                                  title="Generar/reenviar planilla personalizada al correo del comprador"
                                  onClick={() => handleResendExcelOrder(order, false)}
                                  className="min-h-[38px] px-3.5 rounded-full bg-[var(--sec-soft)] text-[var(--sec-text)] border border-[var(--sec-border)] disabled:opacity-45 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 ${
                                      resendingOrderId === order.id ? 'animate-spin' : ''
                                    }`}
                                  />
                                  <span>
                                    {resendingOrderId === order.id ? 'Enviando...' : 'Reenviar'}
                                  </span>
                                </button>
                              )}

                              {order.status === 'pendiente' && confirmManualOrderId !== order.id && (
                                <button
                                  type="button"
                                  disabled={resendingOrderId === order.id}
                                  title="Úsalo si el comprador pagó por el link directo y quieres enviarle su Excel ahora"
                                  onClick={() => setConfirmManualOrderId(order.id)}
                                  className="min-h-[38px] px-3.5 rounded-full bg-[var(--pos-soft)] text-[var(--pos-text)] border border-[var(--pos-border)] disabled:opacity-45 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Confirmar pago y enviar</span>
                                </button>
                              )}

                              {order.status === 'pendiente' && confirmManualOrderId === order.id && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={resendingOrderId === order.id}
                                    onClick={() => handleResendExcelOrder(order, true)}
                                    className="min-h-[38px] px-3 rounded-full bg-[var(--pos-text)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    {resendingOrderId === order.id
                                      ? 'Enviando...'
                                      : 'Confirmar y enviar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmManualOrderId(null)}
                                    className="min-h-[38px] px-3 rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}

                              {canCancel && confirmCancelOrderId !== order.id && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelOrderId(order.id)}
                                  className="min-h-[38px] px-3.5 rounded-full bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger-border)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Anular</span>
                                </button>
                              )}

                              {canCancel && confirmCancelOrderId === order.id && (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={cancellingOrderId === order.id}
                                    onClick={() => handleConfirmCancelExcelOrder(order)}
                                    className="min-h-[38px] px-3 rounded-full bg-[var(--danger-text)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    {cancellingOrderId === order.id
                                      ? 'Anulando...'
                                      : 'Confirmar anular'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelOrderId(null)}
                                    className="min-h-[38px] px-3 rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SolidCard>

          <form onSubmit={handleSaveExcelConfig} className="space-y-6">
            <SolidCard className="p-6 space-y-5">
              <SectionTitle
                as="h2"
                size="sm"
                title="Configuración comercial y textos de *Equilibrio Lite Excel*"
                subtitle="Edita el nombre, precio, visibilidad y textos de la sección sin tocar el código ni el flujo de Equilibrio."
              />

              <label className="flex items-center gap-3 p-4 rounded-[20px] bg-[var(--bg-soft-alt)] border border-[var(--border-hairline)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftConfig.excelActive !== false}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, excelActive: e.target.checked })
                  }
                  className="w-4 h-4 accent-[var(--accent-strong)]"
                />
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Mostrar sección Equilibrio Lite Excel en la landing
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Si lo desmarcas, la sección pública y el botón de compra se ocultan automáticamente.
                  </p>
                </div>
              </label>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Nombre del producto (`excelProductName`)
                  </label>
                  <input
                    type="text"
                    value={draftConfig.excelProductName ?? 'Equilibrio Lite Excel'}
                    onChange={(e) =>
                      setDraftConfig({ ...draftConfig, excelProductName: e.target.value })
                    }
                    className="boho-input w-full"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Etiqueta de precio (`excelPriceLabel`)
                  </label>
                  <input
                    type="text"
                    value={draftConfig.excelPriceLabel ?? '$4.990 CLP · Pago único'}
                    onChange={(e) =>
                      setDraftConfig({ ...draftConfig, excelPriceLabel: e.target.value })
                    }
                    className="boho-input w-full"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Monto CLP (`excelPriceAmount`)
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={10000000}
                    step={10}
                    value={draftConfig.excelPriceAmount ?? 4990}
                    onChange={(e) =>
                      setDraftConfig({
                        ...draftConfig,
                        excelPriceAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="boho-input w-full font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Link Mercado Pago respaldo (`excelPaymentUrl`)
                  </label>
                  <input
                    type="url"
                    placeholder="https://mpago.la/2QPhp4N"
                    value={draftConfig.excelPaymentUrl ?? 'https://mpago.la/2QPhp4N'}
                    onChange={(e) =>
                      setDraftConfig({ ...draftConfig, excelPaymentUrl: e.target.value })
                    }
                    className="boho-input w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-hairline)]">
                <div>
                  <label className="block text-xs font-semibold mb-1">Antetítulo sección</label>
                  <input
                    type="text"
                    value={draftLanding.excelEyebrow}
                    onChange={(e) => updateLandingField('excelEyebrow', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Título principal sección</label>
                  <input
                    type="text"
                    value={draftLanding.excelTitle}
                    onChange={(e) => updateLandingField('excelTitle', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Descripción / Qué es</label>
                <textarea
                  rows={2}
                  value={draftLanding.excelSubtitle}
                  onChange={(e) => updateLandingField('excelSubtitle', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Para quién es</label>
                <textarea
                  rows={2}
                  value={draftLanding.excelAudienceText}
                  onChange={(e) => updateLandingField('excelAudienceText', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Aviso visible de no reemplazo (tarjeta, checkout y guía)
                </label>
                <textarea
                  rows={3}
                  value={draftLanding.excelNonReplacementNotice}
                  onChange={(e) =>
                    updateLandingField('excelNonReplacementNotice', e.target.value)
                  }
                  className="boho-input w-full py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Mensaje central puente</label>
                <input
                  type="text"
                  value={draftLanding.excelBridgeQuote}
                  onChange={(e) => updateLandingField('excelBridgeQuote', e.target.value)}
                  className="boho-input w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Qué incluye (una hoja o beneficio por línea)
                </label>
                <textarea
                  rows={5}
                  value={draftLanding.excelIncludesList}
                  onChange={(e) => updateLandingField('excelIncludesList', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Texto botón compra</label>
                  <input
                    type="text"
                    value={draftLanding.excelCtaLabel}
                    onChange={(e) => updateLandingField('excelCtaLabel', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Texto enlace secundario</label>
                  <input
                    type="text"
                    value={draftLanding.excelSecondaryLabel}
                    onChange={(e) => updateLandingField('excelSecondaryLabel', e.target.value)}
                    className="boho-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Aviso tributario referencial
                </label>
                <textarea
                  rows={2}
                  value={draftLanding.excelTaxDisclaimer}
                  onChange={(e) => updateLandingField('excelTaxDisclaimer', e.target.value)}
                  className="boho-input w-full py-2"
                />
              </div>

              <button
                type="submit"
                disabled={savingExcelConfig}
                style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
                className="min-h-[46px] px-7 rounded-full text-sm font-bold cursor-pointer shadow-sm hover:opacity-92 transition-opacity disabled:opacity-60"
              >
                {savingExcelConfig
                  ? 'Guardando...'
                  : 'Guardar configuración de Equilibrio Lite Excel'}
              </button>
            </SolidCard>
          </form>
        </section>
      )}

      {/* BANDEJA DE SOPORTE (DUDAS Y SUGERENCIAS) */}
      {section === 'tickets' && (
        <section className="space-y-4">
          <SolidCard className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <SectionTitle
                as="h2"
                size="sm"
                title={`Bandeja de *dudas* y sugerencias (${BOOTSTRAPPED_ADMIN_EMAIL})`}
                subtitle="Recibe, responde y resuelve consultas o sugerencias enviadas desde la app y la landing."
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'problema', 'duda', 'sugerencia'] as const).map((kind) => {
                const active = ticketTypeFilter === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setTicketTypeFilter(kind)}
                    style={
                      active
                        ? { backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }
                        : undefined
                    }
                    className={`min-h-[38px] px-4 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'border-transparent shadow-xs'
                        : 'bg-[var(--bg-soft-alt)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {kind === 'all'
                      ? `Todos (${tickets.length})`
                      : kind === 'problema'
                        ? 'Problemas'
                        : kind === 'duda'
                          ? 'Dudas'
                          : 'Sugerencias'}
                  </button>
                );
              })}

              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value as TicketStatus | 'all')}
                aria-label="Filtrar por estado"
                className="boho-input py-1.5 min-h-[38px] text-xs font-semibold !rounded-full"
              >
                <option value="all">Todos los estados</option>
                <option value="nuevo">Pendientes ({stats.openTickets})</option>
                <option value="respondido">Respondidos</option>
                <option value="cerrado">Resueltos ({stats.resolvedTickets})</option>
              </select>
            </div>
          </SolidCard>

          {filteredTickets.length === 0 ? (
            <SolidCard className="p-6 text-sm text-[var(--text-secondary)]">
              No hay dudas, problemas ni sugerencias con el filtro seleccionado.
            </SolidCard>
          ) : (
            filteredTickets.map((t) => {
              const kindLabel =
                t.ticketType === 'sugerencia'
                  ? 'Sugerencia'
                  : t.ticketType === 'problema'
                    ? 'Problema'
                    : 'Duda';
              const statusLabel =
                t.status === 'cerrado'
                  ? 'Resuelto'
                  : t.status === 'respondido'
                    ? 'Respondido'
                    : 'Pendiente';
              const draftText = replyDrafts[t.id] ?? t.adminReply ?? '';
              const mailtoHref = `mailto:${encodeURIComponent(t.email)}?subject=${encodeURIComponent(
                `Re: [GROWy · ${kindLabel}] ${t.subject}`
              )}&body=${encodeURIComponent(
                `Hola ${t.name},\n\n${draftText || 'Gracias por escribirnos a GROWy.'}\n\nSaludos,\nGROWy Soporte (${BOOTSTRAPPED_ADMIN_EMAIL})`
              )}`;
              const matchedUser = users.find(
                (u) =>
                  u.uid === t.userId ||
                  u.email.trim().toLowerCase() === t.email.trim().toLowerCase()
              );

              return (
                <SolidCard key={t.id} className="p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-base text-[var(--text-primary)]">
                        <span className="text-xs font-bold text-[var(--accent-strong)] mr-2">
                          [{kindLabel}]
                        </span>
                        {t.subject}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {t.name} · {t.email}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        t.status === 'cerrado'
                          ? 'text-[var(--pos-text)]'
                          : t.status === 'respondido'
                            ? 'text-[var(--sec-text)]'
                            : 'text-[var(--warn-text)]'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--text-primary)]">{t.message}</p>

                  {t.attachments && t.attachments.length > 0 && (
                    <div className="pt-1 space-y-2">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        Documentos adjuntos ({t.attachments.length}):
                      </p>
                      <div className="flex flex-wrap gap-3">
                        {t.attachments.map((att, idx) => (
                          <div
                            key={`${t.id}-att-${idx}`}
                            className="p-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-soft-alt)] space-y-2 max-w-[220px]"
                          >
                            {att.mimeType.startsWith('image/') && (
                              <a
                                href={att.dataUrl}
                                download={att.name}
                                className="block overflow-hidden rounded-xl border border-[var(--border-hairline)]"
                              >
                                <img
                                  src={att.dataUrl}
                                  alt={att.name}
                                  className="w-full max-h-36 object-cover"
                                />
                              </a>
                            )}
                            <a
                              href={att.dataUrl}
                              download={att.name}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-strong)] hover:underline break-all"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>{att.name}</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-col lg:flex-row gap-3">
                    <input
                      type="text"
                      placeholder="Escribir respuesta o resolución para el usuario..."
                      value={draftText}
                      onChange={(e) =>
                        setReplyDrafts({ ...replyDrafts, [t.id]: e.target.value })
                      }
                      className="boho-input flex-1"
                    />
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {matchedUser && matchedUser.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleRegisterMonthlyPayment(matchedUser)}
                          className="min-h-[44px] px-4 rounded-full bg-[var(--sec-soft)] text-[var(--sec-text)] border border-[var(--sec-border)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CalendarCheck className="w-3.5 h-3.5" />
                          <span>Activar / Renovar mes</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSaveTicketReply(t, 'respondido')}
                        style={{
                          backgroundColor: 'var(--btn-navy-bg)',
                          color: 'var(--btn-navy-text)',
                        }}
                        className="min-h-[44px] px-5 rounded-full text-xs font-bold cursor-pointer hover:opacity-92 transition-opacity"
                      >
                        Responder
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveTicketReply(t, 'cerrado')}
                        className="min-h-[44px] px-4 rounded-full bg-[var(--pos-soft)] text-[var(--pos-text)] border border-[var(--pos-border)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Resolver</span>
                      </button>
                      <a
                        href={mailtoHref}
                        className="min-h-[44px] px-4 rounded-full border border-[var(--border-hairline)] hover:bg-[var(--bg-soft)] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Responder por correo</span>
                      </a>
                    </div>
                  </div>
                </SolidCard>
              );
            })
          )}
        </section>
      )}

      {/* REGISTRO DE ACTIVIDAD ADMINISTRATIVA */}
      {section === 'logs' && (
        <SolidCard as="section" className="p-6 space-y-4">
          <SectionTitle
            as="h2"
            size="sm"
            title="Registro de *actividad* administrativa"
          />
          {logs.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              Aún no hay acciones registradas.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {logs.map((log) => (
                <div key={log.id} className="py-3 flex flex-wrap justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold">{log.action}</span> ·{' '}
                    <span className="font-mono">{log.target}</span>
                    <p className="text-[var(--text-secondary)] mt-0.5">{log.details}</p>
                  </div>
                  <span className="text-[var(--text-secondary)]">{log.adminEmail}</span>
                </div>
              ))}
            </div>
          )}
        </SolidCard>
      )}
    </div>
  );
};
