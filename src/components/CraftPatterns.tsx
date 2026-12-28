import React, { useId } from 'react';
import { GrowyCharacterArtwork } from './GrowyMotifs';

export type CraftPatternVariant =
  | 'leafDiamond'
  | 'fanBrush'
  | 'ikatWeave'
  | 'kambiru'
  | 'spiralHand';

interface CraftPatternDefsProps {
  patternId: string;
  filterId: string;
  variant: CraftPatternVariant;
}

/**
 * Filtros de grabado artesanal (feTurbulence + feDisplacementMap) y patrones SVG en tinta
 * inspirados en simbología étnica y estampado manual:
 * - leafDiamond: hojas curvadas punteadas + rombos concéntricos
 * - fanBrush: abanicos concéntricos con trazo de pincel tipo sello
 * - ikatWeave: chevrones, rombos y columnas de puntos deshilachados
 * - kambiru: doble fila de greca/espiral cuadrada tallada (Simbología Iku · Kambiru)
 * - spiralHand: espirales gruesas y manos estilizadas de sello en tinta desgastada
 */
const CraftPatternDefs: React.FC<CraftPatternDefsProps> = ({
  patternId,
  filterId,
  variant,
}) => (
  <defs>
    <filter id={filterId} x="-8%" y="-8%" width="116%" height="116%">
      <feTurbulence
        type="fractalNoise"
        baseFrequency="0.062"
        numOctaves={3}
        seed={11}
        result="noise"
      />
      <feDisplacementMap
        in="SourceGraphic"
        in2="noise"
        scale="1.85"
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
        <g stroke="currentColor" fill="none" strokeLinecap="square" strokeLinejoin="miter">
          <line x1="0" y1="3.5" x2="64" y2="3.5" strokeWidth="1.2" opacity="0.45" />
          <line x1="0" y1="50.5" x2="64" y2="50.5" strokeWidth="1.2" opacity="0.45" />
          {[0, 32].map((ox) => (
            <g key={`top-${ox}`} transform={`translate(${ox} 7)`}>
              <path
                d="M3 16V4H26V17H10V9H20V13H15"
                strokeWidth="2.8"
              />
            </g>
          ))}
          <line
            x1="0"
            y1="27"
            x2="64"
            y2="27"
            strokeWidth="1.8"
            strokeDasharray="3 2.5"
            opacity="0.62"
          />
          {[-16, 16, 48].map((ox) => (
            <g key={`bot-${ox}`} transform={`translate(${ox} 30)`}>
              <path
                d="M27 3V16H4V3H20V11H10V7H15"
                strokeWidth="2.8"
              />
            </g>
          ))}
        </g>
      </pattern>
    )}

    {variant === 'spiralHand' && (
      <pattern id={patternId} width="96" height="68" patternUnits="userSpaceOnUse">
        <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Espiral gruesa estilo sello */}
          <path
            d="M22 36C22 31.5 26 29 29.5 31.5C33.5 34.5 31 41.5 25 43C17 45 10.5 37.5 13 29C15.8 19.5 27.5 16.5 35 22.5C41.5 27.8 40.5 38.5 34 45"
            strokeWidth="3.2"
          />
          <circle cx="23.5" cy="35" r="2.2" fill="currentColor" stroke="none" />

          {/* Mano estilizada en trazo de sello */}
          <g transform="translate(52 12)">
            <path
              d="M6 25V12.5M12 22V7M18 22V5M24 23.5V9M30 27V16"
              strokeWidth="3.2"
            />
            <path
              d="M6 25C6 34 11.5 41 18.5 41C25.5 41 30 35 30 27"
              strokeWidth="3"
            />
            <circle cx="18" cy="31" r="2.4" fill="currentColor" stroke="none" />
          </g>

          {/* Greca cuadrada auxiliar */}
          <path d="M44 8H50V14H46" strokeWidth="1.7" opacity="0.55" />
          <path d="M4 58H12V52H7" strokeWidth="1.7" opacity="0.55" />
        </g>
      </pattern>
    )}
  </defs>
);

/**
 * Cenefa xilográfica modular (soporta los 5 motivos étnicos artesanales).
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
      className={`w-full overflow-hidden select-none pointer-events-none text-[#17130F] dark:text-[#E5DBCF] ${className}`}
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
          opacity={variant === 'kambiru' || variant === 'spiralHand' ? '0.68' : '0.54'}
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
}> = ({ variant = 'spiralHand', opacity = 0.09, className = '' }) => {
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
      className={`pointer-events-none select-none text-[#17130F] dark:text-[#FAF6EF] ${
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
        className={`w-11 h-11 rounded-full bg-[#F2B632] border border-[rgba(23,19,15,0.28)] inline-flex items-center justify-center shrink-0 shadow-[0_8px_18px_-6px_rgba(242,182,50,0.68)] ${className}`}
      >
        <svg viewBox="0 0 36 36" fill="none" className="w-7 h-7 text-[#17130F]">
          <path
            d="M18 18C18 15.5 20.5 14 22.5 15.5C25 17.5 23.5 22 19.5 23C14 24.5 10 19.5 11.5 14C13.2 8 20.8 6.5 25.5 10.5C29.5 14 29 21 25 25.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="18" cy="18" r="2" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (variant === 'hand-pink') {
    return (
      <span
        aria-hidden="true"
        className={`w-11 h-11 rounded-full bg-[#F4B4C8] border border-[rgba(23,19,15,0.28)] inline-flex items-center justify-center shrink-0 shadow-[0_8px_18px_-6px_rgba(244,180,200,0.75)] ${className}`}
      >
        <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6 text-[#17130F]">
          <path
            d="M11 21V13.5C11 12.4 11.9 11.5 13 11.5C14.1 11.5 15 12.4 15 13.5V16M15 16V10.5C15 9.4 15.9 8.5 17 8.5C18.1 8.5 19 9.4 19 10.5V16M19 16V11C19 9.9 19.9 9 21 9C22.1 9 23 9.9 23 11V17.5C23 17.5 25 16 26.2 17C27.2 17.8 26.5 19.8 25 21.8C23.5 24 21 26.5 17.5 26.5C13.6 26.5 11 24.2 11 21Z"
            stroke="currentColor"
            strokeWidth="1.95"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="21" r="1.6" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (variant === 'fret-lilac') {
    return (
      <span
        aria-hidden="true"
        className={`w-11 h-11 rounded-full bg-[#C3B1F0] border border-[rgba(23,19,15,0.28)] inline-flex items-center justify-center shrink-0 shadow-[0_8px_18px_-6px_rgba(195,177,240,0.8)] ${className}`}
      >
        <svg viewBox="0 0 36 36" fill="none" className="w-6 h-6 text-[#17130F]">
          <rect x="8" y="8" width="20" height="20" rx="2" stroke="currentColor" strokeWidth="1.7" strokeDasharray="2.5 2" />
          <path d="M12 24V12H24V20H16V15H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  if (variant === 'dot-circle') {
    return (
      <span
        aria-hidden="true"
        className={`w-9 h-9 rounded-full bg-[#F9D8E3] border border-[rgba(23,19,15,0.24)] inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <svg viewBox="0 0 28 28" fill="none" className="w-5 h-5 text-[#17130F]">
          <circle cx="14" cy="14" r="8" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
          <circle cx="14" cy="14" r="3.5" fill="#7A1F2B" />
        </svg>
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`w-9 h-9 rounded-xl bg-[#FAE4B0] border border-[rgba(23,19,15,0.24)] inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <svg viewBox="0 0 28 28" fill="none" className="w-5 h-5 text-[#17130F]">
        <path
          d="M7 21V7H21V17H11V11H16V14"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeDasharray="2.2 1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
};

/**
 * Ilustración de la mascota Growy para el Hero:
 * conserva exactamente la ilustración oficial sin alterar sus colores ni forma,
 * rodeada de un resplandor cálido multicapa en naranjo, rosado y burdeos.
 */
export const CraftHeroSpecimenCard: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    className={`relative w-full max-w-[340px] sm:max-w-[400px] lg:max-w-[420px] mx-auto py-3 sm:py-5 flex flex-col items-center justify-center ${className}`}
  >
    {/* Halo cálido multicapa que integra la mascota con la paleta de marca */}
    <div
      aria-hidden="true"
      className="absolute -inset-4 rounded-full bg-[radial-gradient(circle_at_38%_30%,rgba(242,154,82,0.42)_0%,rgba(244,180,200,0.36)_40%,rgba(195,177,240,0.26)_64%,transparent_100%)] blur-2xl pointer-events-none"
    />
    <div
      aria-hidden="true"
      className="absolute inset-6 sm:inset-7 rounded-full bg-white/80 dark:bg-[#C3B1F0]/22 blur-xl pointer-events-none"
    />
    {/* Círculo sutil detrás de la mascota para enmarcarla sin competir con el titular */}
    <div
      aria-hidden="true"
      className="absolute w-[74%] aspect-square rounded-full border border-[rgba(122,31,43,0.12)] dark:border-[#EFE6D6]/15 bg-[radial-gradient(circle_at_50%_42%,rgba(255,253,248,0.88)_0%,rgba(239,230,214,0.35)_70%,transparent_100%)] dark:bg-[radial-gradient(circle_at_50%_42%,rgba(195,177,240,0.18)_0%,rgba(23,19,15,0)_72%)] pointer-events-none"
    />
    <GrowyCharacterArtwork className="relative z-10 w-full max-w-[270px] sm:max-w-[340px] lg:max-w-[375px] mx-auto block select-none" />
    {/* Sombra de apoyo suave debajo de la moneda dorada */}
    <div
      aria-hidden="true"
      className="relative z-0 -mt-3 w-[54%] h-4 rounded-full bg-[#17130F]/18 dark:bg-black/45 blur-md pointer-events-none"
    />
  </div>
);

/**
 * Panel oscuro obsidiana iluminado con luces burdeos y moradas, los 3 pasos
 * y maqueta tipo aplicación de "Equilibrio" sobre panel oscuro retroiluminado.
 */
export const CraftEquilibrioDarkShowcase: React.FC<{
  steps: Array<{ title: string; desc: string }>;
  className?: string;
}> = ({ steps, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const pointGlowId = `eq-point-glow-${uid}`;
  const lineGlowId = `eq-line-glow-${uid}`;

  return (
    <div
      className={`growy-editorial-strip relative overflow-hidden p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center ${className}`}
    >
      {/* Luces ambientales burdeos y moradas + motivo étnico en tinta */}
      <div
        aria-hidden="true"
        className="absolute -top-24 right-8 w-80 h-80 rounded-full bg-[#7A1F2B]/45 blur-[90px] pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 left-8 w-80 h-80 rounded-full bg-[#5B3FA8]/40 blur-[90px] pointer-events-none"
      />
      <CraftEthnicCornerAccent
        variant="spiralHand"
        className="absolute top-0 right-0 w-72 h-40 !text-[#F2B632] opacity-[0.14]"
      />

      {/* Columna izquierda: 3 pasos numerados unidos por línea vertical punteada */}
      <div className="lg:col-span-5 relative space-y-6 z-10">
        <div className="space-y-1.5">
          <p className="growy-eyebrow-serif text-sm sm:text-base uppercase text-[#F2B632]">
            Así de simple es empezar
          </p>
          <p className="text-xs sm:text-sm text-[#D6CCD9]">
            En 3 pasos ordenas tu negocio sin planillas enredadas.
          </p>
        </div>

        <div className="relative space-y-6">
          <div
            aria-hidden="true"
            className="absolute left-[18px] top-6 bottom-8 border-l border-dashed border-[#EFE6D6]/30 pointer-events-none"
          />
          {steps.map((step, idx) => (
            <div key={step.title} className="relative z-10 flex items-start gap-4">
              <span className="w-9 h-9 rounded-full bg-[#241A29] border border-[#F2B632]/65 text-[#F2B632] font-display text-sm font-extrabold flex items-center justify-center shrink-0 shadow-[0_0_22px_-3px_rgba(242,182,50,0.5)]">
                {idx + 1}
              </span>
              <div className="space-y-1 pt-0.5">
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#FAF6EF] tracking-tight">
                  {step.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#D6CCD9] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Columna derecha: maqueta tipo aplicación de Equilibrio sobre panel oscuro con luces burdeos y moradas */}
      <div className="lg:col-span-7 relative z-10">
        <div
          aria-hidden="true"
          className="absolute -inset-5 rounded-[34px] bg-[radial-gradient(circle_at_24%_22%,rgba(122,31,43,0.68)_0%,rgba(91,63,168,0.55)_48%,rgba(242,154,82,0.22)_100%)] blur-2xl pointer-events-none"
        />

        <div className="relative rounded-[26px] bg-[linear-gradient(155deg,rgba(32,23,41,0.94)_0%,rgba(19,15,24,0.97)_100%)] backdrop-blur-xl text-[#FAF6EF] border border-[#F4B4C8]/28 shadow-[0_32px_68px_-14px_rgba(0,0,0,0.78),0_0_48px_-10px_rgba(122,31,43,0.55),inset_0_1px_0_rgba(255,255,255,0.16)] p-5 sm:p-6 space-y-4 transition-transform duration-200 hover:-translate-y-1">
          {/* Cabecera tipo app con etiqueta clara de Datos de ejemplo */}
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#FAF6EF] leading-tight">
                  Equilibrio
                </h3>
                <span className="growy-eyebrow-serif text-xs sm:text-[13px] uppercase text-[#F4B4C8]">
                  · Datos de ejemplo
                </span>
              </div>
              <p className="text-xs text-[#CEC5D8]">
                Semáforos automáticos · Analista PYME en vivo
              </p>
            </div>
            <span className="growy-eyebrow-serif text-xs sm:text-sm text-[#F2B632]">
              Aplicación web · $5.990/mes · $49.990/año
            </span>
          </div>

          {/* Tres indicadores clave */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-white/[0.06] border border-white/14 p-3 backdrop-blur-xs">
              <p className="text-[10px] font-semibold text-[#CEC5D8]">
                Punto equilibrio
              </p>
              <p className="font-display text-base sm:text-lg font-extrabold text-[#FAF6EF] tabular-nums mt-0.5 leading-tight">
                142 u.
              </p>
              <p className="text-[10px] text-[#CEC5D8]">costos cubiertos</p>
            </div>

            <div className="rounded-2xl bg-[#7A1F2B]/32 border border-[#F4B4C8]/25 p-3 backdrop-blur-xs">
              <p className="text-[10px] font-semibold text-[#F4B4C8]">
                Tu meta mes
              </p>
              <p className="font-display text-base sm:text-lg font-extrabold text-[#FAF6EF] tabular-nums mt-0.5 leading-tight">
                220 u.
              </p>
              <p className="text-[10px] text-[#E6DCEB]">meta ganancia</p>
            </div>

            <div className="rounded-2xl bg-[#5B3FA8]/32 border border-[#C3B1F0]/30 p-3 backdrop-blur-xs">
              <p className="text-[10px] font-semibold text-[#C3B1F0]">
                Margen seguro
              </p>
              <p className="font-display text-base sm:text-lg font-extrabold text-[#F2B632] tabular-nums mt-0.5 leading-tight">
                +35%
              </p>
              <p className="text-[10px] text-[#E6DCEB]">sobre equilibrio</p>
            </div>
          </div>

          {/* Gráfico oscuro: zona pérdida en rosado, zona ganancia en amarillo y punto de cruce brillante */}
          <div className="rounded-2xl bg-[#110D17]/88 border border-white/12 p-3 sm:p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-[#CEC5D8]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#F4B4C8]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F4B4C8]" />
                  <span>Zona de pérdida</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#F2B632]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F2B632]" />
                  <span>Zona de ganancia</span>
                </span>
              </div>
              <span className="text-[10px] text-[#CEC5D8]">Datos de ejemplo</span>
            </div>

            <svg
              viewBox="0 0 420 144"
              fill="none"
              className="w-full h-auto block"
              role="img"
              aria-label="Maqueta de gráfico Equilibrio con datos de ejemplo: cruce brillante de ventas sobre costos, zona de pérdida en rosado y zona de ganancia en amarillo"
            >
              <defs>
                <filter id={pointGlowId} x="-120%" y="-120%" width="340%" height="340%">
                  <feGaussianBlur stdDeviation="5.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id={lineGlowId} x="-15%" y="-15%" width="130%" height="130%">
                  <feGaussianBlur stdDeviation="2.2" result="lineBlur" />
                  <feMerge>
                    <feMergeNode in="lineBlur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              <line x1="28" y1="22" x2="398" y2="22" stroke="#FAF6EF" strokeOpacity="0.08" strokeDasharray="3 3" />
              <line x1="28" y1="58" x2="398" y2="58" stroke="#FAF6EF" strokeOpacity="0.08" strokeDasharray="3 3" />
              <line x1="28" y1="94" x2="398" y2="94" stroke="#FAF6EF" strokeOpacity="0.08" strokeDasharray="3 3" />
              <line x1="28" y1="122" x2="398" y2="122" stroke="#FAF6EF" strokeOpacity="0.24" />
              <line x1="28" y1="12" x2="28" y2="122" stroke="#FAF6EF" strokeOpacity="0.24" />

              {/* Zona de pérdida en rosado (#F4B4C8) */}
              <polygon points="28,76 28,122 192,66" fill="#F4B4C8" fillOpacity="0.32" />
              {/* Zona de ganancia en amarillo (#F2B632) */}
              <polygon points="192,66 392,16 392,48" fill="#F2B632" fillOpacity="0.34" />

              {/* Línea de costos totales */}
              <line
                x1="28"
                y1="76"
                x2="392"
                y2="48"
                stroke="#F4B4C8"
                strokeWidth="2.3"
                strokeDasharray="4.5 3.5"
                strokeLinecap="round"
              />
              {/* Línea de ventas luminosa */}
              <line
                x1="28"
                y1="122"
                x2="392"
                y2="16"
                stroke="#F2B632"
                strokeWidth="2.8"
                strokeLinecap="round"
                filter={`url(#${lineGlowId})`}
              />

              {/* Guía vertical al punto de equilibrio */}
              <line x1="192" y1="66" x2="192" y2="122" stroke="#F2B632" strokeOpacity="0.45" strokeDasharray="2.5 2.5" />

              {/* Punto de equilibrio brillante */}
              <circle cx="192" cy="66" r="15" fill="#F2B632" fillOpacity="0.24" />
              <circle cx="192" cy="66" r="9.5" fill="#F2B632" fillOpacity="0.45" filter={`url(#${pointGlowId})`} />
              <circle cx="192" cy="66" r="5" fill="#FFF8DC" stroke="#F2B632" strokeWidth="2.2" />

              <text x="82" y="101" textAnchor="middle" fontSize="9" fontWeight="700" fill="#F4B4C8" fontFamily="DM Sans, sans-serif">
                Pérdida
              </text>
              <text x="336" y="34" textAnchor="middle" fontSize="9" fontWeight="700" fill="#F2B632" fontFamily="DM Sans, sans-serif">
                Ganancia
              </text>
              <text x="192" y="137" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#FAF6EF" fontFamily="DM Sans, sans-serif">
                Punto de equilibrio · 142 u. (datos de ejemplo)
              </text>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Franja oscura obsidiana de cierre con luces burdeos/moradas y cenefa Kambiru.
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
    <CraftEthnicCornerAccent
      variant="spiralHand"
      className="absolute -top-2 -left-4 w-56 h-36 !text-[#F2B632] opacity-[0.14]"
    />

    <div className="relative z-10 px-6 sm:px-12 lg:px-16 py-12 sm:py-16">
      <blockquote className="font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-extrabold leading-[1.18] tracking-tight text-[#FAF6EF] max-w-4xl text-balance">
        {quotePrefix}
        <em className="font-editorial italic font-semibold text-[#F2B632] relative inline-block">
          <span>{quoteEmphasis}</span>
          <span
            aria-hidden="true"
            className="block h-[2.5px] w-full bg-[#F4B4C8] rounded-full mt-0.5 opacity-90"
          />
        </em>
      </blockquote>
    </div>

    <div className="bg-[#EFE6D6] dark:bg-[#15111C] border-t border-[rgba(23,19,15,0.16)]">
      <CraftMeanderFretBand compact variant="kambiru" />
    </div>
  </div>
);

export const CraftAuditorStamp: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`inline-flex items-center px-3.5 py-1 rounded-full bg-[#17130F] text-[#FAF6EF] text-[10px] font-extrabold tracking-[0.12em] uppercase ${className}`}
  >
    Hecho por un contador auditor
  </span>
);

export const CraftHandwrittenNote: React.FC<{
  text?: string;
  className?: string;
}> = ({ text = 'sin jerga financiera', className = '' }) => (
  <span className={`font-hand text-xl font-bold text-[#7A1F2B] dark:text-[#F4B4C8] ${className}`}>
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
}> = ({ color = '#7A1F2B', className = '' }) => (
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
}> = ({ variant = 'kambiru', className = '' }) => (
  <CraftMeanderFretBand compact variant={variant} className={`my-2 ${className}`} />
);

export const CraftPatternQuote: React.FC<{
  quote: string;
  author?: string;
  ctaLabel?: string;
  ctaHref?: string;
  variant?: CraftPatternVariant;
  className?: string;
}> = ({ quote, author, ctaLabel, ctaHref, variant = 'spiralHand', className = '' }) => {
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
        className="absolute inset-0 w-full h-full pointer-events-none text-[#17130F] dark:text-[#FAF6EF]"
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
            <p className="growy-eyebrow-serif text-sm sm:text-base uppercase text-[var(--editorial-crimson)]">
              {author}
            </p>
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
    className="w-11 h-11 rounded-full border border-[var(--ink-border)] flex items-center justify-center font-display tabular-nums text-base font-extrabold text-[#17130F] shrink-0 shadow-xs"
    style={{ backgroundColor: auraBg }}
  >
    {stepNumber}
  </span>
);

export const CraftFinalBand: React.FC<{ className?: string }> = ({ className = '' }) => (
  <CraftClosingDarkQuote className={className} />
);
