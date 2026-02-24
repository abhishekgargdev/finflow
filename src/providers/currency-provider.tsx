'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { CURRENCY_STORAGE_KEY } from '@/constants/app';
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  type CurrencyCode,
} from '@/constants/currencies';

interface CurrencyContextValue {
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
}

const CURRENCY_EVENT = 'finflow:currency-change';
const CurrencyContext = createContext<CurrencyContextValue | null>(null);

function subscribeCurrency(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(CURRENCY_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(CURRENCY_EVENT, callback);
  };
}

function getCurrencySnapshot(): CurrencyCode {
  const stored = window.localStorage.getItem(CURRENCY_STORAGE_KEY) as CurrencyCode | null;
  if (stored && SUPPORTED_CURRENCY_CODES.includes(stored)) {
    return stored;
  }
  return DEFAULT_CURRENCY;
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const currency = useSyncExternalStore(
    subscribeCurrency,
    getCurrencySnapshot,
    () => DEFAULT_CURRENCY,
  );

  const setCurrency = useCallback((next: CurrencyCode) => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    window.dispatchEvent(new Event(CURRENCY_EVENT));
  }, []);

  const value = useMemo(() => ({ currency, setCurrency }), [currency, setCurrency]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useCurrency must be used inside CurrencyProvider');
  }
  return ctx;
}
