import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CartItemId, DiscountPercent } from '../types/finance';

export interface AppliedCartCoupon {
  code: string;
  discountPercent: DiscountPercent;
  note?: string;
}

interface CartContextValue {
  items: CartItemId[];
  appliedCoupon: AppliedCartCoupon | null;
  isOpen: boolean;
  itemCount: number;
  addItem: (itemId: CartItemId) => void;
  removeItem: (itemId: CartItemId) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  setAppliedCoupon: (coupon: AppliedCartCoupon | null) => void;
}

const CART_ITEMS_STORAGE_KEY = 'growy_cart_v1';
const CART_COUPON_STORAGE_KEY = 'growy_cart_coupon_v1';
const VALID_CART_ITEMS = new Set<CartItemId>([
  'equilibrio_monthly',
  'equilibrio_annual',
  'excel_lite',
  'personal_budget',
]);

function readInitialCartItems(): CartItemId[] {
  try {
    const raw = localStorage.getItem(CART_ITEMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const result: CartItemId[] = [];
    for (const entry of parsed) {
      if (typeof entry === 'string' && VALID_CART_ITEMS.has(entry as CartItemId)) {
        const id = entry as CartItemId;
        if (id === 'equilibrio_monthly' && result.includes('equilibrio_annual')) continue;
        if (id === 'equilibrio_annual' && result.includes('equilibrio_monthly')) continue;
        if (!result.includes(id)) result.push(id);
      }
    }
    return result;
  } catch {
    return [];
  }
}

function readInitialCartCoupon(): AppliedCartCoupon | null {
  try {
    const raw = localStorage.getItem(CART_COUPON_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppliedCartCoupon>;
    if (
      typeof parsed?.code === 'string' &&
      parsed.code.trim().length >= 3 &&
      (parsed.discountPercent === 15 || parsed.discountPercent === 50)
    ) {
      return {
        code: parsed.code.trim().toUpperCase(),
        discountPercent: parsed.discountPercent,
        note: typeof parsed.note === 'string' ? parsed.note : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItemId[]>(readInitialCartItems);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCartCoupon | null>(
    readInitialCartCoupon
  );
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_ITEMS_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignorar si storage no está disponible
    }
  }, [items]);

  useEffect(() => {
    try {
      if (appliedCoupon) {
        localStorage.setItem(CART_COUPON_STORAGE_KEY, JSON.stringify(appliedCoupon));
      } else {
        localStorage.removeItem(CART_COUPON_STORAGE_KEY);
      }
    } catch {
      // Ignorar si storage no está disponible
    }
  }, [appliedCoupon]);

  const addItem = useCallback((itemId: CartItemId) => {
    setItems((prev) => {
      if (itemId === 'equilibrio_monthly') {
        const filtered = prev.filter(
          (i) => i !== 'equilibrio_annual' && i !== 'equilibrio_monthly'
        );
        return ['equilibrio_monthly', ...filtered];
      }
      if (itemId === 'equilibrio_annual') {
        const filtered = prev.filter(
          (i) => i !== 'equilibrio_monthly' && i !== 'equilibrio_annual'
        );
        return ['equilibrio_annual', ...filtered];
      }
      if (prev.includes(itemId)) return prev;
      return [...prev, itemId];
    });
  }, []);

  const removeItem = useCallback((itemId: CartItemId) => {
    setItems((prev) => prev.filter((i) => i !== itemId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setAppliedCoupon(null);
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);
  const toggleCart = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <CartContext.Provider
      value={{
        items,
        appliedCoupon,
        isOpen,
        itemCount: items.length,
        addItem,
        removeItem,
        clearCart,
        openCart,
        closeCart,
        toggleCart,
        setAppliedCoupon,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart debe utilizarse dentro de CartProvider.');
  }
  return ctx;
}
