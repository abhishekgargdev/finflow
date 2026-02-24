'use client';

import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import {
  BrandLoader,
  GlobalFetchIndicator,
  RouteProgressProvider,
} from '@/components/loaders';
import { ToastProvider } from '@/components/ui/toast';
import { ConfirmProvider } from '@/providers/confirm-provider';
import { CurrencyProvider } from '@/providers/currency-provider';
import { QueryProvider } from '@/providers/query-provider';
import { ThemeProvider } from '@/providers/theme-provider';

/**
 * Composes all client-side application providers (Theme, Query, Currency, Motion,
 * RouteProgress, Toast, Confirm, BrandLoader, and GlobalFetchIndicator).
 */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        <CurrencyProvider>
          <MotionConfig reducedMotion="user">
            <ToastProvider>
              <ConfirmProvider>
                <RouteProgressProvider>
                  <BrandLoader />
                  {children}
                  <GlobalFetchIndicator />
                </RouteProgressProvider>
              </ConfirmProvider>
            </ToastProvider>
          </MotionConfig>
        </CurrencyProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
