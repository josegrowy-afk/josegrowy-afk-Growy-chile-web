import React from 'react';

export type CraftShadowTone = 'lilac' | 'peach' | 'pink';
export type CraftRadiusTone = 'a' | 'b';
export type CraftTiltTone = 'neg' | 'pos';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  radius?: 'md' | 'lg';
  shadowTone?: CraftShadowTone;
  radiusTone?: CraftRadiusTone;
  tilt?: CraftTiltTone;
  interactive?: boolean;
  floatingGlow?: boolean;
  as?: 'div' | 'section' | 'article';
  id?: string;
  onClick?: React.MouseEventHandler<HTMLElement>;
}

const SHADOW_CLASS: Record<CraftShadowTone, string> = {
  lilac: 'growy-shadow-lilac',
  peach: 'growy-shadow-peach',
  pink: 'growy-shadow-pink',
};

const RADIUS_CLASS: Record<CraftRadiusTone, string> = {
  a: 'growy-craft-radius-a',
  b: 'growy-craft-radius-b',
};

const TILT_CLASS: Record<CraftTiltTone, string> = {
  neg: 'growy-tilt-neg',
  pos: 'growy-tilt-pos',
};

export const GlassCard: React.FC<CardProps> = ({
  children,
  className = '',
  radius = 'md',
  shadowTone,
  radiusTone,
  tilt,
  interactive = false,
  floatingGlow = false,
  as = 'div',
  id,
  onClick,
}) => {
  const Tag = as;
  const radiusClass = radius === 'lg' ? 'growy-glass-lg' : '';
  const toneShadowClass = shadowTone ? SHADOW_CLASS[shadowTone] : '';
  const toneRadiusClass = radiusTone ? RADIUS_CLASS[radiusTone] : '';
  const tiltClass = tilt ? TILT_CLASS[tilt] : '';
  const hoverClass = interactive ? 'boho-card-hover' : '';
  const surfaceClass = floatingGlow ? 'growy-dashboard-float' : 'growy-glass';
  return (
    <Tag
      id={id}
      onClick={onClick}
      className={`${surfaceClass} ${radiusClass} ${toneRadiusClass} ${toneShadowClass} ${tiltClass} ${hoverClass} ${className}`}
    >
      {children}
    </Tag>
  );
};

export const SolidCard: React.FC<CardProps> = ({
  children,
  className = '',
  radius = 'md',
  shadowTone,
  radiusTone,
  tilt,
  interactive = false,
  floatingGlow = false,
  as = 'div',
  id,
  onClick,
}) => {
  const Tag = as;
  const radiusClass = radius === 'lg' ? 'growy-glass-lg' : '';
  const toneShadowClass = shadowTone ? SHADOW_CLASS[shadowTone] : '';
  const toneRadiusClass = radiusTone ? RADIUS_CLASS[radiusTone] : '';
  const tiltClass = tilt ? TILT_CLASS[tilt] : '';
  const hoverClass = interactive ? 'boho-card-hover' : '';
  const surfaceClass = floatingGlow ? 'growy-dashboard-float' : 'growy-solid';
  return (
    <Tag
      id={id}
      onClick={onClick}
      className={`${surfaceClass} ${radiusClass} ${toneRadiusClass} ${toneShadowClass} ${tiltClass} ${hoverClass} ${className}`}
    >
      {children}
    </Tag>
  );
};
