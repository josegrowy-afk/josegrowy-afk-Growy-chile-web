import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  FileText,
  HelpCircle,
  LayoutGrid,
  Lock,
  Mail,
  Paperclip,
  Play,
  PlayCircle,
  Quote,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BLOG_POSTS, type BlogPost } from '../data/blogArticles';
import {
  formatCatalogClp,
  GROWY_PRODUCTS,
  PRECIO_ANUAL_EQUILIBRIO,
  PRECIO_LITE_EXCEL,
  type GrowyProductId,
} from '../data/productsCatalog';
import {
  createSupportTicket,
  DEFAULT_LANDING_CONTENT,
  trackFunnelStepOncePerSession,
  verifyCartPaymentReturn,
  verifyExcelPaymentReturn,
} from '../firebase/services';
import { savePublicBreakEvenDraft } from '../finance/phase1Insights';
import {
  buildFaqJsonLd,
  filterApprovedTestimonials,
  sanitizeWhatsappUrl,
} from '../finance/phase4Marketing';
import type {
  AppConfig,
  FaqCategory,
  FaqItem,
  TicketAttachment,
  TicketType,
} from '../types/finance';
import {
  formatAttachmentSize,
  MAX_SUPPORT_ATTACHMENTS,
  processSupportAttachments,
} from '../utils/attachments';
import { BreakEvenExampleChart } from './BreakEvenExampleChart';
import {
  BackdropBlobs,
  ChipLink,
  EditorialText,
  FloatingNav,
  GlassCard,
  HeroBanner,
  SectionTitle,
  SolidCard,
  type FloatingNavItem,
  type HeroBannerChip,
} from './design-system';
import {
  CraftClosingDarkQuote,
  CraftEquilibrioDarkShowcase,
  CraftEthnicCornerAccent,
  CraftHeroSpecimenCard,
  CraftMeanderFretBand,
  CraftPatternDivider,
  CraftPatternQuote,
  CraftStampBadge,
} from './CraftPatterns';
import {
  DoodleSparkleMotif,
  DoodleSproutMotif,
  EquilibrioProductIcon,
  GrowyLogoMark,
} from './GrowyMotifs';
import {
  GROWY_GUIDE_MESSAGES,
  GrowyGuideBubble,
  GrowyMascot,
} from './GrowyMascot';
import { InstallAppGuideSection } from './InstallAppGuideSection';
import {
  GROWY_EASE,
  ScrollReveal,
  StaggerItem,
  StaggerSection,
} from './MotionPrimitives';
import { PublicBreakEvenCalculator } from './PublicBreakEvenCalculator';
import {
  ExcelReturnStatusBanner,
  type ExcelReturnStatus,
} from './EquilibrioLiteExcelSection';
import { useCart } from './CartContext';
import { CartButton } from './CartDrawer';

interface LandingPageProps {
  config: AppConfig;
  faqs: FaqItem[];
  isDark: boolean;
  isSignedIn: boolean;
  onToggleTheme: () => void;
  onLoginClick: () => void;
  authLoading: boolean;
  authError: string | null;
  onOpenProductsPage: (focusProductId?: GrowyProductId) => void;
  initialSectionHash?: string | null;
  onClearInitialSectionHash?: () => void;
}

const FAQ_CAT_LABELS: Record<FaqCategory | 'all', string> = {
  all: 'Todas',
  uso: 'Uso y alcance',
  calculos: 'Punto de equilibrio',
  pagos: 'Pago y acceso',
  cuenta: 'Cuenta',
  soporte: 'Soporte',
};

function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Prepara el titular del Hero para `EditorialText`, destacando en cursiva
 * el texto entre asteriscos o la palabra "sueña" si aún no tiene asteriscos.
 */
function formatHeroHeadlineForEditorial(title: string): string {
  if (/\*[^*]+\*/.test(title)) {
    return title;
  }
  const suenaIndex = title.toLowerCase().indexOf('sueña');
  if (suenaIndex !== -1) {
    const before = title.slice(0, suenaIndex);
    const word = title.slice(suenaIndex, suenaIndex + 5);
    const after = title.slice(suenaIndex + 5);
    return `${before}*${word}*${after}`;
  }
  return title;
}

/**
 * Destaca "bases firmes" en Fraunces cursiva dentro del titular de cierre sin alterar el texto.
 */
function formatClosingHeadlineForEditorial(title: string): string {
  if (/\*[^*]+\*/.test(title)) {
    return title;
  }
  const idx = title.toLowerCase().indexOf('bases firmes');
  if (idx !== -1) {
    const before = title.slice(0, idx);
    const phrase = title.slice(idx, idx + 12);
    const after = title.slice(idx + 12);
    return `${before}*${phrase}*${after}`;
  }
  return title;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  config,
  faqs,
  isDark,
  isSignedIn,
  onToggleTheme,
  onLoginClick,
  authLoading,
  authError,
  onOpenProductsPage,
  initialSectionHash,
  onClearInitialSectionHash,
}) => {
  const lc = useMemo(
    () => ({
      ...DEFAULT_LANDING_CONTENT,
      ...(config.landingContent ?? {}),
    }),
    [config.landingContent]
  );

  useEffect(() => {
    if (!initialSectionHash) return;
    const id = initialSectionHash.replace(/^#/, '');
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      onClearInitialSectionHash?.();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [initialSectionHash, onClearInitialSectionHash]);

  // FAQ state
  const [faqQuery, setFaqQuery] = useState('');
  const [faqCat, setFaqCat] = useState<FaqCategory | 'all'>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(faqs[0]?.id ?? null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  // Novedades Próximamente (correo opcional)
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifySending, setNotifySending] = useState(false);
  const [notifyFeedback, setNotifyFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Formulario de contacto
  const [contactType, setContactType] = useState<TicketType>('duda');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactAttachments, setContactAttachments] = useState<TicketAttachment[]>([]);
  const [contactAttachError, setContactAttachError] = useState<string | null>(null);
  const contactFileRef = useRef<HTMLInputElement | null>(null);
  const [contactSending, setContactSending] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Video educativo "Aprende con nosotros"
  const learnVideoRef = useRef<HTMLVideoElement | null>(null);
  const [learnVideoStarted, setLearnVideoStarted] = useState(false);

  // Modales legales y lector de guías (Blog)
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | 'excel_license' | null>(null);
  const [selectedBlogPost, setSelectedBlogPost] = useState<BlogPost | null>(null);
  const [excelReturnStatus, setExcelReturnStatus] = useState<ExcelReturnStatus | null>(null);
  const { clearCart } = useCart();

  const heroChecks = useMemo(() => splitLines(lc.heroChecks), [lc.heroChecks]);
  const painPointsList = useMemo(() => splitLines(lc.painPoints), [lc.painPoints]);

  const approvedTestimonials = useMemo(
    () => filterApprovedTestimonials(config.testimonials),
    [config.testimonials]
  );

  const whatsappHref = useMemo(
    () => sanitizeWhatsappUrl(config.whatsappUrl),
    [config.whatsappUrl]
  );

  const importancePoints = useMemo(
    () => splitLines(lc.breakevenImportancePoints),
    [lc.breakevenImportancePoints]
  );

  const creatorParagraphs = useMemo(() => splitParagraphs(lc.creatorBio), [lc.creatorBio]);

  // 4.5 Analítica mínima de embudo: registrar visita una vez por sesión sin PII ni cookies
  useEffect(() => {
    trackFunnelStepOncePerSession('visit', { source: 'landing' });
  }, []);

  // Verificación al volver de Mercado Pago por compra única de Equilibrio Lite Excel (?excel_order=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('excel_order');
    if (!orderId) return;

    const paymentId = params.get('payment_id') || params.get('collection_id') || undefined;
    const mpStatus = params.get('status') || params.get('collection_status') || undefined;

    setExcelReturnStatus({
      loading: true,
      message: 'Consultando confirmación en Mercado Pago y preparando tu planilla personalizada...',
    });

    verifyExcelPaymentReturn({ orderId, paymentId, status: mpStatus })
      .then((res) => {
        setExcelReturnStatus({
          loading: false,
          ok: res.ok && res.delivered,
          status: res.status,
          licenseId: res.licenseId,
          message: res.message,
        });
      })
      .catch(() => {
        setExcelReturnStatus({
          loading: false,
          ok: false,
          message:
            'No pudimos confirmar tu pago en este segundo. Si ya pagaste, revisa tu correo o escríbenos a jose.growy@gmail.com.',
        });
      })
      .finally(() => {
        window.history.replaceState({}, document.title, window.location.pathname);
      });
  }, []);

  // Verificación al volver de Mercado Pago tras compra desde Carrito sin login (ej. solo Equilibrio Lite Excel)
  useEffect(() => {
    if (isSignedIn) return;
    const params = new URLSearchParams(window.location.search);
    const cartOrderId = params.get('cart_order');
    if (!cartOrderId) return;

    const paymentId = params.get('payment_id') || params.get('collection_id') || undefined;

    setExcelReturnStatus({
      loading: true,
      message: 'Confirmando el pago de tu carrito con Mercado Pago...',
    });

    verifyCartPaymentReturn({ orderId: cartOrderId, paymentId })
      .then((res) => {
        if (res.ok) {
          clearCart();
        }
        setExcelReturnStatus({
          loading: false,
          ok: res.ok && (res.excelDelivered || !res.hasExcel),
          status: res.status,
          licenseId: res.licenseId,
          message: res.message,
        });
      })
      .catch(() => {
        setExcelReturnStatus({
          loading: false,
          ok: false,
          message:
            'No pudimos confirmar tu pago en este momento. Si ya pagaste, revisa tu correo o escríbenos desde Contacto.',
        });
      })
      .finally(() => {
        window.history.replaceState({}, document.title, window.location.pathname);
      });
  }, [isSignedIn, clearCart]);

  // 4.4 SEO dinámico: FAQPage JSON-LD construido únicamente desde FAQs publicadas
  useEffect(() => {
    const schema = buildFaqJsonLd(faqs);
    const scriptId = 'growy-faq-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (!schema) {
      if (scriptEl) scriptEl.remove();
      return;
    }

    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(schema);

    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return faqs.filter((item) => {
      if (faqCat !== 'all' && item.category !== faqCat) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q)
      );
    });
  }, [faqs, faqCat, faqQuery]);

  const handleNotifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = notifyEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setNotifyFeedback({ type: 'err', text: 'Ingresa un correo electrónico válido.' });
      return;
    }
    setNotifySending(true);
    setNotifyFeedback(null);
    try {
      await createSupportTicket({
        userId: 'guest',
        name: 'Lista de novedades Growy',
        email: clean,
        subject: 'Aviso de próximos productos de Growy',
        message: `El visitante ${clean} dejó su correo en la sección Próximamente para recibir novedades de nuevas herramientas de Growy.`,
        ticketType: 'sugerencia',
      });
      setNotifyEmail('');
      setNotifyFeedback({
        type: 'ok',
        text: 'Gracias. Te avisaremos por correo cuando sumemos nuevas herramientas a Growy.',
      });
    } catch {
      setNotifyFeedback({
        type: 'err',
        text: 'No pudimos registrar tu correo ahora. Intenta nuevamente en unos segundos.',
      });
    } finally {
      setNotifySending(false);
    }
  };

  const handleContactFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setContactAttachError(null);
    try {
      const processed = await processSupportAttachments(files, contactAttachments.length);
      setContactAttachments((prev) =>
        [...prev, ...processed].slice(0, MAX_SUPPORT_ATTACHMENTS)
      );
    } catch (err) {
      setContactAttachError(
        err instanceof Error ? err.message : 'No se pudo adjuntar el documento.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (contactName.trim().length < 2) {
      setContactFeedback({ type: 'err', text: 'Ingresa tu nombre.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setContactFeedback({ type: 'err', text: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (contactSubject.trim().length < 3 || contactMsg.trim().length < 5) {
      setContactFeedback({
        type: 'err',
        text: 'Escribe un asunto y un mensaje de al menos 5 caracteres.',
      });
      return;
    }

    setContactSending(true);
    setContactFeedback(null);
    try {
      await createSupportTicket({
        userId: 'guest',
        name: contactName.trim(),
        email: contactEmail.trim(),
        subject: contactSubject.trim(),
        message: contactMsg.trim(),
        ticketType: contactType,
        attachments: contactAttachments,
      });
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMsg('');
      setContactAttachments([]);
      setContactAttachError(null);
      setContactFeedback({
        type: 'ok',
        text: `Mensaje enviado a ${config.contactEmail}. Te responderemos a la brevedad.`,
      });
    } catch {
      setContactFeedback({
        type: 'err',
        text: 'No se pudo enviar el mensaje. Intenta nuevamente en unos segundos.',
      });
    } finally {
      setContactSending(false);
    }
  };

  const navItems: FloatingNavItem[] = useMemo(
    () => [
      {
        id: 'plataforma',
        label: 'Inicio',
        shortLabel: 'Inicio',
        href: '#que-es-growy',
        icon: <Sparkles className="w-4 h-4" />,
      },
      {
        id: 'productos',
        label: 'Productos',
        shortLabel: 'Productos',
        icon: <LayoutGrid className="w-4 h-4" />,
        onClick: () => onOpenProductsPage(),
      },
      {
        id: 'cimientos',
        label: 'Punto de equilibrio',
        shortLabel: 'Cimientos',
        href: '#punto-de-equilibrio',
        icon: <Calculator className="w-4 h-4" />,
      },
      {
        id: 'creador',
        label: 'Quién soy',
        shortLabel: 'Quién soy',
        href: '#creador',
      },
      {
        id: 'guias',
        label: 'Guías',
        shortLabel: 'Guías',
        href: '#guias',
        icon: <BookOpen className="w-4 h-4" />,
      },
      {
        id: 'faq',
        label: 'Preguntas',
        shortLabel: 'Dudas',
        href: '#faq',
        icon: <HelpCircle className="w-4 h-4" />,
      },
    ],
    [onOpenProductsPage]
  );

  // Ítems del dock móvil (Inicio, Productos, [Centro Productos], Cimientos, Dudas)
  const mobileDockItems = useMemo(
    () => [navItems[0], navItems[1], navItems[2], navItems[5]],
    [navItems]
  );

  const heroChips: HeroBannerChip[] = useMemo(
    () => [
      {
        id: 'productos',
        label: 'Ver *Productos*',
        onClick: () => onOpenProductsPage(),
        variant: 'navy',
      },
      {
        id: 'cimientos',
        label: 'Calculadoras *gratis*',
        href: '#punto-de-equilibrio',
        variant: 'cream',
      },
      {
        id: 'aprende',
        label: 'Video *1 min*',
        href: '#aprende-con-nosotros',
        variant: 'lilac',
      },
    ],
    [onOpenProductsPage]
  );

  return (
    <div id="inicio" className="relative min-h-screen flex flex-col">
      <BackdropBlobs />

      {/* NAVEGACIÓN FLOTANTE EN PÍLDORA (escritorio superior + dock móvil inferior con ítem único Productos) */}
      <FloatingNav
        items={navItems}
        mobileItems={mobileDockItems}
        logoHref="#inicio"
        isDark={isDark}
        onToggleTheme={onToggleTheme}
        extraRightSlot={<CartButton />}
        mobileExtraRightSlot={<CartButton compact />}
        primaryAction={{
          label: isSignedIn ? 'Ir a mi cuenta' : authLoading ? 'Conectando...' : 'Entrar',
          onClick: authLoading ? undefined : onLoginClick,
        }}
        onCenterMobileClick={() => onOpenProductsPage()}
        centerMobileLabel="Ver Productos"
        className="relative z-40"
      />

      <main className="relative z-10 flex-1">
        {/* 1. RECUADRO DEL HERO CON RESPLANDOR LUMINOSO, SOMBRA PROFUNDA Y MASCOTA OFICIAL */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-7 pb-6 space-y-6">
          <div className="growy-ambient-halo">
            <div className="growy-glass growy-glass-lg relative z-10 overflow-hidden px-6 sm:px-10 py-3 sm:py-4">
              <CraftEthnicCornerAccent variant="kambiru" opacity={0.055} />
              <div className="relative z-10">
                <HeroBanner
                  eyebrow={lc.heroEyebrow}
                  headline={formatHeroHeadlineForEditorial(config.heroTitle)}
                  headlineSize="landing"
                  subtitle={config.heroSubtitle}
                  chips={heroChips}
                  bottomSlot={
                    <div className="space-y-3">
                      {authError && (
                        <p className="text-xs font-semibold text-[var(--danger-text)] bg-[var(--danger-soft)] border border-[var(--ink-border)] px-4 py-2.5 rounded-2xl max-w-lg">
                          {authError}
                        </p>
                      )}

                      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
                        {heroChecks.map((checkLabel) => (
                          <li
                            key={checkLabel}
                            className="inline-flex items-center gap-2 text-xs sm:text-[13px] font-medium"
                            style={{ color: 'var(--hero-sub-ink)' }}
                          >
                            <span className="w-4 h-4 rounded-full bg-[#FAE4B0] border border-[rgba(23,19,15,0.55)] inline-flex items-center justify-center shrink-0">
                              <Check
                                className="w-2.5 h-2.5 text-[#17130F]"
                                strokeWidth={2.8}
                              />
                            </span>
                            <span>{checkLabel}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  }
                  rightSlot={
                    <motion.div
                      initial={{ opacity: 0, y: 14, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.5, delay: 0.08, ease: GROWY_EASE }}
                      className="w-full flex items-center justify-center"
                    >
                      <CraftHeroSpecimenCard />
                    </motion.div>
                  }
                />
              </div>
            </div>
          </div>

          {excelReturnStatus && (
            <ExcelReturnStatusBanner
              returnStatus={excelReturnStatus}
              onDismissReturnStatus={() => setExcelReturnStatus(null)}
            />
          )}
        </section>

        {/* Cenefa xilográfica Kambiru debajo del Hero */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-5">
          <CraftMeanderFretBand variant="kambiru" />
        </div>

        {/* Guía rápida: cómo usar esta página en 30 segundos */}
        <section
          aria-label="Cómo usar Growy"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-4"
        >
          <GlassCard floatingGlow className="p-4 sm:px-7 sm:py-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="shrink-0">
                <p className="growy-eyebrow-serif text-sm uppercase text-[var(--editorial-crimson)]">
                  ¿Primera vez aquí?
                </p>
                <p className="font-display text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                  Cómo aprovechar esta página
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 lg:pl-6">
                <a
                  href="#punto-de-equilibrio"
                  className="group flex items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--bg-soft-alt)] transition-colors"
                >
                  <span className="w-6 h-6 rounded-full bg-[#F9DFB0] border border-[var(--ink-border)] font-mono text-[11px] font-bold text-[#18131D] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--editorial-crimson)] transition-colors">
                      Calcula gratis sin cuenta
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      Prueba cuánto vender para cubrir costos abajo.
                    </p>
                  </div>
                </a>

                <a
                  href="#herramientas-resumen"
                  className="group flex items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--bg-soft-alt)] transition-colors"
                >
                  <span className="w-6 h-6 rounded-full bg-[#F4D8E2] border border-[var(--ink-border)] font-mono text-[11px] font-bold text-[#18131D] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--editorial-crimson)] transition-colors">
                      Elige App o Excel
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      Negocio en web, planilla local o sueldo dueño.
                    </p>
                  </div>
                </a>

                <button
                  type="button"
                  onClick={() => onOpenProductsPage()}
                  className="group flex items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--bg-soft-alt)] transition-colors text-left cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-[#C6B1F8] border border-[var(--ink-border)] font-mono text-[11px] font-bold text-[#18131D] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[var(--editorial-crimson)] transition-colors">
                      Compara y activa al tiro
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                      Paga seguro en CLP con Mercado Pago.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Globo guía de llegada cercano al acceso de la calculadora */}
            <GrowyGuideBubble
              message={GROWY_GUIDE_MESSAGES.arrival}
              actionLabel="Probar calculadora"
              actionHref="#punto-de-equilibrio"
              tone="cream"
              showMascot={false}
              className="mt-4"
            />
          </GlassCard>
        </section>

        {/* Accesos resumidos a los 3 productos en el orden exacto -> llevan a la página Productos */}
        <section
          id="herramientas-resumen"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 scroll-mt-24"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                Herramientas Growy en CLP
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
                Tres herramientas diseñadas para tu pyme y tus finanzas personales
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenProductsPage()}
              className="min-h-[40px] px-5 rounded-full border border-[var(--ink-border)] bg-[var(--bg-surface)] hover:bg-[#F2B632] text-[11px] font-extrabold tracking-[0.04em] uppercase text-[var(--text-primary)] hover:text-[#17130F] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-all hover:-translate-y-0.5 shadow-xs"
            >
              <span>Comparar las 3 en Productos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Banner promocional: Equilibrio incluye gratis Presupuesto Personal */}
          <div className="p-4 sm:px-6 sm:py-4 rounded-[22px] bg-[var(--pos-soft)] border border-[var(--pos-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--pos-border)] flex items-center justify-center shrink-0">
                <Check className="w-4 h-4 text-[var(--pos-text)]" strokeWidth={2.7} />
              </span>
              <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
                <strong className="text-[var(--pos-text)]">Beneficio incluido:</strong> Al adquirir{' '}
                <strong>Equilibrio</strong> (plan mensual o anual), obtienes{' '}
                <strong className="text-[var(--pos-text)]">GRATIS</strong> el producto{' '}
                <strong>Presupuesto Personal para Creadores de Grandes Ideas</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenProductsPage('equilibrio')}
              className="min-h-[36px] px-4 rounded-full bg-[var(--bg-surface)] border border-[var(--pos-border)] text-xs font-extrabold text-[var(--pos-text)] hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              Ver Equilibrio
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch pt-2">
            {GROWY_PRODUCTS.map((product, idx) => {
              const isCenterFeatured = idx === 1;
              const summaryPrice =
                product.id === 'equilibrio'
                  ? formatCatalogClp(product.monthlyPriceClp ?? 5990)
                  : product.id === 'equilibrio-lite-excel'
                    ? formatCatalogClp(PRECIO_LITE_EXCEL)
                    : formatCatalogClp(product.monthlyPriceClp ?? 990);

              const effectiveAnnualPrice =
                typeof config.annualPriceClp === 'number' && config.annualPriceClp > 0
                  ? config.annualPriceClp
                  : PRECIO_ANUAL_EQUILIBRIO;
              const summaryUnit =
                product.id === 'equilibrio'
                  ? `/ mes${
                      effectiveAnnualPrice > 0
                        ? ` · ${formatCatalogClp(effectiveAnnualPrice)} / año`
                        : ''
                    }`
                  : product.id === 'equilibrio-lite-excel'
                    ? 'pago único'
                    : '/ mes';

              const stampVariant =
                product.id === 'equilibrio'
                  ? 'spiral-gold'
                  : product.id === 'equilibrio-lite-excel'
                    ? 'hand-pink'
                    : 'fret-lilac';

              const cornerMotif =
                product.id === 'equilibrio'
                  ? 'kambiru'
                  : product.id === 'equilibrio-lite-excel'
                    ? 'spiralHand'
                    : 'fanBrush';

              return (
                <div
                  key={product.id}
                  className={`${
                    isCenterFeatured ? 'growy-burgundy-halo md:-translate-y-3' : 'growy-ambient-halo'
                  } h-full transition-transform duration-200`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProductsPage(product.id)}
                    className={`relative z-10 w-full growy-dashboard-float boho-card-hover overflow-hidden !rounded-[28px] p-6 flex flex-col justify-between gap-5 text-left cursor-pointer group h-full ${
                      isCenterFeatured
                        ? '!border-[#7A1F2B]/40 dark:!border-[#F4B4C8]/40 !shadow-[0_28px_56px_-16px_rgba(122,31,43,0.34),0_12px_26px_-10px_rgba(23,19,15,0.2),inset_0_1px_0_rgba(255,255,255,0.96)]'
                        : ''
                    }`}
                  >
                    <CraftEthnicCornerAccent
                      variant={cornerMotif}
                      opacity={0.08}
                      className="absolute top-0 right-0 w-36 h-24"
                    />

                    <div className="relative z-10 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <span className="growy-eyebrow-serif text-xs sm:text-sm uppercase text-[var(--editorial-crimson)] pt-1">
                          {product.formatLabel} · {product.paymentTypeLabel}
                        </span>
                        <CraftStampBadge variant={stampVariant} />
                      </div>

                      <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                        {product.name}
                      </h3>

                      <p className="text-xs sm:text-[13px] text-[var(--text-primary)] font-medium leading-relaxed">
                        {product.oneLineDescription}
                      </p>

                      {product.id === 'equilibrio' ? (
                        <div className="p-2.5 rounded-xl bg-[var(--pos-soft)] border border-[var(--pos-border)] text-[11px] font-bold text-[var(--pos-text)] leading-snug">
                          Incluye GRATIS Presupuesto Personal para Creadores de Grandes Ideas (mensual o anual).
                        </div>
                      ) : product.id === 'presupuesto-personal' ? (
                        <div className="p-2.5 rounded-xl bg-[var(--sec-soft)] border border-[var(--sec-border)] text-[11px] font-semibold text-[var(--sec-text)] leading-snug">
                          También incluido GRATIS si adquieres Equilibrio (mensual o anual).
                        </div>
                      ) : null}

                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        <strong className="text-[var(--text-primary)]">Ideal para:</strong>{' '}
                        {product.idealFor}
                      </p>
                    </div>

                    <div className="relative z-10 pt-4 border-t border-dashed border-[var(--border-hairline)] flex items-baseline justify-between gap-2 flex-wrap">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-display tabular-nums text-2xl sm:text-[1.65rem] font-extrabold text-[var(--text-primary)] leading-none">
                          {summaryPrice}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          {summaryUnit}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--editorial-crimson)] underline underline-offset-4 group-hover:translate-x-0.5 transition-transform shrink-0">
                        <span>Ver detalle</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. TRES PASOS DE CÓMO FUNCIONA EN PANEL OSCURO OBSIDIANA + VENTANA EQUILIBRIO */}
        <section id="como-funciona" className="relative py-6 sm:py-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24">
          <ScrollReveal>
            <CraftEquilibrioDarkShowcase
              steps={[
                { title: lc.step1Title, desc: lc.step1Desc },
                { title: lc.step2Title, desc: lc.step2Desc },
                { title: lc.step3Title, desc: lc.step3Desc },
              ]}
            />
          </ScrollReveal>
        </section>

        {/* Cinta ikat tejida divisoria */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
          <CraftPatternDivider variant="ikatWeave" />
        </div>

        {/* 2B. APRENDE CON NOSOTROS (Video explicativo en la parte inicial) */}
        <section
          id="aprende-con-nosotros"
          className="py-10 sm:py-14 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24"
        >
          <ScrollReveal>
            <GlassCard
              radius="lg"
              floatingGlow
              className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
            >
              {/* Texto introductorio */}
              <div className="lg:col-span-5 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2.5 min-w-0">
                    <span className="inline-flex items-center gap-2 growy-eyebrow-serif text-[15px] uppercase text-[var(--editorial-crimson)]">
                      <PlayCircle className="w-4 h-4 shrink-0" />
                      <span>Aprende con nosotros</span>
                    </span>

                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight text-balance">
                      <EditorialText text="¿Qué es el punto de equilibrio? *En un minuto.*" />
                    </h2>
                  </div>

                  {/* Mascota oficial acompañando el video educativo de 1 minuto */}
                  <GrowyMascot
                    pose="gafas"
                    size="sm"
                    alt="Mascota de GROWy con gafas redondas lista para explicar en un minuto"
                  />
                </div>

                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Si recién estás conociendo Growy, parte por aquí. Te explicamos de forma simple y
                  visual cómo saber cuánto debes vender para no perder dinero y empezar a ganar.
                </p>

                <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--text-primary)]">
                  {[
                    'El momento exacto en que tus ventas cubren tus costos',
                    'Solo 3 números: costos fijos, variables y precio',
                    'Ejemplo práctico paso a paso con velas artesanales',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#DFF2E6] border border-[var(--ink-border)] flex items-center justify-center shrink-0 mt-0.5">
                        <Check className="w-3 h-3 text-[#205C3F]" strokeWidth={2.7} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <ChipLink
                    variant="white"
                    label="Probar ejemplo"
                    href="#punto-de-equilibrio"
                  />
                  <button
                    type="button"
                    onClick={() => onOpenProductsPage()}
                    style={{
                      backgroundColor: 'var(--btn-navy-bg)',
                      color: 'var(--btn-navy-text)',
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] transition-transform hover:-translate-y-0.5 whitespace-nowrap cursor-pointer shadow-xs"
                  >
                    <span>Ver Productos</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Reproductor del video */}
              <div className="lg:col-span-7">
                <div className="relative aspect-video rounded-[22px] overflow-hidden bg-[#18131D] border border-[var(--ink-border)] shadow-lg">
                  <video
                    ref={learnVideoRef}
                    src="/assets/aistudio/Video_Project_47975f9c.mp4"
                    controls
                    playsInline
                    preload="metadata"
                    onPlay={() => setLearnVideoStarted(true)}
                    aria-label="Aprende con nosotros: video de Growy explicando qué es el punto de equilibrio"
                    className="w-full h-full object-contain block"
                  >
                    Tu navegador no puede reproducir este video. Puedes descargarlo desde{' '}
                    <a href="/assets/aistudio/Video_Project_47975f9c.mp4">aquí</a>.
                  </video>

                  {!learnVideoStarted && (
                    <button
                      type="button"
                      onClick={() => {
                        setLearnVideoStarted(true);
                        void learnVideoRef.current?.play();
                      }}
                      aria-label="Reproducir video Aprende con nosotros: ¿Qué es el punto de equilibrio?"
                      className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-4 p-6 text-center bg-[#18131D]/94 text-[#FAF6EF] cursor-pointer group transition-opacity"
                    >
                      <div className="flex items-center gap-3">
                        <EquilibrioProductIcon size="sm" />
                        <span className="text-xs font-bold tracking-wide text-[#F9DFB0]">
                          Growy te explica · 1 min
                        </span>
                      </div>
                      <div className="space-y-1 max-w-md">
                        <p className="font-display text-xl sm:text-2xl font-extrabold leading-snug">
                          ¿Qué es el punto de equilibrio?
                        </p>
                        <p className="text-xs sm:text-sm text-[#C6B1F8]">
                          Una explicación simple, en un minuto.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full border border-[#FAF6EF] bg-[#F5BE49] group-hover:bg-[#fbd06e] text-[#18131D] text-xs font-extrabold uppercase tracking-[0.04em] transition-transform group-hover:scale-[1.03]">
                        <Play className="w-4 h-4 fill-current" />
                        <span>Ver video ahora</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </GlassCard>
          </ScrollReveal>
        </section>

        {/* 3. QUÉ ES GROWY (Página 2 de la lámina) */}
        <section
          id="que-es-growy"
          className="py-12 sm:py-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <ScrollReveal className="lg:col-span-5 space-y-3">
              <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                {lc.whatIsEyebrow}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight text-balance">
                <EditorialText text={lc.whatIsTitle} />
              </h2>
            </ScrollReveal>

            <ScrollReveal className="lg:col-span-7 space-y-7" delay={0.05}>
              <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                {lc.whatIsBody}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <SolidCard interactive className="p-6 space-y-3.5">
                  <CraftStampBadge variant="dot-circle" />
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-[var(--text-primary)]">
                    {lc.whatIsPillar1Title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {lc.whatIsPillar1Desc}
                  </p>
                </SolidCard>

                <SolidCard interactive className="p-6 space-y-3.5">
                  <CraftStampBadge variant="fret-square" />
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-[var(--text-primary)]">
                    {lc.whatIsPillar2Title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {lc.whatIsPillar2Desc}
                  </p>
                </SolidCard>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 3B. DOLORES REALES DE LA PYME (4.3) */}
        <section className="pb-12 sm:pb-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <SolidCard
              radius="lg"
              shadowTone="pink"
              radiusTone="a"
              className="p-6 sm:p-10 space-y-6"
            >
              <SectionTitle
                eyebrow={lc.painEyebrow}
                title={lc.painTitle}
                rightSlot={
                  <ChipLink
                    variant="lilac"
                    label="Probar en la *calculadora*"
                    href="#punto-de-equilibrio"
                  />
                }
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {painPointsList.map((pain, idx) => (
                  <div
                    key={idx}
                    className={`p-5 bg-[var(--bg-soft-alt)] border border-[var(--ink-border)]/45 rounded-2xl flex items-start gap-3`}
                  >
                    <AlertCircle className="w-4 h-4 text-[var(--editorial-crimson)] shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {pain}
                    </p>
                  </div>
                ))}
              </div>
            </SolidCard>
          </ScrollReveal>
        </section>

        {/* Cinta étnica de abanicos concéntricos */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <CraftPatternDivider variant="fanBrush" />
        </div>

        {/* 4. SECCIÓN EDUCATIVA: PRIMERO, LOS CIMIENTOS: ¿QUÉ ES EL PUNTO DE EQUILIBRIO? */}
        <section
          id="punto-de-equilibrio"
          className="py-12 sm:py-16 scroll-mt-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {/* Qué es */}
            <ScrollReveal className="max-w-3xl">
              <SectionTitle
                eyebrow={lc.breakevenEyebrow}
                title={`Primero, los *cimientos*: ${lc.breakevenTitle}`}
                subtitle={lc.breakevenDefinition}
                size="lg"
              />
            </ScrollReveal>

            {/* Por qué es tan importante + Los tres números simples */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <ScrollReveal className="lg:col-span-5">
                <SolidCard radius="lg" shadowTone="lilac" radiusTone="b" className="p-6 sm:p-8 space-y-4">
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                    {lc.breakevenImportanceTitle}
                  </h3>
                  <ul className="space-y-3.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                    {importancePoints.map((point) => (
                      <li key={point} className="flex items-start gap-3">
                        <span className="w-5 h-5 rounded-full bg-[#F4D8E2] border border-[var(--ink-border)] flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 text-[#18131D]" strokeWidth={2.7} />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </SolidCard>
              </ScrollReveal>

              <ScrollReveal className="lg:col-span-7 space-y-5" delay={0.05}>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
                  {lc.breakevenPillarsTitle}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-2">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full border border-[var(--ink-border)] bg-[#F9DFB0] font-mono text-xs font-extrabold text-[#18131D]">
                      01
                    </span>
                    <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                      {lc.breakevenFixedTitle}
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {lc.breakevenFixedDesc}
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-2">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full border border-[var(--ink-border)] bg-[#C6B1F8] font-mono text-xs font-extrabold text-[#18131D]">
                      02
                    </span>
                    <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                      {lc.breakevenVariableTitle}
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {lc.breakevenVariableDesc}
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-2">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full border border-[var(--ink-border)] bg-[#F4D8E2] font-mono text-xs font-extrabold text-[#18131D]">
                      03
                    </span>
                    <h4 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                      {lc.breakevenPriceTitle}
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {lc.breakevenPriceDesc}
                    </p>
                  </div>
                </div>

                {/* De la realidad a la proyección */}
                <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-xs space-y-2">
                  <p className="growy-eyebrow-serif text-[15px] uppercase text-[var(--editorial-crimson)]">
                    De la realidad a la proyección
                  </p>
                  <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                    {lc.breakevenRealityToProjection}
                  </p>
                </div>
              </ScrollReveal>
            </div>

            {/* Ejemplo visual con gráfico */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <ScrollReveal className="lg:col-span-5 space-y-4">
                <SectionTitle
                  eyebrow="Ejemplo visual"
                  title={lc.breakevenExampleTitle}
                  subtitle={lc.breakevenExampleBody}
                />
              </ScrollReveal>

              <ScrollReveal className="lg:col-span-7" delay={0.05}>
                <BreakEvenExampleChart />
              </ScrollReveal>
            </div>

            {/* Calculadora pública interactiva sin login */}
            <ScrollReveal>
              <PublicBreakEvenCalculator
                isSignedIn={isSignedIn}
                authLoading={authLoading}
                onOpenPrivacy={() => setLegalModal('privacy')}
                onSaveAndContinue={(draft) => {
                  savePublicBreakEvenDraft(draft);
                  onLoginClick();
                }}
              />
            </ScrollReveal>

            {/* Frase de cierre destacada */}
            <ScrollReveal className="text-center max-w-3xl mx-auto pt-2 space-y-2.5">
              <DoodleSparkleMotif className="w-7 h-7 mx-auto" />
              <blockquote className="growy-editorial-phrase text-2xl sm:text-3xl text-[var(--text-primary)] text-balance leading-snug">
                &ldquo;{lc.breakevenClosingQuote}&rdquo;
              </blockquote>
            </ScrollReveal>
          </div>
        </section>

        {/* Cinta de hojas y rombos punteados antes del catálogo */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <CraftPatternDivider variant="leafDiamond" />
        </div>

        {/* 5. ACCESO DIRECTO AL CATÁLOGO DE PRODUCTOS */}
        <section className="py-10 sm:py-14 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <GlassCard
              radius="lg"
              floatingGlow
              className="p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
            >
              <div className="space-y-2 max-w-2xl">
                <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                  Catálogo completo Growy
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  <EditorialText text="Elige la *herramienta* que necesitas" />
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Compara en un solo lugar Equilibrio, Equilibrio Lite Excel y Presupuesto Personal para Creadores de Grandes Ideas, revisa su tabla comparativa y responde nuestro selector rápido.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenProductsPage()}
                style={{
                  backgroundColor: 'var(--btn-navy-bg)',
                  color: 'var(--btn-navy-text)',
                }}
                className="min-h-[46px] px-7 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-2 transition-transform hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span>Explorar Productos</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </GlassCard>
          </ScrollReveal>
        </section>

        {/* 5B. PRIVACIDAD DE TUS DATOS Y SOPORTE HUMANO (4.1) */}
        <section
          id="confianza"
          className="pb-14 sm:pb-18 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24"
        >
          <ScrollReveal>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <SolidCard
                radius="lg"
                shadowTone="lilac"
                radiusTone="a"
                className="p-6 sm:p-8 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center gap-2.5 text-xs font-extrabold tracking-[0.04em] uppercase text-[var(--pos-text)]">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>Resguardo en Firebase · Sin acceso a tu banco</span>
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
                      {lc.privacyTitle}
                    </h3>
                  </div>

                  {/* Mascota oficial transmitiendo confianza en privacidad y soporte humano */}
                  <GrowyMascot
                    pose="gafas"
                    size="sm"
                    alt="Mascota de GROWy cuidando la privacidad de tus datos"
                  />
                </div>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {lc.privacyBody}
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--pos-text)] font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Nunca pedimos claves bancarias ni SII</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLegalModal('privacy')}
                    className="underline font-bold cursor-pointer"
                  >
                    Ver política de privacidad
                  </button>
                </div>
              </SolidCard>

              <SolidCard radius="lg" shadowTone="pink" radiusTone="b" className="p-6 sm:p-8 space-y-4">
                <div className="flex items-center gap-2.5 text-xs font-extrabold tracking-[0.04em] uppercase text-[var(--sec-text)]">
                  <UserCheck className="w-4 h-4 shrink-0" />
                  <span>Acompañamiento real en Chile</span>
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  {lc.supportHumanTitle}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {lc.supportHumanBody}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {whatsappHref && (
                    <ChipLink
                      variant="sage"
                      label="Escribir por *WhatsApp*"
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  )}
                  <a
                    href="#contacto"
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-full border border-[var(--ink-border)] bg-[var(--bg-soft-alt)] hover:bg-[var(--bg-soft)] text-xs font-extrabold text-[var(--text-primary)] transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Enviar mensaje por correo</span>
                  </a>
                </div>
              </SolidCard>
            </div>
          </ScrollReveal>
        </section>

        {/* 5C. TESTIMONIOS Y CASOS REALES (4.2 — Solo se muestra si existen testimonios aprobados con permiso) */}
        {approvedTestimonials.length > 0 && (
          <section
            id="testimonios"
            className="pb-16 sm:pb-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 scroll-mt-24"
          >
            <ScrollReveal>
              <SectionTitle
                eyebrow="Historias reales con Equilibrio"
                title="Lo que cuentan quienes ya *ordenaron* sus números"
              />
            </ScrollReveal>

            <StaggerSection inView className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {approvedTestimonials.map((t, idx) => (
                <StaggerItem key={t.id}>
                  <SolidCard
                    as="article"
                    interactive
                    shadowTone={idx % 3 === 0 ? 'lilac' : idx % 3 === 1 ? 'peach' : 'pink'}
                    radiusTone={idx % 2 === 0 ? 'a' : 'b'}
                    className="p-6 h-full flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <Quote className="w-5 h-5 text-[var(--editorial-crimson)]" />
                      <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                        &ldquo;{t.quote}&rdquo;
                      </p>
                      {t.resultHighlight && (
                        <p className="text-xs font-bold text-[var(--pos-text)]">
                          Resultado: {t.resultHighlight}
                        </p>
                      )}
                    </div>
                    <div className="pt-3 border-t border-[var(--ink-border)]/15 text-xs">
                      <p className="font-bold text-[var(--text-primary)]">{t.name}</p>
                      <p className="text-[var(--text-secondary)]">
                        {t.businessName}
                        {t.city ? ` · ${t.city}` : ''}
                      </p>
                    </div>
                  </SolidCard>
                </StaggerItem>
              ))}
            </StaggerSection>
          </section>
        )}

        {/* 6. PRÓXIMAMENTE */}
        <section
          id="proximamente"
          className="py-12 sm:py-16 scroll-mt-24"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <ScrollReveal className="max-w-2xl">
              <SectionTitle
                eyebrow={lc.upcomingEyebrow}
                title={lc.upcomingTitle}
                subtitle={lc.upcomingSubtitle}
                size="lg"
              />
            </ScrollReveal>

            <StaggerSection inView className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                'Innovación y creatividad aplicada',
                'Automatización de procesos diarios',
                'Nuevas herramientas en camino',
              ].map((hint, idx) => (
                <StaggerItem key={idx}>
                  <div
                    className="p-7 bg-[var(--bg-surface)] border border-dashed border-[var(--ink-border)] rounded-[22px] shadow-xs flex flex-col items-start justify-between gap-6 h-full min-h-[156px]"
                  >
                    <DoodleSparkleMotif className="w-7 h-7" />
                    <div className="space-y-1">
                      <p className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                        Próximamente
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">{hint}</p>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </StaggerSection>

            {/* Campo opcional para recibir novedades */}
            <ScrollReveal>
              <form
                onSubmit={handleNotifySubmit}
                className="p-6 rounded-[22px] bg-[var(--bg-surface)] border border-[var(--ink-border)] shadow-[var(--card-offset-shadow)] flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-[var(--text-primary)]">
                    ¿Quieres enterarte cuando sumemos nuevas herramientas?
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Déjanos tu correo opcionalmente y te avisaremos cuando estén listas.
                  </p>
                  {notifyFeedback && (
                    <p
                      className={`text-xs font-semibold pt-1 ${
                        notifyFeedback.type === 'ok'
                          ? 'text-[var(--pos-text)]'
                          : 'text-[var(--danger-text)]'
                      }`}
                    >
                      {notifyFeedback.text}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 w-full md:w-auto">
                  <input
                    type="email"
                    value={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.value)}
                    placeholder="tucorreo@pyme.cl"
                    aria-label="Correo electrónico para recibir novedades"
                    className="boho-input rounded-full px-5 sm:w-64"
                  />
                  <button
                    type="submit"
                    disabled={notifySending}
                    style={{
                      backgroundColor: 'var(--btn-navy-bg)',
                      color: 'var(--btn-navy-text)',
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] cursor-pointer whitespace-nowrap disabled:opacity-60 transition-transform hover:-translate-y-0.5 shadow-xs"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{notifySending ? 'Guardando...' : 'Avisarme'}</span>
                  </button>
                </div>
              </form>
            </ScrollReveal>
          </div>
        </section>

        {/* 7. QUIÉN ESTÁ DETRÁS DE GROWY (frase destacada sobre patrón suave + historia de José Ignacia) */}
        <section
          id="creador"
          className="py-12 sm:py-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 scroll-mt-24"
        >
          {/* Frase destacada sobre patrón artesanal en tono suave */}
          <ScrollReveal>
            <CraftPatternQuote
              quote={lc.breakevenClosingQuote}
              author={`${lc.creatorName} · ${lc.creatorRole}`}
              ctaLabel={lc.creatorQuoteCta}
              ctaHref="#historia-creador"
              variant="leafDiamond"
            />
          </ScrollReveal>

          {/* Historia de José Ignacia */}
          <ScrollReveal>
            <GlassCard id="historia-creador" radius="lg" shadowTone="lilac" radiusTone="a" className="p-7 sm:p-11 space-y-6 scroll-mt-24">
              <div className="space-y-2 max-w-3xl">
                <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                  {lc.creatorEyebrow}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight text-balance">
                  <EditorialText text={lc.creatorTitle} />
                </h2>
                <p className="text-sm font-bold text-[var(--pos-text)]">
                  {lc.creatorName} · {lc.creatorRole}
                </p>
              </div>

              <div className="space-y-4 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-4xl">
                {creatorParagraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>

              <p className="text-xs font-semibold text-[var(--text-secondary)] pt-3 border-t border-[var(--ink-border)]/15">
                {lc.creatorClosingNote}
              </p>
            </GlassCard>
          </ScrollReveal>
        </section>

        {/* 7B. GUÍAS PARA PYMES / ESTRUCTURA BLOG (4.4) */}
        <section
          id="guias"
          className="py-12 sm:py-16 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-24"
        >
          <SectionTitle
            eyebrow="Guías prácticas para pymes · Blog"
            title="Aprende en *simple* antes de decidir"
            subtitle="Lecturas cortas sobre costos, precios, IVA en Chile y flujo de caja escritas sin jerga."
            rightSlot={
              <GrowyMascot
                pose="gafas"
                size="sm"
                alt="Mascota de GROWy con gafas lista para leer guías para pymes"
                className="shrink-0"
              />
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {BLOG_POSTS.map((post) => (
              <SolidCard
                key={post.id}
                as="article"
                interactive
                className="p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="growy-eyebrow-serif text-sm uppercase text-[var(--editorial-crimson)]">
                      {post.category}
                    </span>
                    <span className="font-mono font-bold text-[var(--text-secondary)]">
                      {post.readingTime}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    {post.excerpt}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedBlogPost(post)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--editorial-crimson)] hover:underline cursor-pointer self-start min-h-[38px]"
                >
                  <span>Leer guía completa</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </SolidCard>
            ))}
          </div>
        </section>

        {/* 8. PREGUNTAS FRECUENTES */}
        <section
          id="faq"
          className="py-14 sm:py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-24"
        >
          <SectionTitle
            eyebrow="Preguntas frecuentes"
            title="Claridad *antes* de empezar"
            rightSlot={
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Buscar pregunta..."
                  aria-label="Buscar en preguntas frecuentes"
                  value={faqQuery}
                  onChange={(e) => setFaqQuery(e.target.value)}
                  className="boho-input rounded-full w-full pl-10"
                />
              </div>
            }
          />

          <div className="flex flex-wrap gap-2">
            {(Object.keys(FAQ_CAT_LABELS) as Array<FaqCategory | 'all'>).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCat(cat)}
                className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold border border-[var(--ink-border)] transition-colors cursor-pointer ${
                  faqCat === cat
                    ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[#C6B1F8]/35'
                }`}
              >
                {FAQ_CAT_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredFaqs.length === 0 ? (
              <SolidCard className="p-6 text-sm text-[var(--text-secondary)] text-center">
                No encontramos preguntas que coincidan con tu búsqueda.
              </SolidCard>
            ) : (
              filteredFaqs.map((faq, idx) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className={`${
                      idx % 2 === 0 ? 'growy-craft-radius-a' : 'growy-craft-radius-b'
                    } growy-solid overflow-hidden`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full min-h-[54px] px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                      aria-expanded={isOpen}
                    >
                      <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--text-primary)] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: GROWY_EASE }}
                          className="overflow-hidden"
                        >
                          <div className="px-6 pb-5 text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-hairline)] pt-3.5">
                            {faq.answer}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })
            )}
          </div>

          <div id="instalar-app" className="pt-2 scroll-mt-24">
            <button
              type="button"
              onClick={() => setShowInstallGuide((prev) => !prev)}
              aria-expanded={showInstallGuide}
              className="inline-flex items-center gap-2 text-xs font-bold text-[var(--sec-text)] hover:underline cursor-pointer min-h-[36px]"
            >
              <Smartphone className="w-4 h-4" />
              <span>
                {showInstallGuide
                  ? 'Ocultar guía para instalar Equilibrio en celular o computador'
                  : '¿Quieres saber cómo instalar Equilibrio como aplicación en tu celular o computador?'}
              </span>
            </button>
            {showInstallGuide && (
              <div className="mt-4">
                <InstallAppGuideSection compact />
              </div>
            )}
          </div>
        </section>

        {/* 9. CIERRE CON LLAMADA A LA ACCIÓN Y CONTACTO */}
        <section
          id="contacto"
          className="py-14 sm:py-18 scroll-mt-24"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            {/* Llamada a la acción de cierre */}
            <ScrollReveal className="text-center max-w-2xl mx-auto space-y-5">
              <DoodleSproutMotif className="w-10 h-10 mx-auto" />
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight text-balance">
                <EditorialText text={formatClosingHeadlineForEditorial(lc.closingTitle)} />
              </h2>
              <p className="text-base text-[var(--text-secondary)] leading-relaxed">
                {lc.closingSubtitle}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenProductsPage()}
                  style={{
                    backgroundColor: 'var(--btn-navy-bg)',
                    color: 'var(--btn-navy-text)',
                  }}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-7 py-2.5 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] transition-transform hover:-translate-y-0.5 whitespace-nowrap cursor-pointer shadow-xs"
                >
                  <span>Ver Productos</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLoginClick}
                  disabled={authLoading}
                  className="inline-flex items-center justify-center min-h-[46px] px-6 py-2.5 rounded-full border border-[var(--ink-border)] bg-[var(--bg-surface)] hover:bg-[#F5BE49]/35 text-xs font-extrabold uppercase tracking-[0.04em] text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {isSignedIn ? 'Ir a mi cuenta' : 'Entrar con Google o correo'}
                </button>
              </div>
            </ScrollReveal>

            {/* Formulario de contacto y soporte */}
            <ScrollReveal>
              <GlassCard radius="lg" shadowTone="pink" radiusTone="b" className="max-w-3xl mx-auto p-6 sm:p-9">
                <form onSubmit={handleContactSubmit} className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="growy-eyebrow-serif text-[15px] sm:text-base uppercase text-[var(--editorial-crimson)]">
                        Contacto directo humano
                      </p>
                      <h3 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                        ¿Tienes alguna duda o necesitas activar tu comprobante?
                      </h3>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                        Escríbenos aquí y te responderemos directamente desde {config.contactEmail}.
                      </p>
                    </div>
                    {whatsappHref && (
                      <ChipLink
                        variant="sage"
                        label="WhatsApp directo"
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="self-start"
                      />
                    )}
                  </div>

                  {contactFeedback && (
                    <div
                      role="status"
                      className={`p-4 rounded-2xl border border-[var(--ink-border)] flex items-center gap-3.5 ${
                        contactFeedback.type === 'ok'
                          ? 'bg-[var(--pos-soft)] text-[var(--pos-text)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                      }`}
                    >
                      <GrowyMascot
                        pose={contactFeedback.type === 'ok' ? 'feliz' : 'sorprendido'}
                        size="xs"
                        animate="pop"
                        decorative
                      />
                      <div className="space-y-0.5 text-xs">
                        <p className="font-bold">
                          {contactFeedback.type === 'ok'
                            ? GROWY_GUIDE_MESSAGES.success
                            : contactFeedback.text}
                        </p>
                        {contactFeedback.type === 'ok' && (
                          <p className="text-[var(--text-secondary)]">{contactFeedback.text}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="block text-xs font-bold mb-1.5 text-[var(--text-primary)]">
                      Tipo de mensaje
                    </span>
                    <div className="grid grid-cols-3 gap-2 max-w-md">
                      {(
                        [
                          { id: 'duda', label: 'Duda o consulta' },
                          { id: 'problema', label: 'Soporte o pago' },
                          { id: 'sugerencia', label: 'Sugerencia' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setContactType(opt.id)}
                          className={`min-h-[40px] px-3 rounded-full text-xs font-bold border border-[var(--ink-border)] transition-colors cursor-pointer ${
                            contactType === opt.id
                              ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[#C6B1F8]/35'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold mb-1">Tu nombre</label>
                      <input
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="boho-input w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Tu correo electrónico
                      </label>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="boho-input w-full"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">Asunto</label>
                    <input
                      type="text"
                      placeholder="Ej. Consulta sobre Equilibrio o activación de compra"
                      value={contactSubject}
                      onChange={(e) => setContactSubject(e.target.value)}
                      className="boho-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">Mensaje</label>
                    <textarea
                      rows={3}
                      value={contactMsg}
                      onChange={(e) => setContactMsg(e.target.value)}
                      className="boho-input w-full py-2.5"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        Adjuntar comprobante o imagen (opcional, máx. {MAX_SUPPORT_ATTACHMENTS})
                      </span>
                      <button
                        type="button"
                        onClick={() => contactFileRef.current?.click()}
                        disabled={contactAttachments.length >= MAX_SUPPORT_ATTACHMENTS}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full border border-[var(--ink-border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-soft)] text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Adjuntar imagen o PDF</span>
                      </button>
                      <input
                        ref={contactFileRef}
                        type="file"
                        accept="image/*,.pdf"
                        multiple
                        onChange={handleContactFiles}
                        className="hidden"
                      />
                    </div>

                    {contactAttachError && (
                      <p className="text-xs font-semibold text-[var(--danger-text)]">
                        {contactAttachError}
                      </p>
                    )}

                    {contactAttachments.length > 0 && (
                      <div className="space-y-1.5">
                        {contactAttachments.map((att, idx) => (
                          <div
                            key={`${att.name}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--ink-border)] text-xs bg-[var(--bg-surface)]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 shrink-0" />
                              <span className="truncate font-medium">{att.name}</span>
                              <span className="text-[11px] font-mono opacity-75 shrink-0">
                                ({formatAttachmentSize(att.sizeBytes)})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setContactAttachments((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label={`Quitar ${att.name}`}
                              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-xl text-[var(--danger-text)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={contactSending}
                    style={{
                      backgroundColor: 'var(--btn-navy-bg)',
                      color: 'var(--btn-navy-text)',
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[46px] px-7 py-2.5 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] transition-transform hover:-translate-y-0.5 cursor-pointer disabled:opacity-60 shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                    <span>{contactSending ? 'Enviando...' : 'Enviar mensaje'}</span>
                  </button>
                </form>
              </GlassCard>
            </ScrollReveal>
          </div>
        </section>

        {/* Franja oscura de cierre con "con calma." y cenefa xilográfica (Página 3 de la lámina) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
          <CraftClosingDarkQuote />
        </section>
      </main>

      {/* PIE DE PÁGINA LIMPIO (Página 3 de la lámina) */}
      <footer className="relative z-10 border-t border-[var(--border-subtle)] pt-8 pb-28 md:pb-10 bg-[var(--bg-canvas)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {/* Versión miniatura del personaje en el pie de página */}
              <GrowyMascot
                pose="mini"
                size="xs"
                medallion
                animate="none"
                className="!w-9 !h-9"
              />
              <GrowyLogoMark size="sm" />
              <span className="hidden sm:inline opacity-75">· {config.contactEmail}</span>
            </div>

            <nav aria-label="Navegación pie de página" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-semibold">
              <a href="#inicio" className="hover:text-[var(--text-primary)] transition-colors">
                Inicio
              </a>
              <button
                type="button"
                onClick={() => onOpenProductsPage()}
                className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Productos
              </button>
              <a href="#punto-de-equilibrio" className="hover:text-[var(--text-primary)] transition-colors">
                Punto de equilibrio
              </a>
              <a href="#creador" className="hover:text-[var(--text-primary)] transition-colors">
                Quién soy
              </a>
              <a href="#guias" className="hover:text-[var(--text-primary)] transition-colors">
                Guías
              </a>
              <a href="#faq" className="hover:text-[var(--text-primary)] transition-colors">
                Preguntas
              </a>
            </nav>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]/70">
            <span className="sm:hidden">{config.contactEmail}</span>
            <span className="hidden sm:inline opacity-80">Impulso el crecimiento de tu negocio</span>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => setLegalModal('privacy')}
                className="hover:underline cursor-pointer min-h-[32px]"
              >
                Aviso de privacidad
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('terms')}
                className="hover:underline cursor-pointer min-h-[32px]"
              >
                Términos de uso
              </button>
              {config.excelActive !== false && (
                <button
                  type="button"
                  onClick={() => setLegalModal('excel_license')}
                  className="hover:underline cursor-pointer min-h-[32px]"
                >
                  Licencia Excel
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* AVISO LEGAL: Un abogado en Chile debe revisar la Política de privacidad y los Términos de licencia personal antes de publicar en producción. */}
      <AnimatePresence>
        {legalModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: GROWY_EASE }}
              className="w-full max-w-lg growy-solid rounded-[28px] p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-2xl font-extrabold">
                  {legalModal === 'privacy'
                    ? 'Aviso de privacidad'
                    : legalModal === 'excel_license'
                      ? 'Términos de licencia personal'
                      : 'Términos de uso'}
                </h3>
                <button
                  type="button"
                  onClick={() => setLegalModal(null)}
                  aria-label="Cerrar ventana legal"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-[var(--bg-soft)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {legalModal === 'privacy' ? (
                <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
                  <p>
                    Growy y su producto Equilibrio almacenan únicamente tu correo, nombre y los
                    datos que registres voluntariamente dentro de tu cuenta (ya sea ingresando con
                    Google o con correo y contraseña) sobre Google Cloud Firestore.
                  </p>
                  <p>
                    Para quienes adquieren <strong>Equilibrio Lite Excel</strong>, guardamos
                    únicamente los datos estrictamente necesarios para emitir tu licencia personal y
                    entregar tu planilla por correo: nombre completo, correo electrónico, ID único de
                    licencia, fecha de aceptación de términos y referencia de pago en Mercado Pago.
                  </p>
                  <p>
                    Tus costos, productos, proyecciones y resultados reales son privados y están
                    protegidos mediante reglas de seguridad. Nunca te pedimos claves bancarias ni
                    del SII, ni vendemos o cedemos tu información a terceros.
                  </p>
                  <p>
                    Para mejorar la claridad de la página, medimos únicamente conteos mínimos de
                    embudo por sesión anónima sin cookies ni datos personales. Puedes exportar un
                    respaldo o solicitar la eliminación de tus datos escribiendo a{' '}
                    {config.contactEmail}.
                  </p>
                </div>
              ) : legalModal === 'excel_license' ? (
                <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
                  <p>
                    Al adquirir <strong>{config.excelProductName || 'Equilibrio Lite Excel'}</strong>,
                    GROWy te otorga una <strong>licencia personal, única e intransferible</strong>{' '}
                    para usar la planilla en la gestión interna de tu propio negocio o emprendimiento.
                  </p>
                  <p>
                    Cada archivo entregado se personaliza con tu nombre completo y un código único de
                    licencia (formato <code className="font-mono">GROWY-XXXXXXXX</code>) dentro del
                    documento. No está permitido copiar, compartir públicamente, distribuir, regalar,
                    alquilar ni revender esta planilla, ni total ni parcialmente.
                  </p>
                  <p>
                    La planilla funciona como apoyo de orden manual en tu computador y sus estimaciones
                    tributarias son únicamente referenciales: no reemplazan a un contador ni constituyen
                    asesoría legal o tributaria. Además, no reemplaza la tecnología automatizada ni al
                    Analista PYME de Equilibrio.
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-hairline)]">
                    Dudas sobre tu licencia o soporte de entrega: {config.contactEmail}.
                  </p>
                </div>
              ) : (
                <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
                  <p>
                    Equilibrio de Growy se ofrece mediante pago a través de Mercado Pago (
                    {config.priceLabel} o plan anual), entregando acceso a sus herramientas en la
                    web y como aplicación instalable.
                  </p>
                  <p>
                    Los cálculos de punto de equilibrio, metas de venta y proyecciones se basan en
                    los datos reales que ingresas y sirven como apoyo visual y de planificación; no
                    sustituyen asesoría contable o tributaria oficial de tu país.
                  </p>
                  <p>
                    El acceso es personal e intransferible. Si tienes cualquier inconveniente tras
                    realizar tu pago, escríbenos desde el formulario de contacto o a{' '}
                    {config.contactEmail}.
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lector modal de artículos del Blog (#guias) */}
      <AnimatePresence>
        {selectedBlogPost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="blog-reader-title"
          >
            <motion.article
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: GROWY_EASE }}
              className="w-full max-w-2xl growy-solid rounded-[28px] p-6 sm:p-8 space-y-5 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-3 py-1 rounded-full bg-[var(--sec-soft)] border border-[var(--sec-border)] font-bold text-[var(--sec-text)]">
                      {selectedBlogPost.category}
                    </span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      {selectedBlogPost.readingTime}
                    </span>
                  </div>
                  <h3
                    id="blog-reader-title"
                    className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-snug"
                  >
                    {selectedBlogPost.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBlogPost(null)}
                  aria-label="Cerrar artículo"
                  className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full hover:bg-[var(--bg-soft)] cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                {selectedBlogPost.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-[var(--pos-soft)] border border-[var(--pos-border)] text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                <strong className="text-[var(--pos-text)]">En resumen:</strong>{' '}
                {selectedBlogPost.keyTakeaway}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)]">
                <a
                  href="#punto-de-equilibrio"
                  onClick={() => setSelectedBlogPost(null)}
                  style={{
                    backgroundColor: 'var(--btn-navy-bg)',
                    color: 'var(--btn-navy-text)',
                  }}
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-full hover:opacity-92 text-xs font-bold transition-opacity"
                >
                  <span>Probar en la calculadora gratis</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedBlogPost(null)}
                  className="min-h-[42px] px-5 py-2 rounded-full border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer hover:bg-[var(--bg-soft)]"
                >
                  Cerrar guía
                </button>
              </div>
            </motion.article>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
