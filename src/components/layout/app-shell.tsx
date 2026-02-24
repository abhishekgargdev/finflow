'use client';

import { motion } from 'motion/react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { CommandPalette } from '@/components/layout/command-palette';
import { FirstLoadSplash } from '@/components/layout/first-load-splash';
import { KeyboardShortcutsModal } from '@/components/layout/keyboard-shortcuts-modal';
import { MobileBottomBar } from '@/components/layout/mobile-bottom-bar';
import { QuickAddDrawer } from '@/components/layout/quick-add-drawer';
import { Sidebar } from '@/components/layout/sidebar';
import { TopBar } from '@/components/layout/top-bar';
import { OfflineIndicator } from '@/components/pwa/offline-indicator';
import { SUPPORT_EVENTS } from '@/constants/support';
import { pageTransition } from '@/lib/motion';
import { AnnouncementBanner } from '@/modules/admin/components/announcement-banner';
import { FloatingAiOrb } from '@/modules/advisor/components/floating-ai-orb';
import { ProductTourOverlay } from '@/modules/onboarding/components';
import {
  AppStatusFooter,
  FeedbackModal,
  WhatsNewModal,
} from '@/modules/support/components';

function ShortcutActionListener({
  onTrigger,
}: {
  onTrigger: (type: 'expense' | 'income') => void;
}) {
  const searchParams = useSearchParams();
  const action = searchParams.get('action');

  useEffect(() => {
    if (action === 'add-expense') {
      onTrigger('expense');
    } else if (action === 'add-income') {
      onTrigger('income');
    }
  }, [action, onTrigger]);

  return null;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddType, setQuickAddType] = useState<'expense' | 'income'>('expense');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  const openQuickAdd = useCallback((type: 'expense' | 'income' = 'expense') => {
    setQuickAddType(type);
    setQuickAddOpen(true);
  }, []);

  useEffect(() => {
    const onOpenFeedback = () => setFeedbackOpen(true);
    const onOpenWhatsNew = () => setWhatsNewOpen(true);
    const onOpenShortcuts = () => setShortcutsOpen(true);

    window.addEventListener(SUPPORT_EVENTS.OPEN_FEEDBACK, onOpenFeedback);
    window.addEventListener(SUPPORT_EVENTS.OPEN_WHATS_NEW, onOpenWhatsNew);
    window.addEventListener(SUPPORT_EVENTS.OPEN_SHORTCUTS, onOpenShortcuts);
    return () => {
      window.removeEventListener(SUPPORT_EVENTS.OPEN_FEEDBACK, onOpenFeedback);
      window.removeEventListener(SUPPORT_EVENTS.OPEN_WHATS_NEW, onOpenWhatsNew);
      window.removeEventListener(SUPPORT_EVENTS.OPEN_SHORTCUTS, onOpenShortcuts);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === 'e') {
          event.preventDefault();
          openQuickAdd('expense');
          return;
        }
        if (key === 'i') {
          event.preventDefault();
          openQuickAdd('income');
          return;
        }
      }

      if (event.key === '?' && !event.ctrlKey && !event.metaKey && !isEditableTarget(event.target)) {
        event.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openQuickAdd]);

  return (
    <div className="min-h-dvh flex bg-canvas text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-accent-fg focus:shadow-float"
      >
        Skip to main content
      </a>

      <FirstLoadSplash />
      <OfflineIndicator onOpenQuickAdd={() => openQuickAdd('expense')} />

      <Suspense fallback={null}>
        <ShortcutActionListener onTrigger={openQuickAdd} />
      </Suspense>

      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onOpenQuickAdd={() => openQuickAdd('expense')}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
          onOpenWhatsNew={() => setWhatsNewOpen(true)}
        />

        <AnnouncementBanner />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-8 focus:outline-none"
        >
          <Breadcrumbs />
          <ErrorBoundary fallbackTitle="Page section failed to render">
            <motion.div
              key={pathname}
              variants={pageTransition}
              initial="hidden"
              animate="visible"
            >
              {children}
            </motion.div>
          </ErrorBoundary>
        </main>

        <AppStatusFooter
          onOpenWhatsNew={() => setWhatsNewOpen(true)}
          onOpenFeedback={() => setFeedbackOpen(true)}
        />
      </div>

      <MobileBottomBar onOpenQuickAdd={() => openQuickAdd('expense')} />

      <QuickAddDrawer
        open={quickAddOpen}
        defaultType={quickAddType}
        onClose={() => setQuickAddOpen(false)}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onQuickAdd={openQuickAdd}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <WhatsNewModal open={whatsNewOpen} onOpenChange={setWhatsNewOpen} />

      <FloatingAiOrb />

      <Suspense fallback={null}>
        <ProductTourOverlay />
      </Suspense>
    </div>
  );
}
