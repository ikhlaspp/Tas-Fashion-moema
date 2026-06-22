"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { calculateSubtotal, addItemToCart } from "@/lib/cart-logic";
import {
  CART_STORAGE_KEY,
  parseStoredCart,
  serializeCart,
  type CartItem,
} from "@/lib/cart-types";
import { MAX_QUANTITY_PER_ITEM } from "@/lib/validations/order";

export type { CartItem } from "@/lib/cart-types";

type CartContextType = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  cartCount: number;
  subtotal: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  // Hydration fix (load from local storage if needed, but keep simple for now)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
    setItems(parseStoredCart(localStorage.getItem(CART_STORAGE_KEY)));
  }, []);

  useEffect(() => {
    if (isMounted) {
      localStorage.setItem(CART_STORAGE_KEY, serializeCart(items));
    }
  }, [items, isMounted]);

  const addItem = (newItem: Omit<CartItem, "quantity">) => {
    setItems((prev) => addItemToCart(prev, newItem));
    setIsCartOpen(true); // Auto open cart drawer
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateQuantity = (id: string, quantity: number) => {
    const nextQuantity = Number.isFinite(quantity)
      ? Math.min(MAX_QUANTITY_PER_ITEM, Math.max(1, Math.trunc(quantity)))
      : 1;
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity: nextQuantity } : item))
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const cartCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = calculateSubtotal(items);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        cartCount,
        subtotal,
        isCartOpen,
        setIsCartOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
