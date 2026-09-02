import type { CurrencyCode } from '@/constants/currencies';
import type { PaymentMethod } from '@/constants/expenses';
import { API_ROUTES } from '@/constants/routes';

export const OFFLINE_DB_NAME = 'finflow_offline_db';
export const OFFLINE_DB_VERSION = 1;
export const OFFLINE_STORE_NAME = 'pending_transactions';
export const OFFLINE_SYNC_TAG = 'finflow-offline-queue';
export const OFFLINE_REFS_STORAGE_KEY = 'finflow:offline-refs:v1';

export type OfflineTransactionKind = 'expense' | 'income';
export type OfflineQueueItemStatus = 'pending' | 'failed';

export interface OfflineExpensePayload {
  accountId: string;
  categoryId: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  merchant: string;
  notes: string;
  paymentMethod: PaymentMethod;
  tags: string[];
}

export interface OfflineIncomePayload {
  accountId: string;
  categoryId: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  title: string;
  notes: string;
  tags: string[];
  status: 'received' | 'pending';
}

export interface OfflineQueueItem {
  id: string;
  kind: OfflineTransactionKind;
  payload: OfflineExpensePayload | OfflineIncomePayload;
  displayTitle: string;
  amountMinor: number;
  currency: CurrencyCode;
  createdAt: string;
  status: OfflineQueueItemStatus;
  attempts: number;
  lastError?: string;
}

export interface OfflineQuickRefOption {
  id: string;
  name: string;
  type?: string;
}

export interface OfflineQuickRefsSnapshot {
  accounts: OfflineQuickRefOption[];
  expenseCategories: OfflineQuickRefOption[];
  incomeCategories: OfflineQuickRefOption[];
  updatedAt: string;
}

export interface OfflineSyncResult {
  synced: number;
  failed: number;
  remaining: number;
}

function isBrowserWithIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowserWithIndexedDb()) {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }

    const request = window.indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
        db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open offline queue DB'));
  });
}

/**
 * Persists lightweight account and category option snapshots in localStorage
 * so the Quick Add drawer remains usable while completely offline.
 */
export function saveOfflineQuickRefs(snapshot: OfflineQuickRefsSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_REFS_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineQuickRefs(): OfflineQuickRefsSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_REFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineQuickRefsSnapshot>;
    if (
      !Array.isArray(parsed.accounts) ||
      !Array.isArray(parsed.expenseCategories) ||
      !Array.isArray(parsed.incomeCategories)
    ) {
      return null;
    }
    return {
      accounts: parsed.accounts,
      expenseCategories: parsed.expenseCategories,
      incomeCategories: parsed.incomeCategories,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearOfflineQuickRefs(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_REFS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Pure helper to construct a normalized offline queue record for an expense or income.
 */
export function buildOfflineQueueItem(input: {
  id?: string;
  kind: OfflineTransactionKind;
  payload: OfflineExpensePayload | OfflineIncomePayload;
  displayTitle: string;
  amountMinor: number;
  currency: CurrencyCode;
}): OfflineQueueItem {
  return {
    id: input.id ?? (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `offline-${Date.now()}`),
    kind: input.kind,
    payload: input.payload,
    displayTitle: input.displayTitle.trim(),
    amountMinor: Math.round(input.amountMinor),
    currency: input.currency,
    createdAt: new Date().toISOString(),
    status: 'pending',
    attempts: 0,
  };
}

export async function listOfflineQueueItems(): Promise<OfflineQueueItem[]> {
  if (!isBrowserWithIndexedDb()) return [];
  const db = await openDb();
  try {
    const items = await new Promise<OfflineQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly');
      const req = tx.objectStore(OFFLINE_STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } finally {
    db.close();
  }
}

export async function enqueueOfflineTransaction(item: OfflineQueueItem): Promise<OfflineQueueItem> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
      const req = tx.objectStore(OFFLINE_STORE_NAME).put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }

  await registerBackgroundSync();
  return item;
}

export async function removeOfflineQueueItem(id: string): Promise<void> {
  if (!isBrowserWithIndexedDb()) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
      const req = tx.objectStore(OFFLINE_STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function updateOfflineQueueItem(item: OfflineQueueItem): Promise<void> {
  if (!isBrowserWithIndexedDb()) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
      const req = tx.objectStore(OFFLINE_STORE_NAME).put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function clearOfflineQueue(): Promise<void> {
  if (!isBrowserWithIndexedDb()) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite');
      const req = tx.objectStore(OFFLINE_STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

interface SyncManagerLike {
  register: (tag: string) => Promise<void>;
}

/**
 * Registers a Background Sync tag when the browser supports the Background Sync API.
 */
export async function registerBackgroundSync(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: SyncManagerLike;
    };
    if (registration.sync) {
      await registration.sync.register(OFFLINE_SYNC_TAG);
      return true;
    }
  } catch {
    // Fallback: client-side online listener flushes the queue
  }
  return false;
}

/**
 * Replays pending offline transactions sequentially against FinFlow's authenticated API.
 * Uses X-Requested-With: FinFlow to satisfy SameSite=None CSRF verification.
 */
export async function syncOfflineQueue(
  options: { includeFailed?: boolean } = {},
): Promise<OfflineSyncResult> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    const existing = await listOfflineQueueItems();
    return { synced: 0, failed: 0, remaining: existing.length };
  }

  const allItems = await listOfflineQueueItems();
  const candidates = allItems.filter(
    (item) => item.status === 'pending' || (options.includeFailed && item.status === 'failed'),
  );

  let synced = 0;
  let failed = 0;

  for (const item of candidates) {
    const endpoint = item.kind === 'income' ? API_ROUTES.INCOME : API_ROUTES.EXPENSES;
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'FinFlow',
        },
        body: JSON.stringify(item.payload),
      });

      if (response.ok) {
        await removeOfflineQueueItem(item.id);
        synced += 1;
      } else if (
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 401 &&
        response.status !== 429
      ) {
        const parsed = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        await updateOfflineQueueItem({
          ...item,
          status: 'failed',
          attempts: item.attempts + 1,
          lastError: parsed?.error?.message ?? `Rejected by server (${response.status})`,
        });
        failed += 1;
      } else {
        await updateOfflineQueueItem({
          ...item,
          status: 'pending',
          attempts: item.attempts + 1,
          lastError: `Temporary error (${response.status})`,
        });
      }
    } catch {
      // Network dropped mid-sync; keep remaining items pending
      break;
    }
  }

  const remaining = (await listOfflineQueueItems()).length;
  return { synced, failed, remaining };
}
