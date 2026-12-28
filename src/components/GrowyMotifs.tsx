import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Marca oficial GROWy. (asset oficial provisto por el usuario).
 */
export const GrowyLogoMark: React.FC<{
  showSlogan?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ showSlogan = false, className = '', size = 'md' }) => {
  const logoHeightClass =
    size === 'sm'
      ? 'h-[19px] sm:h-[22px] w-auto'
      : size === 'lg'
        ? 'h-9 sm:h-11 w-auto'
        : 'h-6 sm:h-7 w-auto';

  return (
    <div
      className={`inline-flex flex-col justify-center select-none ${
        showSlogan ? 'gap-1.5' : ''
      } ${className}`}
    >
      <img
        src="/assets/growy-logo-mark.png"
        alt="GROWy."
        decoding="async"
        draggable={false}
        className={`${logoHeightClass} object-contain block dark:invert dark:brightness-110`}
      />

      {showSlogan && (
        <span className="text-[11px] font-semibold tracking-tight text-[var(--text-secondary)] leading-none">
          Impulso el crecimiento de tu negocio
        </span>
      )}
    </div>
  );
};

/**
 * Ícono oficial vectorizado de Equilibrio (figura en balance sobre piedra/punto de apoyo,
 * sin imagen externa), con resplandor Aura y borde de tinta de 2px.
 */
export const EquilibrioProductIcon: React.FC<{
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ size = 'md', className = '' }) => {
  const sizeClass =
    size === 'xs'
      ? 'w-8 h-8 rounded-[10px_12px_10px_11px]'
      : size === 'sm'
        ? 'w-11 h-11 rounded-[12px_15px_13px_14px]'
        : size === 'lg'
          ? 'w-16 h-16 rounded-[18px_22px_20px_21px]'
          : 'w-12 h-12 rounded-[14px_17px_15px_16px]';

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 select-none overflow-hidden border-2 border-[var(--ink-border)] bg-white dark:bg-[#231D2D] ${sizeClass} ${className}`}
      style={{
        background:
          'linear-gradient(135deg, #FFD3B0 0%, #FFD9E5 52%, #E4D9FF 100%)',
      }}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Ícono oficial del producto Equilibrio"
        className="w-[82%] h-[82%] block"
      >
        {/* Piedra / punto de equilibrio */}
        <path
          d="M11 39C14.5 34.8 33.5 34.8 37 39C38 40.2 36.8 42 34.5 42H13.5C11.2 42 10 40.2 11 39Z"
          fill="#FFFDFA"
          stroke="#1B1722"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        {/* Cabeza */}
        <circle cx="24" cy="12" r="4" fill="#1B1722" />
        {/* Brazos extendidos en equilibrio */}
        <path
          d="M9 19.5C14 21 19 20.5 24 19.5C29 20.5 34 21 39 19.5"
          stroke="#1B1722"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
        {/* Torso + pierna de apoyo */}
        <path
          d="M24 18.5V35.5"
          stroke="#1B1722"
          strokeWidth="2.7"
          strokeLinecap="round"
        />
        {/* Pierna flexionada en pose de equilibrio */}
        <path
          d="M24 27L31.5 24.5L26.5 31"
          stroke="#1B1722"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

/** Logo completo del producto Equilibrio (ícono SVG + nombre del producto) */
export const EquilibrioLogoMark: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  className?: string;
}> = ({ size = 'md', subtitle, className = '' }) => {
  const iconSize = size === 'sm' ? 'xs' : size === 'lg' ? 'lg' : 'sm';
  const titleClass =
    size === 'sm'
      ? 'text-sm font-extrabold'
      : size === 'lg'
        ? 'text-2xl font-extrabold'
        : 'text-base font-extrabold';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <EquilibrioProductIcon size={iconSize} />
      <div className="min-w-0 leading-tight">
        <div className="inline-flex items-baseline gap-1.5">
          <span className={`font-display tracking-tight text-[var(--text-primary)] ${titleClass}`}>
            Equilibrio
          </span>
          <span className="font-mono text-[10px] font-bold text-[var(--sec-text)] opacity-80">
            01
          </span>
        </div>
        {subtitle && (
          <span className="text-[11px] font-medium text-[var(--sec-text)] block truncate">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
};

/** Ornamento fino: sol */
export const BohoSunMotif: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7 text-[var(--gold-motif)]',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M7 24H29" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path
      d="M11 24C11 20.134 14.134 17 18 17C21.866 17 25 20.134 25 24"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <path
      d="M18 9V12.5M10.5 12.5L13 15M25.5 12.5L23 15M7 18.5L10 19.5M29 18.5L26 19.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

/** Ornamento fino: luna creciente */
export const BohoMoonMotif: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7 text-[var(--sec-text)]',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M22.5 24.8C17.2 24.8 13 20.6 13 15.3C13 12.6 14.1 10.1 16 8.4C11.4 9.1 8 13 8 17.8C8 23.1 12.3 27.4 17.6 27.4C21.5 27.4 24.9 25 26.4 21.6C25.2 23.6 24 24.8 22.5 24.8Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M25.5 10V13.5M23.75 11.75H27.25"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

/** Ornamento fino: hoja botánica */
export const BohoLeafMotif: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7 text-[var(--pos-text)]',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M18 28V11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path
      d="M18 11C18 11 25.5 11.5 26.5 18.5C27 22.2 22.5 25 18 24.5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M18 14C18 14 10.5 14.5 9.5 21C9 24.5 13.5 26.8 18 26.2"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M18 18.5L22.5 16M18 21.5L13.5 19"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Mascota oficial GROWy. (versión 3D oficial):
 * personaje lila con brote verde de dos hojas en equilibrio sobre una moneda $,
 * sosteniendo una ampolleta creativa y monedas doradas de crecimiento.
 */
export const GrowyCharacterArtwork: React.FC<{ className?: string }> = ({
  className = 'w-full max-w-[360px] mx-auto block select-none',
}) => {
  const prefersReducedMotion = useReducedMotion();
  // 0: WebP con fallback declarado · 1: PNG directo · 2: PNG sin caché · 3: no disponible
  const [fallbackStage, setFallbackStage] = useState<0 | 1 | 2 | 3>(0);

  const imgProps = {
    alt: 'Mascota oficial de GROWy.: personaje lila con brote de dos hojas sobre una moneda dorada, sosteniendo una ampolleta de idea y monedas de crecimiento',
    width: 556,
    height: 580,
    loading: 'eager' as const,
    decoding: 'async' as const,
    fetchPriority: 'high' as const,
    draggable: false,
    className:
      'relative z-10 w-full h-auto block select-none pointer-events-none object-contain drop-shadow-[0_18px_28px_rgba(23,19,15,0.2)]',
  };

  return (
    <motion.div
      className={`relative aspect-[556/580] flex items-center justify-center ${className}`}
      initial={prefersReducedMotion ? false : { y: 4 }}
      animate={prefersReducedMotion ? undefined : { y: -5 }}
      transition={{
        duration: 3.1,
        repeat: Infinity,
        repeatType: 'mirror',
        ease: 'easeInOut',
      }}
      style={{ willChange: 'transform' }}
    >
      <span
        aria-hidden="true"
        className="hidden dark:block absolute inset-3 rounded-full pointer-events-none blur-xl opacity-75"
        style={{
          background:
            'radial-gradient(circle, rgba(250,246,239,0.44) 0%, rgba(195,177,240,0.22) 56%, rgba(195,177,240,0) 78%)',
        }}
      />
      {fallbackStage === 0 ? (
        <picture className="relative z-10 block w-full h-auto">
          <source srcSet="/assets/mascot/mascota-base.webp" type="image/webp" />
          <img
            key="hero-mascot-webp"
            src="/assets/mascot/mascota-base.png"
            {...imgProps}
            onError={() => setFallbackStage(1)}
          />
        </picture>
      ) : fallbackStage === 1 ? (
        <img
          key="hero-mascot-png"
          src="/assets/mascot/mascota-base.png"
          {...imgProps}
          onError={() => setFallbackStage(2)}
        />
      ) : fallbackStage === 2 ? (
        <img
          key="hero-mascot-retry"
          src="/assets/mascot/mascota-base.png?v=4"
          {...imgProps}
          onError={() => setFallbackStage(3)}
        />
      ) : null}
    </motion.div>
  );
};

/** Doodle estilo mascota (contorno tinta #1B1722 y acento Aura): ampolleta creativa */
export const DoodleIdeaMotif: React.FC<{ className?: string }> = ({
  className = 'w-9 h-9',
}) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <path
      d="M20 7C14.48 7 10 11.48 10 17C10 20.5 11.9 23.4 14.5 25.1V28.5C14.5 29.6 15.4 30.5 16.5 30.5H23.5C24.6 30.5 25.5 29.6 25.5 28.5V25.1C28.1 23.4 30 20.5 30 17C30 11.48 25.52 7 20 7Z"
      fill="#FFD3B0"
      stroke="#1B1722"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M16 34H24" stroke="#1B1722" strokeWidth="2.2" strokeLinecap="round" />
    <path
      d="M17.5 17C18.3 15.6 21.7 15.6 22.5 17"
      stroke="#1B1722"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M20 2V4.2M7 17H4.5M35.5 17H33M10.5 7.5L8.8 5.8M29.5 7.5L31.2 5.8"
      stroke="#1B1722"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

/** Doodle estilo mascota: brote y cimientos estables */
export const DoodleSproutMotif: React.FC<{ className?: string }> = ({
  className = 'w-9 h-9',
}) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    <path d="M20 33V16" stroke="#1B1722" strokeWidth="2.2" strokeLinecap="round" />
    <path
      d="M20 18C20 11.5 26 8 32 9C32.5 15.5 27.5 20.5 20 18Z"
      fill="#6FAE8A"
      stroke="#1B1722"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path
      d="M20 21C20 15.5 14 12.5 8 13.5C7.5 19.5 12.5 23.5 20 21Z"
      fill="#FF9EBB"
      stroke="#1B1722"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <ellipse
      cx="20"
      cy="33"
      rx="10"
      ry="3.2"
      fill="#E4D9FF"
      stroke="#1B1722"
      strokeWidth="2.2"
    />
  </svg>
);

/** Doodle estilo mascota: destello naranja Aura */
export const DoodleSparkleMotif: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8',
}) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <path
      d="M18 4L21.2 14.8L32 18L21.2 21.2L18 32L14.8 21.2L4 18L14.8 14.8L18 4Z"
      fill="#FF8A3D"
      stroke="#1B1722"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const BohoArchDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <GrowyDivider className={className} />
);

/**
 * Ilustración editorial original de GROWy: 100% SVG.
 */
export const GrowyHeroIllustration: React.FC<{ className?: string }> = ({
  className = 'w-full max-w-[300px] mx-auto',
}) => (
  <svg
    viewBox="0 0 320 270"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Ilustración editorial financiera de GROWy con personaje, billetera, tarjetas y metas de venta"
  >
    <circle
      cx="170"
      cy="126"
      r="68"
      fill="#FFD9E5"
      fillOpacity="0.88"
      className="growy-breathe"
    />
    <g className="growy-float-a">
      <circle
        cx="148"
        cy="34"
        r="13"
        fill="#FFD3B0"
        stroke="currentColor"
        strokeWidth="2"
        className="text-[#1B1722] dark:text-[#FFFDFA]"
      />
      <text
        x="148"
        y="39"
        textAnchor="middle"
        fontSize="13"
        fontWeight="700"
        fill="#1B1722"
        fontFamily="DM Sans, sans-serif"
      >
        $
      </text>
    </g>
    <g
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-[#1B1722] dark:text-[#FFFDFA] growy-float-b"
    >
      <path d="M28 48H37L43 72H72L77 54H40" />
      <circle cx="47" cy="80" r="3" />
      <circle cx="67" cy="80" r="3" />
    </g>
    <path
      d="M236 122L239 128L245 131L239 134L236 140L233 134L227 131L233 128L236 122Z"
      fill="#FF8A3D"
      stroke="currentColor"
      strokeWidth="1.4"
      className="text-[#1B1722] dark:text-[#FFFDFA] growy-twinkle"
    />
  </svg>
);

export const GrowyEmptyStateIllustration: React.FC<{ className?: string }> = ({
  className = 'w-24 h-24 mx-auto',
}) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="60" cy="60" r="44" style={{ fill: 'var(--aura-lilac)' }} className="growy-breathe" />
    <circle cx="76" cy="46" r="20" style={{ fill: 'var(--aura-peach)' }} fillOpacity="0.8" />
    <g
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-[var(--ink-stroke)]"
    >
      <rect
        x="30"
        y="46"
        width="60"
        height="40"
        rx="9"
        style={{ fill: 'var(--bg-surface)' }}
      />
      <path d="M40 72L52 60L62 67L78 52" />
      <path d="M71 52H78V59" />
      <circle cx="38" cy="30" r="7" style={{ fill: 'var(--aura-orange)' }} className="growy-float-a" />
    </g>
  </svg>
);

export const GrowyDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center gap-4 py-1 ${className}`} aria-hidden="true">
    <div className="h-[2px] flex-1 bg-[var(--ink-border)]" />
    <div className="flex items-center gap-1.5">
      <span className="w-2.5 h-2.5 rounded-full bg-[#FF8A3D] border border-[var(--ink-border)]" />
      <span className="w-2.5 h-2.5 rounded-full bg-[#6B47D6] border border-[var(--ink-border)]" />
      <span className="w-2.5 h-2.5 rounded-full bg-[#FF9EBB] border border-[var(--ink-border)]" />
    </div>
    <div className="h-[2px] flex-1 bg-[var(--ink-border)]" />
  </div>
);
