import React from 'react';
import { ChipLink, type ChipLinkProps } from './ChipLink';
import { EditorialText } from './SectionTitle';

export interface HeroBannerChip extends ChipLinkProps {
  id: string;
}

interface HeroBannerProps {
  headline: string;
  headlineSize?: 'greeting' | 'landing';
  eyebrow?: string;
  eyebrowAside?: React.ReactNode;
  subtitle?: string;
  chips?: HeroBannerChip[];
  rightSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
  highlightItalic?: boolean;
  className?: string;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  headline,
  headlineSize = 'greeting',
  eyebrow,
  eyebrowAside,
  subtitle,
  chips,
  rightSlot,
  bottomSlot,
  highlightItalic = false,
  className = '',
}) => {
  const headlineSizeClass =
    headlineSize === 'greeting'
      ? 'text-[42px] sm:text-[58px] lg:text-[78px] leading-[0.98]'
      : 'text-[40px] sm:text-[52px] lg:text-[62px] leading-[1.02] tracking-[-0.028em]';

  return (
    <section className={`growy-banner-surface ${className}`}>
      <div className="relative z-10 py-6 sm:py-9 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 items-center">
        <div
          className={`${
            rightSlot ? 'lg:col-span-6' : 'lg:col-span-12'
          } space-y-5 min-w-0`}
        >
          {(eyebrow || eyebrowAside) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {eyebrow && (
                <p className="font-editorial italic text-sm sm:text-base font-medium text-[var(--editorial-crimson)]">
                  {eyebrow}
                </p>
              )}
              {eyebrowAside}
            </div>
          )}

          <h1
            className={`font-display font-extrabold text-balance ${headlineSizeClass}`}
            style={{ color: 'var(--hero-ink)' }}
          >
            <EditorialText text={headline} highlightItalic={highlightItalic} />
          </h1>

          {subtitle && (
            <p
              className="text-sm sm:text-base lg:text-[17px] max-w-xl leading-relaxed font-normal"
              style={{ color: 'var(--hero-sub-ink)' }}
            >
              {subtitle}
            </p>
          )}

          {chips && chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {chips.map(({ id, ...chipProps }) => (
                <ChipLink key={id} {...chipProps} />
              ))}
            </div>
          )}

          {bottomSlot && <div className="pt-1">{bottomSlot}</div>}
        </div>

        {rightSlot && (
          <div className="lg:col-span-6 flex items-center justify-center lg:justify-end">
            {rightSlot}
          </div>
        )}
      </div>
    </section>
  );
};
