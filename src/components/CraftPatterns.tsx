import React, { useId } from 'react';
import { GrowyCharacterArtwork } from './GrowyMotifs';

export type CraftPatternVariant = 'leafDiamond' | 'fanBrush' | 'ikatWeave' | 'kambiru';

interface CraftPatternDefsProps {
  patternId: string;
  filterId: string;
  variant: CraftPatternVariant;
}

/**
 * Filtros de grabado artesanal (feTurbulence + feDisplacementMap) y patrones SVG en tinta
 * inspirados en las láminas étnicas adjuntas:
 * - leafDiamond: hojas curvadas punteadas + rombos concéntricos (diseño.pdf pág. 1 y 4)
 * - fanBrush: abanicos concéntricos con trazo de pincel tipo sello (diseño.pdf pág. 2)
 * - ikatWeave: chevrones, rombos y columnas de puntos deshilachados (diseño.pdf pág. 3)
 * - kambiru: doble fila de greca/espiral tallada (Simbología Iku · Kambiru)
 */
const CraftPatternDefs: React.FC<CraftPatternDefsProps> = ({
  patternId,
  filterId,
  variant,
}) => (
  <defs>
    <filter id={filterId} x="-6%" y="-6%" width="112%" height="112%">
      <feTurbulence
        type="fractalNoise"
        baseFrequency="0.048"
        numOctaves={2}
        seed={9}
        result="noise"
      />
      <feDisplacementMap
        in="SourceGraphic"
        in2="noise"
        scale="1.35"
        xChannelSelector="R"
        yChannelSelector="G"
      />
    </filter>

    {variant === 'leafDiamond' && (
      <pattern id={patternId} width="68" height="68" patternUnits="userSpaceOnUse">
        <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 4C26 11 28 23 17 32C6 23 8 11 17 4Z" strokeWidth="1.45" />
          <path d="M17 7.5V28.5" strokeWidth="1.1" strokeDasharray="1.8 3.2" />
          <path d="M12.5 13C15.5 16 18.5 19 22 22" strokeWidth="1" strokeDasharray="1.5 2.5" opacity="0.7" />
          <polygon points="51,6 63,18 51,30 39,18" strokeWidth="1.3" strokeDasharray="2.2 2.6" />
          <polygon points="51,11 58,18 51,25 44,18" strokeWidth="1.1" strokeDasharray="1.6 2.3" />
          <circle cx="51" cy="18" r="1.5" fill="currentColor" stroke="none" />
          <polygon points="17,37 29,49 17,61 5,49" strokeWidth="1.3" strokeDasharray="2.2 2.6" />
          <polygon points="17,42 24,49 17,56 10,49" strokeWidth="1.05" strokeDasharray="1.6 2.2" />
          <circle cx="17" cy="49" r="1.5" fill="currentColor" stroke="none" />
          <path d="M51 35C60 42 62 54 51 63C40 54 42 42 51 35Z" strokeWidth="1.45" />
          <path d="M51 38.5V59.5" strokeWidth="1.1" strokeDasharray="1.8 3.2" />
        </g>
      </pattern>
    )}

    {variant === 'fanBrush' && (
      <pattern id={patternId} width="72" height="52" patternUnits="userSpaceOnUse">
        <g stroke="currentColor" fill="none" strokeLinecap="round">
          <path d="M6 46C6 24 19.5 10 36 10C52.5 10 66 24 66 46" strokeWidth="2.1" strokeDasharray="3.2 2.4" />
          <path d="M13 46C13 28.5 23 17 36 17C49 17 59 28.5 59 46" strokeWidth="1.7" strokeDasharray="2.8 2.4" />
          <path d="M20.5 46C20.5 33 27 24.5 36 24.5C45 24.5 51.5 33 51.5 46" strokeWidth="1.45" strokeDasharray="2.2 2.2" />
          <path d="M27.5 46C27.5 37.5 31 32 36 32C41 32 44.5 37.5 44.5 46" strokeWidth="1.3" />
          <circle cx="36" cy="43" r="1.6" fill="currentColor" stroke="none" />
        </g>
      </pattern>
    )}

    {variant === 'ikatWeave' && (
      <pattern id={patternId} width="76" height="54" patternUnits="userSpaceOnUse">
        <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6" y1="6" x2="6" y2="48" strokeWidth="1.5" strokeDasharray="3 3.5" opacity="0.65" />
          <line x1="70" y1="6" x2="70" y2="48" strokeWidth="1.5" strokeDasharray="3 3.5" opacity="0.65" />
          <path d="M16 15L38 4L60 15" strokeWidth="1.8" strokeDasharray="2.4 2" />
          <path d="M21 20L38 11L55 20" strokeWidth="1.3" strokeDasharray="2 2.2" opacity="0.75" />
          <polygon points="38,18 50,27 38,36 26,27" strokeWidth="1.6" strokeDasharray="2.2 1.8" />
          <circle cx="38" cy="27" r="1.8" fill="currentColor" stroke="none" />
          <path d="M16 39L38 50L60 39" strokeWidth="1.8" strokeDasharray="2.4 2" />
        </g>
      </pattern>
    )}

    {variant === 'kambiru' && (
      <pattern id={patternId} width="64" height="54" patternUnits="userSpaceOnUse">
        <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <line x1="0" y1="3" x2="64" y2="3" strokeWidth="1" opacity="0.4" />
          <line x1="0" y1="51" x2="64" y2="51" strokeWidth="1" opacity="0.4" />
          {[0, 32].map((ox) => (
            <g key={`top-${ox}`} transform={`translate(${ox} 7)`}>
              <path
                d="M3 16V4H26V17H10V9H20V13H15"
                strokeWidth="2.3"
                strokeDasharray="3.4 2.1"
              />
              <rect x="2" y="3" width="26" height="16" strokeWidth="1.1" opacity="0.28" />
            </g>
          ))}
          <line
            x1="0"
            y1="27"
            x2="64"
            y2="27"
            strokeWidth="1.2"
            strokeDasharray="2 3"
            opacity="0.52"
          />
          {[-16, 16, 48].map((ox) => (
            <g key={`bot-${ox}`} transform={`translate(${ox} 30)`}>
              <path
                d="M27 3V16H4V3H20V11H10V7H15"
                strokeWidth="2.3"
                strokeDasharray="3.4 2.1"
              />
              <rect x="2" y="2" width="26" height="16" strokeWidth="1.1" opacity="0.28" />
            </g>
          ))}
        </g>
      </pattern>
    )}
  </defs>
);

/**
 * Cenefa xilográfica modular (soporta los 4 motivos étnicos de tus referencias).
 */
export const CraftMeanderFretBand: React.FC<{
  className?: string;
  compact?: boolean;
  variant?: CraftPatternVariant;
}> = ({ className = '', compact = false, variant = 'kambiru' }) => {
  const uid = useId().replace(/:/g, '');
  const patternId = `band-pat-${uid}`;
  const filterId = `band-flt-${uid}`;
  const height = compact ? 44 : 54;

  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden select-none pointer-events-none text-[#241E2A] dark:text-[#E5DBCF] ${className}`}
    >
      <svg
        viewBox={`0 0 1200 ${height}`}
        preserveAspectRatio="xMidYMid slice"
        className={`w-full block ${compact ? 'h-9 sm:h-11' : 'h-11 sm:h-14'}`}
      >
        <CraftPatternDefs patternId={patternId} filterId={filterId} variant={variant} />
        <rect
          x="0"
          y="0"
          width="1200"
          height={height}
          fill={`url(#${patternId})`}
          filter={`url(#${filterId})`}
          opacity={variant === 'kambiru' ? '0.78' : '0.62'}
        />
      </svg>
    </div>
  );
};

/**
 * Detalle sutil de estampado étnico en esquina de tarjetas y dashboards flotantes.
 */
export const CraftEthnicCornerAccent: React.FC<{
  variant?: CraftPatternVariant;
  opacity?: number;
  className?: string;
}> = ({ variant = 'fanBrush', opacity = 0.11, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const patternId = `corner-pat-${uid}`;
  const filterId = `corner-flt-${uid}`;
  const hasExplicitPosition = /\b(absolute|relative|fixed)\b/.test(className);
  const hasExplicitOffset = /(^|\s)-?(top|right|bottom|left)-/.test(className);
  const hasExplicitWidth = /\bw-/.test(className);

  return (
    <svg
      viewBox="0 0 220 140"
      preserveAspectRatio="xMaxYMin slice"
      aria-hidden="true"
      className={`pointer-events-none select-none text-[#18131D] dark:text-[#FAF6EF] ${
        hasExplicitPosition ? '' : 'absolute'
      } ${hasExplicitOffset ? '' : 'top-0 right-0'} ${hasExplicitWidth ? '' : 'w-40 h-28'} ${className}`}
    >
      <CraftPatternDefs patternId={patternId} filterId={filterId} variant={variant} />
      <mask id={`mask-${uid}`}>
        <radialGradient id={`grad-${uid}`} cx="85%" cy="15%" r="85%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <rect x="0" y="0" width="220" height="140" fill={`url(#grad-${uid})`} />
      </mask>
      <rect
        x="0"
        y="0"
        width="220"
        height="140"
        fill={`url(#${patternId})`}
        filter={`url(#${filterId})`}
        mask={`url(#mask-${uid})`}
        opacity={opacity}
      />
    </svg>
  );
};

/**
 * Medallones de sello artesanal moderno para tarjetas, pasos y secciones.
 */
export const CraftStampBadge: React.FC<{
  variant: 'spiral-gold' | 'hand-pink' | 'fret-lilac' | 'dot-circle' | 'fret-square';
  className?: string;
}> = ({ variant, className = '' }) => {
  if (variant === 'spiral-gold') {
    return (
      <span
        aria-hidden="true"
        className={`w-11 h-11 rounded-full bg-[#F5BE49] border border-[rgba(24,19,29,0.28)] inline-flex items-center justify-center shrink-0 shadow-[0_6px_16px_-6px_rgba(245,190,73,0.65)] ${className}`}
      >
        <svg viewBox="0 0 36 36" fill="none" className="w-7 h-7 text-[#18131D]">
          <path
            d="M18 18C18 15.5 20.5 14 22.5 15.5C25 17.5 23.5 22 19.5 23C14 24.5 10 19.5 11.5 14C13.2 8 20.8 6.5 25.5 10.5C29.5 14 29 21 25 25.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeDasharray="2.4 2"
            strokeLinecap="round"
          />
          <circle cx="18" cy="18" r="1.8" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (variant === 'hand-pink') {
    return (
      <span
        aria-hidden="true"
        className={`w-11 h-11 rounded-full bg-[#EAB6C9] border border-[rgba(24,19,29,0.28)] inline-flex items-center justify-center shrink-0 shadow-[0_6px_16px_-6px_rgba(234,182,201,0.75)] ${className}`}
      >
        <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6 text-[#18131D]">
          <path
            d="M11 21V13.5C11 12.4 11.9 11.5 13 11.5C14.1 11.5 15 12.4 15 13.5V16M15 16V10.5C15 9.4 15.9 8.5 17 8.5C18.1 8.5 19 9.4 19 10.5V16M19 16V11C19 9.9 19.9 9 21 9C22.1 9 23 9.9 23 11V17.5C23 17.5 25 16 26.2 17C27.2 17.8 26.5 19.8 25 21.8C23.5 24 21 26.5 17.5 26.5C13.6 26.5 11 24.2 11 21Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="21" r="1.5" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (variant === 'fret-lilac') {
    return (
      <span
        aria-hidden="true"
        className={`w-11 h-11 rounded-full bg-[#C6B1F8] border border-[rgba(24,19,29,0.28)] inline-flex items-center justify-center shrink-0 shadow-[0_6px_16px_-6px_rgba(198,177,248,0.8)] ${className}`}
      >
        <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6 text-[#18131D]">
          <rect x="8" y="8" width="20" height="20" rx="2" stroke="currentColor" strokeWidth="1.7" strokeDasharray="2.5 2" />
          <path d="M12 24V12H24V20H16V15H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  if (variant === 'dot-circle') {
    return (
      <span
        aria-hidden="true"
        className={`w-9 h-9 rounded-full bg-[#F4D8E2] border border-[rgba(24,19,29,0.24)] inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <svg viewBox="0 0 28 28" fill="none" className="w-5 h-5 text-[#18131D]">
          <circle cx="14" cy="14" r="8" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
          <circle cx="14" cy="14" r="3.5" fill="#8C2D43" />
        </svg>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`w-9 h-9 rounded-xl bg-[#F9DFB0] border border-[rgba(24,19,29,0.24)] inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <svg viewBox="0 0 28 28" fill="none" className="w-5 h-5 text-[#18131D]">
        <path
          d="M7 21V7H21V17H11V11H16V14"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeDasharray="2.2 1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};

/**
 * Ilustración limpia de la mascota Growy para el Hero:
 * solo el personaje con un resplandor cálido ambiental sutil detrás,
 * sin tarjetas ni paneles adicionales para mantener ligereza visual.
 */
export const CraftHeroSpecimenCard: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    className={`relative w-full max-w-[340px] sm:max-w-[380px] mx-auto py-4 flex items-center justify-center ${className}`}
  >
    <div
      aria-hidden="true"
      className="absolute inset-2 rounded-full bg-gradient-to-tr from-[#F5BE49]/40 via-[#EAB6C9]/36 to-[#C6B1F8]/42 blur-2xl pointer-events-none"
    />
    <div
      aria-hidden="true"
      className="absolute inset-10 rounded-full bg-white/65 dark:bg-[#C6B1F8]/18 blur-xl pointer-events-none"
    />
    <GrowyCharacterArtwork className="relative z-10 w-full max-w-[260px] sm:max-w-[310px] mx-auto block select-none" />
  </div>
);

/**
 * Panel oscuro obsidiana iluminado con los 3 pasos y dashboard flotante retroiluminado de Equilibrio.
 */
export const CraftEquilibrioDarkShowcase: React.FC<{
  steps: Array<{ title: string; desc: string }>;
  className?: string;
}> = ({ steps, className = '' }) => (
  <div
    className={`growy-editorial-strip relative overflow-hidden p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center ${className}`}
  >
    {/* Motivo étnico sutil en esquina superior derecha del panel oscuro */}
    <CraftEthnicCornerAccent
      variant="kambiru"
      className="absolute top-0 right-0 w-64 h-36 !text-[#F5BE49] opacity-20"
    />

    {/* Columna izquierda: 3 pasos numerados unidos por línea vertical punteada */}
    <div className="lg:col-span-5 relative space-y-6 z-10">
      <div className="space-y-1">
        <p className="font-editorial italic text-sm text-[#F5BE49]">
          Así de simple es empezar
        </p>
        <p className="text-xs text-[#CEC5D8]">
          En 3 pasos ordenas tu negocio sin planillas enredadas.
        </p>
      </div>

      <div className="relative space-y-6">
        <div
          aria-hidden="true"
          className="absolute left-[18px] top-6 bottom-8 border-l border-dashed border-[#FAF6EF]/30 pointer-events-none"
        />
        {steps.map((step, idx) => (
          <div key={step.title} className="relative z-10 flex items-start gap-4">
            <span className="w-9 h-9 rounded-full bg-[#261E2F] border border-[#F5BE49]/55 text-[#F5BE49] font-display text-sm font-extrabold flex items-center justify-center shrink-0 shadow-[0_0_18px_-4px_rgba(245,190,73,0.45)]">
              {idx + 1}
            </span>
            <div className="space-y-1 pt-0.5">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#FAF6EF] tracking-tight">
                {step.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#CEC5D8] leading-relaxed">
                {step.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* Columna derecha: dashboard flotante crema con retroiluminación suave */}
    <div className="lg:col-span-7 relative z-10">
      <div
        aria-hidden="true"
        className="absolute -inset-4 rounded-[30px] bg-gradient-to-tr from-[#F5BE49]/34 via-[#EAB6C9]/26 to-[#C6B1F8]/36 blur-2xl pointer-events-none"
      />
      <div className="relative rounded-[24px] bg-[#FFFFFF]/97 text-[#18131D] border border-white/85 shadow-[0_30px_60px_-14px_rgba(0,0,0,0.52),0_0_44px_-8px_rgba(245,190,73,0.34)] p-5 sm:p-6 space-y-4 transition-transform duration-200 hover:-translate-y-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#18131D] leading-tight">
              Equilibrio
            </h3>
            <p className="text-xs text-[#524959]">
              Semáforos automáticos · Analista PYME en vivo
            </p>
          </div>
          <span className="font-editorial italic text-xs font-semibold text-[#8C2D43]">
            Aplicación web · $5.990/mes
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#FAF5ED] border border-[rgba(24,19,29,0.1)] p-3">
            <p className="text-[10px] font-semibold text-[#524959]">
              Punto equilibrio
            </p>
            <p className="font-display text-base sm:text-lg font-extrabold text-[#18131D] tabular-nums mt-0.5 leading-tight">
              142 u.
            </p>
            <p className="text-[10px] text-[#524959]">costos cubiertos</p>
          </div>

          <div className="rounded-xl bg-[#FAF5ED] border border-[rgba(24,19,29,0.1)] p-3">
            <p className="text-[10px] font-semibold text-[#524959]">
              Tu meta mes
            </p>
            <p className="font-display text-base sm:text-lg font-extrabold text-[#8C2D43] tabular-nums mt-0.5 leading-tight">
              220 u.
            </p>
            <p className="text-[10px] text-[#524959]">meta ganancia</p>
          </div>

          <div className="rounded-xl bg-[#E9F5EE] border border-[#1E573B]/20 p-3">
            <p className="text-[10px] font-semibold text-[#1E573B]">
              Margen seguro
            </p>
            <p className="font-display text-base sm:text-lg font-extrabold text-[#1E573B] tabular-nums mt-0.5 leading-tight">
              +35%
            </p>
            <p className="text-[10px] text-[#1E573B]">semáforo verde</p>
          </div>
        </div>

        {/* Gráfico SVG iluminado de cruce de costos vs ingresos */}
        <div className="rounded-xl bg-[#F8F2E8] border border-[rgba(24,19,29,0.09)] p-3 sm:p-4">
          <svg viewBox="0 0 420 138" fill="none" className="w-full h-auto block" role="img" aria-label="Vista previa de gráfico punto de equilibrio en Equilibrio">
            <line x1="28" y1="22" x2="398" y2="22" stroke="#18131D" strokeOpacity="0.07" strokeDasharray="3 3" />
            <line x1="28" y1="58" x2="398" y2="58" stroke="#18131D" strokeOpacity="0.07" strokeDasharray="3 3" />
            <line x1="28" y1="94" x2="398" y2="94" stroke="#18131D" strokeOpacity="0.07" strokeDasharray="3 3" />
            <line x1="28" y1="122" x2="398" y2="122" stroke="#18131D" strokeOpacity="0.22" />
            <line x1="28" y1="12" x2="28" y2="122" stroke="#18131D" strokeOpacity="0.22" />

            <polygon points="28,74 28,122 192,66" fill="#EAB6C9" fillOpacity="0.48" />
            <polygon points="192,66 392,16 392,48" fill="#F5BE49" fillOpacity="0.45" />

            <line x1="28" y1="74" x2="392" y2="48" stroke="#8C2D43" strokeWidth="2.2" strokeDasharray="4 3" strokeLinecap="round" />
            <line x1="28" y1="122" x2="392" y2="16" stroke="#18131D" strokeWidth="2.8" strokeLinecap="round" />

            <line x1="192" y1="66" x2="192" y2="122" stroke="#18131D" strokeOpacity="0.3" strokeDasharray="2.5 2.5" />
            <circle cx="192" cy="66" r="12" fill="#F5BE49" fillOpacity="0.36" />
            <circle cx="192" cy="66" r="5" fill="#F5BE49" stroke="#18131D" strokeWidth="2" />

            <text x="192" y="134" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#524959" fontFamily="DM Sans, sans-serif">
              Punto exacto de equilibrio · 142 u.
            </text>
          </svg>
        </div>
      </div>
    </div>
  </div>
);

/**
 * Franja oscura obsidiana de cierre con iluminación suave y cenefa ikat/kambiru.
 */
export const CraftClosingDarkQuote: React.FC<{
  quotePrefix?: string;
  quoteEmphasis?: string;
  className?: string;
}> = ({
  quotePrefix = 'Cuando tus cifras están claras, puedes crear, decidir y proyectar ',
  quoteEmphasis = 'con calma.',
  className = '',
}) => (
  <div className={`growy-editorial-strip relative overflow-hidden ${className}`}>
    <svg
      viewBox="0 0 220 220"
      aria-hidden="true"
      className="absolute -top-8 -left-8 w-44 h-44 text-[#F5BE49] opacity-18 pointer-events-none select-none"
    >
      <circle cx="60" cy="60" r="95" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="3 3" />
      <circle cx="60" cy="60" r="72" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2.5 2.5" />
      <circle cx="60" cy="60" r="48" fill="none" stroke="currentColor" strokeWidth="1.1" />
    </svg>

    <div className="relative z-10 px-6 sm:px-12 lg:px-16 py-12 sm:py-16">
      <blockquote className="font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-extrabold leading-[1.18] tracking-tight text-[#FAF6EF] max-w-4xl text-balance">
        {quotePrefix}
        <em className="font-editorial italic font-semibold text-[#F5BE49] relative inline-block">
          <span>{quoteEmphasis}</span>
          <span
            aria-hidden="true"
            className="block h-[2.5px] w-full bg-[#EAB6C9] rounded-full mt-0.5 opacity-85"
          />
        </em>
      </blockquote>
    </div>

    <div className="bg-[#EFE6DA] dark:bg-[#15111C] border-t border-[rgba(24,19,29,0.16)]">
      <CraftMeanderFretBand compact variant="kambiru" />
    </div>
  </div>
);

export const CraftAuditorStamp: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center px-3.5 py-1 rounded-full bg-[#18131D] text-[#FAF6EF] text-[10px] font-extrabold tracking-[0.12em] uppercase ${className}`}
  >
    Hecho por un contador auditor
  </span>
);

export const CraftHandwrittenNote: React.FC<{
  text?: string;
  className?: string;
}> = ({ text = 'sin jerga financiera', className = '' }) => (
  <span className={`font-hand text-xl font-bold text-[#8C2D43] dark:text-[#F3A1B3] ${className}`}>
    {text}
  </span>
);

export const CraftHeroArchStage: React.FC<{
  children: React.ReactNode;
  variant?: CraftPatternVariant;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`relative w-full max-w-[340px] mx-auto ${className}`}>{children}</div>
);

export const CraftWavyUnderline: React.FC<{
  color?: string;
  className?: string;
}> = ({ color = '#8C2D43', className = '' }) => (
  <svg
    viewBox="0 0 120 8"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`w-full h-1.5 block ${className}`}
  >
    <path
      d="M2 5C28 2 62 7 118 3.5"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const CraftWovenRibbon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <CraftMeanderFretBand compact variant="ikatWeave" className={className} />
);

export const CraftPatternDivider: React.FC<{
  variant?: CraftPatternVariant;
  accentColor?: 'lilac' | 'peach' | 'pink';
  className?: string;
}> = ({ variant = 'ikatWeave', className = '' }) => (
  <CraftMeanderFretBand compact variant={variant} className={`my-2 ${className}`} />
);

export const CraftPatternQuote: React.FC<{
  quote: string;
  author?: string;
  ctaLabel?: string;
  ctaHref?: string;
  variant?: CraftPatternVariant;
  className?: string;
}> = ({ quote, author, ctaLabel, ctaHref, variant = 'leafDiamond', className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const patternId = `quote-pat-${uid}`;
  const filterId = `quote-flt-${uid}`;

  return (
    <div
      className={`growy-dashboard-float relative overflow-hidden px-6 py-8 sm:px-11 sm:py-10 ${className}`}
    >
      <svg
        viewBox="0 0 960 220"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none text-[#18131D] dark:text-[#FAF6EF]"
      >
        <CraftPatternDefs patternId={patternId} filterId={filterId} variant={variant} />
        <rect
          x="0"
          y="0"
          width="960"
          height="220"
          fill={`url(#${patternId})`}
          filter={`url(#${filterId})`}
          opacity="0.065"
        />
      </svg>

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <blockquote className="font-editorial italic text-xl sm:text-2xl leading-snug text-[var(--text-primary)] text-balance">
            &ldquo;{quote}&rdquo;
          </blockquote>
          {author && (
            <p className="text-xs sm:text-sm font-bold text-[var(--sec-text)]">{author}</p>
          )}
        </div>

        {ctaLabel && ctaHref && (
          <a
            href={ctaHref}
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-full border border-[var(--ink-border)] bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] text-xs font-extrabold whitespace-nowrap shrink-0 self-start lg:self-center shadow-xs"
          >
            {ctaLabel}
          </a>
        )}
      </div>
    </div>
  );
};

export const CraftStepCircle: React.FC<{
  stepNumber: string;
  auraBg: string;
}> = ({ stepNumber, auraBg }) => (
  <span
    className="w-11 h-11 rounded-full border border-[var(--ink-border)] flex items-center justify-center font-display tabular-nums text-base font-extrabold text-[#18131D] shrink-0 shadow-xs"
    style={{ backgroundColor: auraBg }}
  >
    {stepNumber}
  </span>
);

export const CraftFinalBand: React.FC<{ className?: string }> = ({ className = '' }) => (
  <CraftClosingDarkQuote className={className} />
);
