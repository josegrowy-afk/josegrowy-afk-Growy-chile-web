import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { CartItemId } from '../types/finance';

interface CartContextValue {
  items: CartItemId[];
  isOpen: boolean;
  itemCount: number;
  addItem: (itemId: CartItemId) => void;
  removeItem: (itemId: CartItemId) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
}

const CART_ITEMS_STORAGE_KEY = 'growy_cart_v1';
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
    const hasEq =
      result.includes('equilibrio_monthly') || result.includes('equilibrio_annual');
    return hasEq ? result.filter((i) => i !== 'personal_budget') : result;
  } catch {
    return [];
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItemId[]>(readInitialCartItems);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_ITEMS_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignorar si storage no está disponible
    }
  }, [items]);

  const addItem = useCallback((itemId: CartItemId) => {
    setItems((prev) => {
      if (itemId === 'equilibrio_monthly') {
        const filtered = prev.filter(
          (i) =>
            i !== 'equilibrio_annual' &&
            i !== 'equilibrio_monthly' &&
            i !== 'personal_budget'
        );
        return ['equilibrio_monthly', ...filtered];
      }
      if (itemId === 'equilibrio_annual') {
        const filtered = prev.filter(
          (i) =>
            i !== 'equilibrio_monthly' &&
            i !== 'equilibrio_annual' &&
            i !== 'personal_budget'
        );
        return ['equilibrio_annual', ...filtered];
      }
      if (
        itemId === 'personal_budget' &&
        (prev.includes('equilibrio_monthly') || prev.includes('equilibrio_annual'))
      ) {
        return prev;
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
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);
  const toggleCart = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        itemCount: items.length,
        addItem,
        removeItem,
        clearCart,
        openCart,
        closeCart,
        toggleCart,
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
