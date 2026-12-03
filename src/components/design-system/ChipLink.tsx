import React from 'react';
import { EditorialText } from './SectionTitle';

export type ChipLinkVariant = 'cream' | 'lilac' | 'sage' | 'white' | 'navy';

export interface ChipLinkProps {
  label: string;
  variant?: ChipLinkVariant;
  href?: string;
  onClick?: () => void;
  active?: boolean;
  showPrefix?: boolean;
  className?: string;
  ariaLabel?: string;
  target?: string;
  rel?: string;
}

const VARIANT_STYLE: Record<ChipLinkVariant, React.CSSProperties> = {
  cream: {
    backgroundColor: 'var(--chip-cream-bg)',
    color: '#18131D',
    borderColor: 'var(--chip-border)',
    boxShadow: '0 6px 14px -8px rgba(24, 19, 29, 0.25)',
  },
  lilac: {
    backgroundColor: 'var(--chip-lilac-bg)',
    color: '#18131D',
    borderColor: 'var(--chip-border)',
    boxShadow: '0 6px 14px -8px rgba(24, 19, 29, 0.22)',
  },
  sage: {
    backgroundColor: 'var(--chip-sage-bg)',
    color: '#18131D',
    borderColor: 'var(--chip-border)',
    boxShadow: '0 6px 14px -8px rgba(24, 19, 29, 0.2)',
  },
  white: {
    backgroundColor: 'var(--chip-white-bg)',
    color: 'var(--text-primary)',
    borderColor: 'var(--chip-border)',
    boxShadow: '0 6px 14px -8px rgba(24, 19, 29, 0.16)',
  },
  navy: {
    backgroundColor: 'var(--chip-navy-bg)',
    color: 'var(--chip-navy-text)',
    borderColor: 'var(--chip-border)',
    boxShadow: '0 8px 18px -10px rgba(24, 19, 29, 0.45)',
  },
};

export const ChipLink: React.FC<ChipLinkProps> = ({
  label,
  variant = 'cream',
  href,
  onClick,
  active = false,
  showPrefix = false,
  className = '',
  ariaLabel,
  target,
  rel,
}) => {
  const effectiveVariant: ChipLinkVariant = active ? 'navy' : variant;

  const baseClass = `inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 rounded-full border text-[11px] sm:text-xs font-extrabold tracking-[0.04em] uppercase whitespace-nowrap shrink-0 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)] cursor-pointer select-none ${className}`;

  const content = (
    <>
      {showPrefix && (
        <span aria-hidden="true" className="font-sans text-[12px] leading-none opacity-80">
          ↳
        </span>
      )}
      <span>
        <EditorialText text={label} italicClassName="!not-italic !font-sans !text-inherit font-extrabold" />
      </span>
    </>
  );

  if (href) {
    return (
      <a
        href={href}
        onClick={onClick}
        target={target}
        rel={rel}
        aria-label={ariaLabel}
        style={VARIANT_STYLE[effectiveVariant]}
        className={baseClass}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={active || undefined}
      style={VARIANT_STYLE[effectiveVariant]}
      className={baseClass}
    >
      {content}
    </button>
  );
};
