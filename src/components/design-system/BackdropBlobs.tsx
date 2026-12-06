import React from 'react';

/**
 * Manchas difuminadas de fondo hechas únicamente con CSS (blur 110px, opacidad controlada).
 * Se ocultan automáticamente cuando el usuario activa el tono Formal.
 */
export const BackdropBlobs: React.FC<{ contained?: boolean; className?: string }> = ({
  contained = false,
  className = '',
}) => (
  <div
    aria-hidden="true"
    className={`growy-blobs ${contained ? '!absolute' : ''} ${className}`}
  >
    <div
      className="growy-blob -top-36 -left-32 w-[34rem] h-[34rem] opacity-90"
      style={{ backgroundColor: 'rgba(255, 249, 236, 0.72)' }}
    />
    <div
      className="growy-blob -top-20 -left-16 w-[28rem] h-[28rem]"
      style={{ backgroundColor: 'var(--blob-coral)' }}
    />
    <div
      className="growy-blob top-1/4 -right-28 w-[30rem] h-[30rem]"
      style={{ backgroundColor: 'var(--blob-lilac)' }}
    />
    <div
      className="growy-blob -bottom-28 left-1/3 w-[28rem] h-[28rem]"
      style={{ backgroundColor: 'var(--blob-gold)' }}
    />
  </div>
);
