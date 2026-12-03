import React from 'react';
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
        src="/assets/aistudio/image_e8b7052f.png"
        alt="GROWy."
        decoding="async"
        draggable={false}
        className={`${logoHeightClass} object-contain block mix-blend-multiply contrast-[1.18] brightness-[1.03] dark:invert dark:mix-blend-screen dark:contrast-[1.18] dark:brightness-[1.03]`}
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
 * Mascota oficial GROWy. 100% vectorizada en SVG (sin imágenes externas):
 * personaje lila con brote verde de dos hojas en equilibrio sobre una moneda $,
 * sosteniendo una ampolleta creativa y monedas doradas de crecimiento, con resplandor
 * difuso naranja-rosa-lila detrás de la mascota.
 */
export const GrowyCharacterArtwork: React.FC<{ className?: string }> = ({
  className = 'w-full max-w-[330px] mx-auto block select-none',
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      className={`relative ${className}`}
      initial={prefersReducedMotion ? false : { y: 3 }}
      animate={prefersReducedMotion ? undefined : { y: -4 }}
      transition={{
        duration: 2.8,
        repeat: Infinity,
        repeatType: 'mirror',
        ease: 'easeInOut',
      }}
      style={{ willChange: 'transform' }}
    >
      <svg
        viewBox="0 0 320 310"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Mascota oficial de GROWy.: personaje lila con brote de dos hojas en equilibrio sobre una moneda, sosteniendo una ampolleta de idea y monedas de crecimiento"
        className="relative z-10 w-full h-auto block select-none"
      >
        {/* Moneda pequeña flotante izquierda */}
        <g className="growy-float-a">
          <circle
            cx="54"
            cy="68"
            r="16"
            fill="#FFD3B0"
            stroke="#1B1722"
            strokeWidth="2.4"
          />
          <circle
            cx="54"
            cy="68"
            r="11"
            fill="#FF8A3D"
            fillOpacity="0.35"
            stroke="#1B1722"
            strokeWidth="1.4"
          />
          <text
            x="54"
            y="73"
            textAnchor="middle"
            fontSize="14"
            fontWeight="800"
            fill="#1B1722"
            fontFamily="DM Sans, sans-serif"
          >
            $
          </text>
        </g>

        {/* Tarjeta mini gráfico flotante derecha */}
        <g transform="translate(244 74) rotate(8)" className="growy-float-c">
          <rect
            x="0"
            y="0"
            width="44"
            height="36"
            rx="8"
            fill="#FFFDFA"
            stroke="#1B1722"
            strokeWidth="2.3"
          />
          <rect x="8" y="20" width="6" height="10" rx="1.5" fill="#FF9EBB" stroke="#1B1722" strokeWidth="1.4" />
          <rect x="19" y="14" width="6" height="16" rx="1.5" fill="#FF8A3D" stroke="#1B1722" strokeWidth="1.4" />
          <rect x="30" y="9" width="6" height="21" rx="1.5" fill="#6B47D6" stroke="#1B1722" strokeWidth="1.4" />
        </g>

        {/* Destellos de 4 puntas */}
        <path
          d="M236 42L239.5 50.5L248 54L239.5 57.5L236 66L232.5 57.5L224 54L232.5 50.5L236 42Z"
          fill="#FF8A3D"
          stroke="#1B1722"
          strokeWidth="1.8"
          strokeLinejoin="round"
          className="growy-twinkle"
        />
        <path
          d="M278 148L280.5 154L286.5 156.5L280.5 159L278 165L275.5 159L269.5 156.5L275.5 154L278 148Z"
          fill="#FF9EBB"
          stroke="#1B1722"
          strokeWidth="1.6"
          strokeLinejoin="round"
          className="growy-twinkle"
          style={{ animationDelay: '1.2s' }}
        />

        {/* Sombra sutil bajo la moneda base */}
        <ellipse
          cx="160"
          cy="288"
          rx="62"
          ry="10"
          fill="#E4D9FF"
          stroke="#1B1722"
          strokeWidth="2"
        />

        {/* Gran moneda base ($) en equilibrio */}
        <g>
          <circle
            cx="160"
            cy="242"
            r="44"
            fill="#FFD3B0"
            stroke="#1B1722"
            strokeWidth="2.8"
          />
          <circle
            cx="160"
            cy="242"
            r="35"
            fill="#FF8A3D"
            fillOpacity="0.32"
            stroke="#1B1722"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <text
            x="160"
            y="256"
            textAnchor="middle"
            fontSize="38"
            fontWeight="800"
            fill="#1B1722"
            fontFamily="DM Sans, sans-serif"
          >
            $
          </text>
        </g>

        {/* Pies coral equilibrándose sobre la moneda */}
        <path
          d="M142 184V198C142 203 132 203 128 199.5"
          stroke="#1B1722"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <ellipse
          cx="134"
          cy="201"
          rx="11"
          ry="5.5"
          fill="#FF9EBB"
          stroke="#1B1722"
          strokeWidth="2.4"
        />
        <path
          d="M178 184V198C178 203 188 203 192 199.5"
          stroke="#1B1722"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <ellipse
          cx="186"
          cy="201"
          rx="11"
          ry="5.5"
          fill="#FF9EBB"
          stroke="#1B1722"
          strokeWidth="2.4"
        />

        {/* Cuerpo en forma de pera lila (#E4D9FF) con contorno tinta #1B1722 */}
        <path
          d="M160 72C184 72 196 92 200 116C205 142 214 164 198 182C186 195 134 195 122 182C106 164 115 142 120 116C124 92 136 72 160 72Z"
          fill="#E4D9FF"
          stroke="#1B1722"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />

        {/* Sombrero de brote con 2 hojas verdes */}
        <g>
          <path
            d="M160 72V44"
            stroke="#1B1722"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M160 54C160 40 176 31 192 35C194 49 180 60 160 54Z"
            fill="#7CC69B"
            stroke="#1B1722"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M164 50C173 45 181 42 187 40"
            stroke="#1B1722"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M160 58C160 46 144 37 128 41C126 54 140 64 160 58Z"
            fill="#6FAE8A"
            stroke="#1B1722"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M156 54C147 50 139 47 133 45"
            stroke="#1B1722"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* Expresión feliz + mejillas rosadas */}
        <path
          d="M143 116C145 112.5 149.5 112.5 151.5 116"
          stroke="#1B1722"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M168.5 116C170.5 112.5 175 112.5 177 116"
          stroke="#1B1722"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <ellipse cx="138" cy="124" rx="6" ry="3.6" fill="#FF9EBB" />
        <ellipse cx="182" cy="124" rx="6" ry="3.6" fill="#FF9EBB" />
        <path
          d="M152 125C156.5 130.5 163.5 130.5 168 125"
          stroke="#1B1722"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Brazo izquierdo sosteniendo ampolleta luminosa */}
        <path
          d="M119 138C101 139 91 130 85 118"
          stroke="#1B1722"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <g transform="translate(64 78)">
          {/* 5 rayos de idea */}
          <path
            d="M21 0V5M4 9L8 13M38 9L34 13M0 24H5M42 24H37"
            stroke="#1B1722"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Ampolleta */}
          <path
            d="M21 9C13.8 9 8 14.8 8 22C8 26.6 10.4 30.6 14 32.8V36.5C14 37.9 15.1 39 16.5 39H25.5C26.9 39 28 37.9 28 36.5V32.8C31.6 30.6 34 26.6 34 22C34 14.8 28.2 9 21 9Z"
            fill="#FFDD6E"
            stroke="#1B1722"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect
            x="15.5"
            y="38.5"
            width="11"
            height="5.5"
            rx="2.5"
            fill="#E4D9FF"
            stroke="#1B1722"
            strokeWidth="2"
          />
          <path
            d="M17.5 23C19.2 19.8 22.8 19.8 24.5 23"
            stroke="#1B1722"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {/* Brazo derecho sosteniendo pila de 3 monedas de crecimiento */}
        <path
          d="M201 138C218 140 229 133 236 122"
          stroke="#1B1722"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <g transform="translate(222 106)">
          <ellipse cx="18" cy="22" rx="14" ry="5.5" fill="#FFD3B0" stroke="#1B1722" strokeWidth="2.2" />
          <ellipse cx="18" cy="15" rx="14" ry="5.5" fill="#FF8A3D" fillOpacity="0.65" stroke="#1B1722" strokeWidth="2.2" />
          <ellipse cx="18" cy="8" rx="14" ry="5.5" fill="#FFD3B0" stroke="#1B1722" strokeWidth="2.2" />
        </g>
      </svg>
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
