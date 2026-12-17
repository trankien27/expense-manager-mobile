import * as Crypto from 'expo-crypto';
import { api, ApiError } from './api';
import type { Category, Monthly, Summary, Transaction, TransactionPage, TransactionPayload } from './domain';
import {
  cachedPaths, getCurrentLocalUser, getPendingMutations, rawCached, remember, removePendingMutation,
  savePendingMutation, subscribePending,
} from './local-data';
import { applyPendingOverlay } from './overlay';
import type { PendingMutation } from './overlay';

const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000];

let activeSync: Promise<void> | null = null;
let rerunRequested = false;
let retryAttempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const syncedListeners = new Set<(fundId: string) => void>();

export function onFundSynced(listener: (fundId: string) => void) {
  syncedListeners.add(listener);
  return () => { syncedListeners.delete(listener); };
}

function notifyFundSynced(fundId: string) {
  for (const listener of syncedListeners) listener(fundId);
}

function stripSyncFields(tx: Transaction): Transaction {
  return {
    id: tx.id,
    kind: tx.kind,
    accountId: tx.accountId,
    targetAccountId: tx.targetAccountId,
    categoryId: tx.categoryId,
    amount: tx.amount,
    occurredOn: tx.occurredOn,
    note: tx.note,
    version: tx.version,
  };
}

function isLocalOnly(localId: string, queue: PendingMutation[]): boolean {
  return queue.some(item => item.localId === localId && item.op === 'create');
}

function scheduleRetry() {
  if (retryTimer) return;
  const delay = RETRY_DELAYS_MS[Math.min(retryAttempt, RETRY_DELAYS_MS.length - 1)];
  retryAttempt++;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (getPendingMutations().some(item => item.status === 'pending')) {
      void triggerSync();
    }
  }, delay);
}

function clearRetryTimer() {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function matchesSnapshotFilter(tx: Transaction, queryString: string): boolean {
  const params = new URLSearchParams(queryString);
  const month = params.get('month');
  if (month && !tx.occurredOn.startsWith(month)) return false;
  const kind = params.get('kind');
  if (kind && tx.kind !== kind) return false;
  const accountId = params.get('accountId');
  if (accountId && tx.accountId !== accountId && tx.targetAccountId !== accountId) return false;
  const categoryId = params.get('categoryId');
  if (categoryId && tx.categoryId !== categoryId) return false;
  return true;
}

async function commitOverlayToSnapshots(mutation: PendingMutation, committedTx?: Transaction | null) {
  const fundId = mutation.fundId;
  const getCategories = (id: string) => rawCached<Category[]>(`/funds/${id}/categories`);
  const summaryPath = `/funds/${fundId}/summary`;
  const rawSummary = rawCached<Summary>(summaryPath);
  if (rawSummary) {
    const nextSummary = applyPendingOverlay(summaryPath, rawSummary, [mutation], getCategories);
    await remember(summaryPath, nextSummary);
  }
  const months = new Set<string>();
  if (mutation.payload?.occurredOn) months.add(mutation.payload.occurredOn.slice(0, 7));
  if (mutation.previousTx?.occurredOn) months.add(mutation.previousTx.occurredOn.slice(0, 7));
  for (const month of months) {
    const monthlyPath = `/funds/${fundId}/reports/monthly?month=${month}`;
    const rawMonthly = rawCached<Monthly>(monthlyPath);
    if (rawMonthly) {
      const nextMonthly = applyPendingOverlay(monthlyPath, rawMonthly, [mutation], getCategories);
      await remember(monthlyPath, nextMonthly);
    }
  }
  const txPrefix = `/funds/${fundId}/transactions`;
  for (const path of cachedPaths(txPrefix)) {
    const rawPage = rawCached<TransactionPage>(path);
    if (!rawPage || !Array.isArray(rawPage.items)) continue;
    const queryString = path.includes('?') ? path.split('?', 2)[1] : '';
    const params = new URLSearchParams(queryString);
    const filtered = rawPage.items.filter(item =>
      item.id !== mutation.localId && item.id !== mutation.serverId && item.id !== committedTx?.id);
    if (committedTx && !params.has('cursor') && matchesSnapshotFilter(committedTx, queryString)) {
      const insertAt = filtered.findIndex(item => committedTx.occurredOn >= item.occurredOn);
      if (insertAt < 0) filtered.push(committedTx);
      else filtered.splice(insertAt, 0, committedTx);
    }
    await remember(path, { ...rawPage, items: filtered });
  }
}

export async function saveTransactionLocal(
  fundId: string,
  payload: TransactionPayload,
  previous?: Transaction,
): Promise<Transaction> {
  if (process.env.EXPO_PUBLIC_DEMO === '1') {
    const root = `/funds/${fundId}`;
    if (previous) {
      return api<Transaction>(`${root}/transactions/${previous.id}`, 'PATCH', payload, previous.version);
    }
    return api<Transaction>(`${root}/transactions`, 'POST', { ...payload, requestId: Crypto.randomUUID() });
  }

  const now = Date.now();
  const userId = getCurrentLocalUser() ?? 'local';
  const queue = getPendingMutations();

  if (!previous) {
    const localId = Crypto.randomUUID();
    const mutation: PendingMutation = {
      id: localId,
      userId,
      fundId,
      op: 'create',
      localId,
      serverId: null,
      version: null,
      requestId: localId,
      payload,
      previousTx: null,
      status: 'pending',
      error: null,
      createdAt: now,
      updatedAt: now,
    };
    await savePendingMutation(mutation);
    void triggerSync();
    return { ...payload, id: localId, version: 0, syncStatus: 'pending' };
  }

  const matching = queue.filter(item => item.localId === previous.id);
  const last = matching.at(-1);
  if (last && last.status !== 'syncing' && (last.op === 'create' || last.op === 'update')) {
    const updated: PendingMutation = {
      ...last,
      payload,
      requestId: last.op === 'create' ? Crypto.randomUUID() : last.requestId,
      status: 'pending',
      error: null,
      updatedAt: now,
    };
    await savePendingMutation(updated);
    void triggerSync();
    return { ...payload, id: previous.id, version: previous.version, syncStatus: 'pending' };
  }

  const localOnly = isLocalOnly(previous.id, queue);
  const mutation: PendingMutation = {
    id: Crypto.randomUUID(),
    userId,
    fundId,
    op: 'update',
    localId: previous.id,
    serverId: localOnly ? null : previous.id,
    version: localOnly ? null : previous.version,
    requestId: null,
    payload,
    previousTx: stripSyncFields(previous),
    status: 'pending',
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  await savePendingMutation(mutation);
  void triggerSync();
  return { ...payload, id: previous.id, version: previous.version, syncStatus: 'pending' };
}

export async function deleteTransactionLocal(fundId: string, row: Transaction): Promise<void> {
  if (process.env.EXPO_PUBLIC_DEMO === '1') {
    await api(`/funds/${fundId}/transactions/${row.id}`, 'DELETE', undefined, row.version);
    return;
  }

  const now = Date.now();
  const userId = getCurrentLocalUser() ?? 'local';
  const queue = getPendingMutations();
  const matching = queue.filter(item => item.localId === row.id);

  if (matching.length === 1 && matching[0].op === 'create' && matching[0].status !== 'syncing') {
    await removePendingMutation(matching[0].id);
    return;
  }

  const last = matching.at(-1);
  if (last && last.status !== 'syncing' && last.op === 'update') {
    const converted: PendingMutation = {
      ...last,
      op: 'delete',
      payload: null,
      status: 'pending',
      error: null,
      updatedAt: now,
    };
    await savePendingMutation(converted);
    void triggerSync();
    return;
  }

  const localOnly = isLocalOnly(row.id, queue);
  const mutation: PendingMutation = {
    id: Crypto.randomUUID(),
    userId,
    fundId,
    op: 'delete',
    localId: row.id,
    serverId: localOnly ? null : row.id,
    version: localOnly ? null : row.version,
    requestId: null,
    payload: null,
    previousTx: stripSyncFields(row),
    status: 'pending',
    error: null,
    createdAt: now,
    updatedAt: now,
  };
  await savePendingMutation(mutation);
  void triggerSync();
}

export async function retryFailedMutations(localId?: string): Promise<void> {
  const now = Date.now();
  const targets = getPendingMutations().filter(
    item => item.status === 'failed' && (!localId || item.localId === localId),
  );
  for (const item of targets) {
    await savePendingMutation({ ...item, status: 'pending', error: null, updatedAt: now });
  }
  retryAttempt = 0;
  clearRetryTimer();
  void triggerSync();
}

export async function discardFailedMutation(localId: string): Promise<string | null> {
  const targets = getPendingMutations().filter(item => item.localId === localId);
  const fundId = targets[0]?.fundId ?? null;
  for (const item of targets) {
    await removePendingMutation(item.id);
  }
  return fundId;
}

export function triggerSync(): Promise<void> {
  if (activeSync) {
    rerunRequested = true;
    return activeSync;
  }
  clearRetryTimer();
  activeSync = runSyncPass().finally(() => {
    activeSync = null;
    if (rerunRequested) {
      rerunRequested = false;
      void triggerSync();
    }
  });
  return activeSync;
}

async function runSyncPass() {
  const syncedFunds = new Set<string>();
  const skippedIds = new Set<string>();

  while (true) {
    const queue = getPendingMutations();
    const next = queue.find(item => {
      if (item.status !== 'pending' || skippedIds.has(item.id)) return false;
      if (item.op !== 'create' && !item.serverId) return false;
      return true;
    });
    if (!next) break;

    const syncingItem: PendingMutation = { ...next, status: 'syncing', updatedAt: Date.now() };
    await savePendingMutation(syncingItem);

    const root = `/funds/${next.fundId}`;
    try {
      if (next.op === 'create' && next.payload) {
        const result = await api<Transaction | { id: string; replayed?: boolean }>(
          `${root}/transactions`,
          'POST',
          { ...next.payload, requestId: next.requestId },
        );
        const serverId = result.id;
        const serverVersion = 'version' in result && typeof result.version === 'number' ? result.version : 1;
        const committed: Transaction = { ...next.payload, id: serverId, version: serverVersion };
        await commitOverlayToSnapshots(next, committed);
        await removePendingMutation(next.id);
        for (const followUp of getPendingMutations().filter(item => item.localId === next.localId)) {
          await savePendingMutation({
            ...followUp,
            serverId,
            version: followUp.version ?? serverVersion,
            updatedAt: Date.now(),
          });
        }
      } else if (next.op === 'update' && next.payload && next.serverId) {
        const result = await api<Transaction>(
          `${root}/transactions/${next.serverId}`,
          'PATCH',
          next.payload,
          next.version ?? undefined,
        );
        const committed: Transaction = { ...next.payload, id: next.serverId, version: result.version };
        await commitOverlayToSnapshots(next, committed);
        await removePendingMutation(next.id);
        for (const followUp of getPendingMutations().filter(item => item.localId === next.localId)) {
          await savePendingMutation({
            ...followUp,
            version: result.version,
            updatedAt: Date.now(),
          });
        }
      } else if (next.op === 'delete' && next.serverId) {
        await api(`${root}/transactions/${next.serverId}`, 'DELETE', undefined, next.version ?? undefined);
        await commitOverlayToSnapshots(next, null);
        await removePendingMutation(next.id);
      }
      syncedFunds.add(next.fundId);
      retryAttempt = 0;
    } catch (error) {
      const isPermanent = error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401;
      if (isPermanent) {
        await savePendingMutation({
          ...next,
          status: 'failed',
          error: error.message,
          updatedAt: Date.now(),
        });
        skippedIds.add(next.id);
        continue;
      }
      // Network error, 5xx, or 401: keep pending and retry later
      await savePendingMutation({
        ...next,
        status: 'pending',
        updatedAt: Date.now(),
      });
      if (!(error instanceof ApiError && error.status === 401)) {
        scheduleRetry();
      }
      break;
    }
  }

  for (const fundId of syncedFunds) {
    notifyFundSynced(fundId);
  }
}

export { getPendingMutations, subscribePending };
export type { PendingMutation };
