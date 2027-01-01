import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { CartItem, Product } from '../types';
import { getStoredData, setStoredData, buyerCartKey } from '../utils/storage';
import { useAuth } from './AuthContext';

interface CartContextType {
  cart: CartItem[];
  addToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  replaceCart: (items: CartItem[]) => void;
  totalItems: number;
  subtotal: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const key = user?.role === 'BUYER' ? buyerCartKey(user.id) : null;
  const activeKey = useRef(key);
  activeKey.current = key;
  const [state, setState] = useState<{ key: string | null; items: CartItem[] }>({ key: null, items: [] });
  const cart = key && state.key === key ? state.items : [];

  useEffect(() => {
    const stored = key ? getStoredData<CartItem[]>(key, []) : [];
    const items = Array.isArray(stored) ? stored.filter(item => item && typeof item.product?.id === 'string' &&
      Number.isFinite(item.quantity) && item.quantity > 0) : [];
    setState({ key, items });
  }, [key]);

  useEffect(() => {
    if (key && state.key === key) setStoredData(key, state.items);
  }, [key, state]);

  const setCart = (next: CartItem[] | ((previous: CartItem[]) => CartItem[])) => {
    if (!key || activeKey.current !== key) return;
    setState(previous => {
      if(activeKey.current !== key) return previous;
      const current = previous.key === key ? previous.items : [];
      return { key, items: typeof next === 'function' ? next(current) : next };
    });
  };

  const addToCart = (product: Product, quantity: number = 1) => {
    if (product.availableQuantity <= 0 || product.status === 'OUT_OF_STOCK' || product.status === 'ARCHIVED') {
      return;
    }
    const qtyToAdd = Math.max(1, quantity);
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === product.id);
      if (idx !== -1) {
        const updated = [...prev];
        const newQty = updated[idx].quantity + qtyToAdd;
        updated[idx] = {
          ...updated[idx],
          product,
          quantity: Math.min(newQty, product.availableQuantity),
        };
        return updated;
      }
      return [...prev, { product, quantity: Math.min(qtyToAdd, product.availableQuantity) }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.min(quantity, item.product.availableQuantity) }
          : item
      )
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        replaceCart: setCart,
        totalItems,
        subtotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
