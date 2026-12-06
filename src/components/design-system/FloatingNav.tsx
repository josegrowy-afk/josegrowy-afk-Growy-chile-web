import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { EquilibrioProductIcon, GrowyLogoMark } from '../GrowyMotifs';

export interface FloatingNavItem {
  id: string;
  label: string;
  shortLabel?: string;
  href?: string;
  onClick?: () => void;
  icon?: React.ReactNode;
  active?: boolean;
  dataTour?: string;
}

interface FloatingNavProps {
  items: FloatingNavItem[];
  mobileItems?: FloatingNavItem[];
  logoHref?: string;
  onLogoClick?: () => void;
  /** Espacio reservado para un futuro selector de productos (oculto cuando solo existe Equilibrio). */
  productSlot?: React.ReactNode;
  primaryAction?: {
    label: string;
    onClick?: () => void;
    href?: string;
    avatarInitials?: string;
  };
  onCenterMobileClick?: () => void;
  centerMobileLabel?: string;
  centerMobileActive?: boolean;
  isDark?: boolean;
  onToggleTheme?: () => void;
  extraRightSlot?: React.ReactNode;
  mobileExtraRightSlot?: React.ReactNode;
  /** En el showroom de desarrollo permite mostrar la barra en línea sin `position: fixed`. */
  inlinePreview?: boolean;
  maxWidthClass?: string;
  className?: string;
}

export const FloatingNav: React.FC<FloatingNavProps> = ({
  items,
  mobileItems,
  logoHref,
  onLogoClick,
  productSlot,
  primaryAction,
  onCenterMobileClick,
  centerMobileLabel = 'Equilibrio',
  centerMobileActive = false,
  isDark = false,
  onToggleTheme,
  extraRightSlot,
  mobileExtraRightSlot,
  inlinePreview = false,
  maxWidthClass = 'max-w-6xl',
  className = '',
}) => {
  const mobileSource = mobileItems ?? items;
  const leftMobileItems = mobileSource.slice(0, 2);
  const rightMobileItems = mobileSource.slice(2, 4);

  const renderDesktopItem = (item: FloatingNavItem) => {
    const baseClass = `min-h-[38px] px-3 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)] ${
      item.active
        ? 'bg-[var(--btn-navy-bg)] text-[var(--btn-navy-text)] border border-[var(--ink-border)]'
        : 'text-[var(--text-primary)] border border-transparent hover:text-[var(--editorial-crimson)] hover:underline hover:decoration-[var(--editorial-crimson)] hover:underline-offset-4'
    }`;

    if (item.href) {
      return (
        <a
          key={item.id}
          href={item.href}
          onClick={item.onClick}
          data-tour={item.dataTour}
          className={baseClass}
        >
          {item.label}
        </a>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        data-tour={item.dataTour}
        className={baseClass}
      >
        {item.label}
      </button>
    );
  };

  const renderMobileItem = (item: FloatingNavItem) => {
    const baseClass = `w-full max-w-full min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 rounded-full text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)] ${
      item.active ? 'text-[var(--editorial-crimson)]' : 'text-[var(--text-secondary)]'
    }`;

    const content = (
      <>
        {item.icon && <span className="shrink-0">{item.icon}</span>}
        <span className="block w-full truncate text-center leading-tight">
          {item.shortLabel || item.label}
        </span>
      </>
    );

    if (item.href) {
      return (
        <a
          key={item.id}
          href={item.href}
          onClick={item.onClick}
          data-tour={item.dataTour}
          className={baseClass}
        >
          {content}
        </a>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        data-tour={item.dataTour}
        className={baseClass}
      >
        {content}
      </button>
    );
  };

  const primaryButtonClass =
    'min-h-[38px] px-4 sm:px-5 rounded-full border border-[var(--ink-border)] text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-transform hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)]';

  const primaryButtonStyle: React.CSSProperties = {
    backgroundColor: 'var(--btn-navy-bg)',
    color: 'var(--btn-navy-text)',
    boxShadow: '0 6px 14px -8px rgba(24, 19, 29, 0.4)',
  };

  return (
    <div className={className}>
      {/* Espaciadores equivalentes cuando la barra superior está fija en pantalla */}
      {!inlinePreview && (
        <>
          <div aria-hidden="true" className="hidden md:block h-[68px]" />
          <div aria-hidden="true" className="md:hidden h-[60px]" />
        </>
      )}

      {/* Escritorio: Barra superior fija flotante en píldora */}
      <header
        className={
          inlinePreview
            ? `hidden md:block ${maxWidthClass} mx-auto px-4`
            : 'fixed top-3 inset-x-0 z-40 hidden md:block pointer-events-none'
        }
      >
        <div
          className={
            inlinePreview
              ? ''
              : `${maxWidthClass} mx-auto px-4 pointer-events-auto`
          }
        >
          <div className="growy-nav-pill rounded-full px-4 py-2 flex items-center justify-between gap-4">
            {/* Zona izquierda: Marca oficial + espacio preparado para futuros productos */}
            <div className="flex items-center gap-3 shrink-0">
              {logoHref ? (
                <a
                  href={logoHref}
                  onClick={onLogoClick}
                  aria-label="GROWy. Inicio"
                  className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)] rounded-full px-1"
                >
                  <GrowyLogoMark size="sm" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onLogoClick}
                  aria-label="GROWy. Inicio"
                  className="inline-flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)] rounded-full px-1"
                >
                  <GrowyLogoMark size="sm" />
                </button>
              )}
              {productSlot && <div className="shrink-0">{productSlot}</div>}
            </div>

            {/* Zona central: enlaces / módulos en una sola línea */}
            <nav
              aria-label="Navegación principal"
              className="flex items-center gap-1 overflow-x-auto no-scrollbar"
            >
              {items.map(renderDesktopItem)}
            </nav>

            {/* Zona derecha: utilidad (tema) + acción principal / avatar */}
            <div className="flex items-center gap-2 shrink-0">
              {extraRightSlot}
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  className="min-w-[38px] min-h-[38px] rounded-full border border-[var(--border-subtle)] bg-[#E5DCFA] dark:bg-[#2E2447] flex items-center justify-center hover:bg-[#D9CCFF] dark:hover:bg-[#3A2E58] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)]"
                >
                  {isDark ? (
                    <Sun className="w-4 h-4 text-[#F5BE49]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#5D3FD3]" />
                  )}
                </button>
              )}

              {primaryAction &&
                (primaryAction.href ? (
                  <a
                    href={primaryAction.href}
                    onClick={primaryAction.onClick}
                    style={primaryButtonStyle}
                    className={primaryButtonClass}
                  >
                    {primaryAction.avatarInitials && (
                      <span className="w-6 h-6 rounded-full bg-[#FF8A3D] border border-[#1B1722] text-[#1B1722] text-[11px] font-extrabold inline-flex items-center justify-center">
                        {primaryAction.avatarInitials}
                      </span>
                    )}
                    <span>{primaryAction.label}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    style={primaryButtonStyle}
                    className={primaryButtonClass}
                  >
                    {primaryAction.avatarInitials && (
                      <span className="w-6 h-6 rounded-full bg-[#FF8A3D] border border-[#1B1722] text-[#1B1722] text-[11px] font-extrabold inline-flex items-center justify-center">
                        {primaryAction.avatarInitials}
                      </span>
                    )}
                    <span>{primaryAction.label}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </header>

      {/* Móvil: Top fijo compacto + dock inferior flotante con botón central de Equilibrio */}
      <div className="md:hidden space-y-3">
        <div
          className={`${
            inlinePreview
              ? 'px-2 sm:px-3'
              : 'fixed top-2.5 inset-x-0 z-40 px-2 sm:px-3 pointer-events-none'
          }`}
        >
          <div className="growy-nav-pill pointer-events-auto rounded-full px-2 sm:px-3.5 py-1.5 flex items-center justify-between gap-1 sm:gap-2 min-w-0">
            {logoHref ? (
              <a
                href={logoHref}
                onClick={onLogoClick}
                aria-label="GROWy. Inicio"
                className="inline-flex items-center min-h-[40px] px-1 shrink-0"
              >
                <GrowyLogoMark size="sm" />
              </a>
            ) : (
              <button
                type="button"
                onClick={onLogoClick}
                aria-label="GROWy. Inicio"
                className="inline-flex items-center min-h-[40px] px-1 shrink-0 cursor-pointer"
              >
                <GrowyLogoMark size="sm" />
              </button>
            )}
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink">
              {mobileExtraRightSlot}
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  className="min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] rounded-full border border-[var(--border-subtle)] bg-[#E5DCFA] dark:bg-[#2E2447] flex items-center justify-center hover:bg-[#D9CCFF] shrink-0 cursor-pointer"
                >
                  {isDark ? (
                    <Sun className="w-4 h-4 text-[#F5BE49]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#5D3FD3]" />
                  )}
                </button>
              )}
              {primaryAction && (
                <button
                  type="button"
                  onClick={primaryAction.onClick}
                  style={primaryButtonStyle}
                  className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-full border border-[var(--ink-border)] text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap min-w-0 max-w-[126px] sm:max-w-none cursor-pointer"
                >
                  {primaryAction.avatarInitials && (
                    <span className="w-5 h-5 rounded-full bg-[#F5BE49] border border-[#18131D] text-[#18131D] text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">
                      {primaryAction.avatarInitials}
                    </span>
                  )}
                  <span className="truncate">{primaryAction.label}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <nav
          aria-label="Navegación móvil"
          className={`${
            inlinePreview ? 'mx-2 sm:mx-3' : 'fixed bottom-2.5 left-2 right-2 sm:bottom-3 sm:left-3 sm:right-3 z-40'
          }`}
        >
          <div className="growy-nav-pill rounded-full px-1.5 sm:px-2.5 py-1.5 grid grid-cols-5 items-center gap-0.5 sm:gap-1">
            <div className="flex items-center justify-center min-w-0">
              {leftMobileItems[0] && renderMobileItem(leftMobileItems[0])}
            </div>
            <div className="flex items-center justify-center min-w-0">
              {leftMobileItems[1] && renderMobileItem(leftMobileItems[1])}
            </div>

            {/* Botón central tinta con ícono SVG oficial de Equilibrio */}
            <div className="flex items-center justify-center min-w-0">
              <button
                type="button"
                onClick={onCenterMobileClick}
                aria-label={centerMobileLabel}
                aria-pressed={centerMobileActive || undefined}
                style={primaryButtonStyle}
                className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-full border-2 border-[var(--ink-border)] flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink-border)]"
              >
                <EquilibrioProductIcon size="xs" />
              </button>
            </div>

            <div className="flex items-center justify-center min-w-0">
              {rightMobileItems[0] && renderMobileItem(rightMobileItems[0])}
            </div>
            <div className="flex items-center justify-center min-w-0">
              {rightMobileItems[1] && renderMobileItem(rightMobileItems[1])}
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
};
