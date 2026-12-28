import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GROWY_EASE } from './MotionPrimitives';

export type MascotPose =
  | 'base'
  | 'estudiando'
  | 'trabajando'
  | 'investigando'
  | 'sorprendido'
  | 'feliz'
  | 'gafas'
  | 'verano'
  | 'relajado'
  | 'mini';

interface MascotAssetMeta {
  webp: string;
  png: string;
  width: number;
  height: number;
  defaultAlt: string;
}

/**
 * Mapa centralizado de poses 3D de la mascota oficial de GROWy.
 * Incluye dimensiones intrínsecas para evitar saltos de diseño (CLS).
 */
export const MASCOT_ASSETS: Record<MascotPose, MascotAssetMeta> = {
  base: {
    webp: '/assets/mascot/mascota-base.webp',
    png: '/assets/mascot/mascota-base.png',
    width: 556,
    height: 580,
    defaultAlt:
      'Mascota oficial de GROWy sonriendo, sosteniendo una ampolleta y monedas sobre una moneda dorada',
  },
  estudiando: {
    webp: '/assets/mascot/mascota-estudiando.webp',
    png: '/assets/mascot/mascota-estudiando.png',
    width: 362,
    height: 484,
    defaultAlt: 'Mascota de GROWy estudiando con un libro',
  },
  trabajando: {
    webp: '/assets/mascot/mascota-trabajando.webp',
    png: '/assets/mascot/mascota-trabajando.png',
    width: 346,
    height: 472,
    defaultAlt: 'Mascota de GROWy trabajando en un computador portátil',
  },
  investigando: {
    webp: '/assets/mascot/mascota-investigando.webp',
    png: '/assets/mascot/mascota-investigando.png',
    width: 291,
    height: 486,
    defaultAlt: 'Mascota de GROWy investigando tus números con una lupa',
  },
  sorprendido: {
    webp: '/assets/mascot/mascota-sorprendido.webp',
    png: '/assets/mascot/mascota-sorprendido.png',
    width: 360,
    height: 481,
    defaultAlt: 'Mascota de GROWy sorprendida con los brazos arriba',
  },
  feliz: {
    webp: '/assets/mascot/mascota-feliz.webp',
    png: '/assets/mascot/mascota-feliz.png',
    width: 393,
    height: 499,
    defaultAlt: 'Mascota de GROWy muy feliz celebrando',
  },
  gafas: {
    webp: '/assets/mascot/mascota-gafas.webp',
    png: '/assets/mascot/mascota-gafas.png',
    width: 318,
    height: 501,
    defaultAlt: 'Mascota de GROWy con gafas redondas lista para explicar',
  },
  verano: {
    webp: '/assets/mascot/mascota-verano.webp',
    png: '/assets/mascot/mascota-verano.png',
    width: 386,
    height: 493,
    defaultAlt: 'Mascota de GROWy en modo verano con lentes de sol y jugo',
  },
  relajado: {
    webp: '/assets/mascot/mascota-relajado.webp',
    png: '/assets/mascot/mascota-relajado.png',
    width: 331,
    height: 494,
    defaultAlt: 'Mascota de GROWy relajada disfrutando una taza',
  },
  mini: {
    webp: '/assets/mascot/mascota-mini.webp',
    png: '/assets/mascot/mascota-mini.png',
    width: 160,
    height: 160,
    defaultAlt: 'Versión miniatura de la mascota de GROWy con su brote verde',
  },
};

/** Textos aprobados del compañero guía de GROWy (máximo 2 líneas, cercanos y sin jerga). */
export const GROWY_GUIDE_MESSAGES = {
  arrival:
    '¡Hola! Soy el compañero de GROWy. Si quieres partir con calma, prueba abajo cuánto necesitas vender para cubrir tus costos.',
  calculatorIntro:
    'Solo pon tus costos fijos, lo que cuesta hacer cada unidad y tu precio. Yo hago la cuenta por ti.',
  calculatorValid:
    '¡Listo! Desde esa cantidad de ventas ya cubres tu mes y empiezas a ganar. ¿Probamos otro precio?',
  calculatorInvalid:
    'Ojo aquí: con este precio no alcanzas a cubrir el costo de cada unidad. Prueba subirlo un poco arriba.',
  productSelector:
    '¿No sabes cuál elegir? Responde estas 3 preguntas cortas y vemos juntos qué herramienta te sirve hoy.',
  trustPurchase:
    'Tu compra es en CLP con Mercado Pago y tus datos son solo tuyos. Nunca te pediremos claves de tu banco ni del SII.',
  success:
    '¡Súper! Todo quedó listo. Ya puedes seguir ordenando tu negocio con tranquilidad.',
  errorFallback:
    '¡Ups! Algo no cargó como esperábamos. Puedes intentar de nuevo o volver al inicio sin perder tu avance.',
} as const;

type MascotSize = 'xs' | 'sm' | 'md' | 'lg';

const MASCOT_SIZE_CLASSES: Record<MascotSize, string> = {
  xs: 'w-11 h-11 sm:w-12 sm:h-12',
  sm: 'w-14 h-16 sm:w-16 sm:h-20',
  md: 'w-20 h-24 sm:w-24 sm:h-28',
  lg: 'w-24 h-28 sm:w-32 sm:h-36',
};

interface GrowyMascotProps {
  pose: MascotPose;
  alt?: string;
  decorative?: boolean;
  size?: MascotSize;
  /** Por defecto lazy; activar true solo sobre el pliegue inicial si corresponde */
  priority?: boolean;
  /** Animación sutil respetando prefers-reduced-motion */
  animate?: 'float' | 'pop' | 'none';
  /** Agrega un halo cálido claro detrás del personaje para destacar sobre fondos oscuros */
  lightHalo?: boolean;
  /** Encierra la vista mini en un medallón circular limpio */
  medallion?: boolean;
  className?: string;
  imgClassName?: string;
}

/**
 * Renderiza una pose 3D de la mascota GROWy con WebP/PNG transparente, carga diferida
 * y halo suave opcional para contraste en fondos oscuros.
 */
export const GrowyMascot: React.FC<GrowyMascotProps> = ({
  pose,
  alt,
  decorative = false,
  size = 'md',
  priority = false,
  animate = 'float',
  lightHalo = false,
  medallion = false,
  className = '',
  imgClassName = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const asset = MASCOT_ASSETS[pose];
  const resolvedAlt = decorative ? '' : (alt ?? asset.defaultAlt);
  const isMini = pose === 'mini';
  // 0: WebP · 1: PNG directo · 2: PNG con retry · 3: oculto sin ícono roto
  const [fallbackStage, setFallbackStage] = useState<0 | 1 | 2 | 3>(0);

  useEffect(() => {
    setFallbackStage(0);
  }, [pose]);

  const floatAnimate =
    !prefersReducedMotion && animate === 'float'
      ? { y: [0, -5, 0] }
      : !prefersReducedMotion && animate === 'pop'
        ? { scale: [0.94, 1.02, 1], opacity: [0, 1, 1] }
        : undefined;

  const floatTransition =
    !prefersReducedMotion && animate === 'float'
      ? { duration: 4.8, repeat: Infinity, ease: 'easeInOut' as const }
      : !prefersReducedMotion && animate === 'pop'
        ? { duration: 0.42, ease: GROWY_EASE }
        : undefined;

  const imgClass = `w-full h-full select-none pointer-events-none ${
    medallion ? 'object-cover object-top scale-105' : 'object-contain'
  } ${
    lightHalo
      ? 'drop-shadow-[0_10px_22px_rgba(239,230,214,0.22)]'
      : 'drop-shadow-[0_10px_18px_rgba(23,19,15,0.16)]'
  } ${imgClassName}`;

  const sharedImgProps = {
    alt: resolvedAlt,
    width: asset.width,
    height: asset.height,
    loading: (priority ? 'eager' : 'lazy') as 'eager' | 'lazy',
    decoding: 'async' as const,
    fetchPriority: (priority ? 'high' : 'auto') as 'high' | 'auto',
    draggable: false,
    'aria-hidden': decorative ? true : undefined,
    className: imgClass,
  };

  const pictureNode =
    fallbackStage === 0 ? (
      <picture className="block w-full h-full">
        <source srcSet={asset.webp} type="image/webp" />
        <img
          key={`${pose}-webp`}
          src={asset.png}
          {...sharedImgProps}
          onError={() => setFallbackStage(1)}
        />
      </picture>
    ) : fallbackStage === 1 ? (
      <img
        key={`${pose}-png`}
        src={asset.png}
        {...sharedImgProps}
        onError={() => setFallbackStage(2)}
      />
    ) : fallbackStage === 2 ? (
      <img
        key={`${pose}-retry`}
        src={`${asset.png}?v=4`}
        {...sharedImgProps}
        onError={() => setFallbackStage(3)}
      />
    ) : null;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${
        medallion
          ? 'rounded-full overflow-hidden border border-[var(--ink-border)] bg-[#EFE6D6] shadow-xs'
          : ''
      } ${MASCOT_SIZE_CLASSES[size]} ${className}`}
    >
      {/* Halo luminoso detrás de la mascota para fondos oscuros o modo nocturno */}
      {lightHalo && !medallion && (
        <span
          aria-hidden="true"
          className="absolute inset-1 rounded-full pointer-events-none blur-md opacity-90"
          style={{
            background:
              'radial-gradient(circle, rgba(250,246,239,0.88) 0%, rgba(244,180,200,0.45) 52%, rgba(195,177,240,0) 78%)',
          }}
        />
      )}
      {!lightHalo && !medallion && !isMini && (
        <span
          aria-hidden="true"
          className="hidden dark:block absolute inset-1 rounded-full pointer-events-none blur-md opacity-75"
          style={{
            background:
              'radial-gradient(circle, rgba(250,246,239,0.42) 0%, rgba(195,177,240,0.22) 55%, rgba(195,177,240,0) 78%)',
          }}
        />
      )}

      <motion.div
        className="relative z-10 w-full h-full flex items-center justify-center"
        animate={floatAnimate}
        transition={floatTransition}
      >
        {pictureNode}
      </motion.div>
    </div>
  );
};

interface GrowyGuideBubbleProps {
  /** Mensaje breve aprobado del guía */
  message: string;
  /** Pose opcional; usar showMascot={false} si la sección ya muestra una mascota */
  pose?: MascotPose;
  showMascot?: boolean;
  tone?: 'cream' | 'lilac' | 'pos' | 'warn';
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  dismissible?: boolean;
  onDismiss?: () => void;
  className?: string;
}

const BUBBLE_TONE_CLASSES: Record<NonNullable<GrowyGuideBubbleProps['tone']>, string> = {
  cream: 'bg-[var(--bg-soft-alt)] border-[var(--ink-border)]/45 text-[var(--text-primary)]',
  lilac: 'bg-[var(--sec-soft)]/70 border-[var(--sec-border)] text-[var(--text-primary)]',
  pos: 'bg-[var(--pos-soft)]/75 border-[var(--pos-border)] text-[var(--text-primary)]',
  warn: 'bg-[var(--warn-soft)]/80 border-[var(--warn-border)] text-[var(--text-primary)]',
};

/**
 * Globo de texto contextual y cerrable (×) del compañero GROWy.
 * Nunca tapa contenido, botones ni precios, y respeta prefers-reduced-motion.
 */
export const GrowyGuideBubble: React.FC<GrowyGuideBubbleProps> = ({
  message,
  pose = 'gafas',
  showMascot = false,
  tone = 'cream',
  actionLabel,
  onAction,
  actionHref,
  dismissible = true,
  onDismiss,
  className = '',
}) => {
  const [dismissed, setDismissed] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const handleClose = () => {
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <AnimatePresence>
      {!dismissed && (
        <motion.div
          role="note"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: GROWY_EASE }}
          className={`relative rounded-[20px] border px-4 py-3 shadow-xs ${BUBBLE_TONE_CLASSES[tone]} ${className}`}
        >
          <div className="flex items-center gap-3">
            {showMascot && (
              <GrowyMascot
                pose={pose}
                size="xs"
                animate="none"
                medallion={pose === 'mini'}
                decorative
              />
            )}

            <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs sm:text-[13px] leading-snug font-medium text-[var(--text-primary)]">
                {message}
              </p>

              {actionLabel && (actionHref || onAction) && (
                actionHref ? (
                  <a
                    href={actionHref}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--editorial-crimson)] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <span>{actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onAction}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--editorial-crimson)] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    <span>{actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )
              )}
            </div>

            {dismissible && (
              <button
                type="button"
                onClick={handleClose}
                aria-label="Ocultar consejo de GROWy"
                className="w-7 h-7 rounded-full hover:bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface GrowySeasonalSummerBannerProps {
  active?: boolean;
  onExploreProducts?: () => void;
}

/**
 * Banner estacional listo para activar en campañas de verano con mascota-verano.
 * Permanece oculto por defecto hasta activar active={true}.
 */
export const GrowySeasonalSummerBanner: React.FC<GrowySeasonalSummerBannerProps> = ({
  active = false,
  onExploreProducts,
}) => {
  if (!active) return null;
  return (
    <div className="rounded-[24px] border border-[var(--ink-border)]/45 bg-gradient-to-r from-[#FAE4B0]/70 via-[#F9D8E3]/55 to-[#EEE8FB]/70 dark:from-[#312316] dark:via-[#2c1d28] dark:to-[#29213c] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
      <div className="flex items-center gap-4 min-w-0">
        <GrowyMascot
          pose="verano"
          size="sm"
          alt="Mascota de GROWy en modo verano"
        />
        <div className="space-y-0.5 min-w-0">
          <p className="growy-eyebrow-serif text-xs uppercase text-[var(--editorial-crimson)]">
            Temporada de verano · GROWy
          </p>
          <p className="font-display text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
            Ordena tus números con calma y disfruta tu temporada
          </p>
        </div>
      </div>
      {onExploreProducts && (
        <button
          type="button"
          onClick={onExploreProducts}
          style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
          className="min-h-[40px] px-5 rounded-full text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <span>Ver Productos</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

interface GrowyNotFoundViewProps {
  onGoHome: () => void;
}

/**
 * Vista amigable para rutas no encontradas (404) con mascota-sorprendido.
 */
export const GrowyNotFoundView: React.FC<GrowyNotFoundViewProps> = ({ onGoHome }) => (
  <div className="min-h-screen flex items-center justify-center p-6">
    <div className="w-full max-w-md rounded-[30px] border border-[var(--ink-border)] bg-[var(--bg-surface)] p-7 sm:p-9 text-center space-y-5 shadow-lg">
      <GrowyMascot
        pose="sorprendido"
        size="lg"
        priority
        alt="Mascota de GROWy sorprendida porque no encontró esta página"
        className="mx-auto"
      />
      <div className="space-y-2">
        <p className="growy-eyebrow-serif text-sm uppercase text-[var(--editorial-crimson)]">
          Página no encontrada · 404
        </p>
        <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
          ¡Ups! Esta ruta no existe
        </h1>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {GROWY_GUIDE_MESSAGES.errorFallback}
        </p>
      </div>
      <button
        type="button"
        onClick={onGoHome}
        style={{ backgroundColor: 'var(--btn-navy-bg)', color: 'var(--btn-navy-text)' }}
        className="min-h-[46px] px-7 rounded-full border border-[var(--ink-border)] text-xs font-extrabold uppercase tracking-[0.04em] inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-92 transition-opacity"
      >
        <span>Volver al inicio</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  </div>
);
