import { today } from './domain';
import type { Category, Monthly, Summary, SyncStatus, Transaction, TransactionPage, TransactionPayload } from './domain';

export type PendingOp = 'create' | 'update' | 'delete';
export type PendingStatus = 'pending' | 'syncing' | 'failed';

export type PendingMutation = {
  id: string;
  userId: string;
  fundId: string;
  op: PendingOp;
  localId: string;
  serverId: string | null;
  version: number | null;
  requestId: string | null;
  payload: TransactionPayload | null;
  previousTx: Transaction | null;
  status: PendingStatus;
  error: string | null;
  createdAt: number;
  updatedAt: number;
};

type EffectiveChange = {
  original: Transaction | null;
  current: Transaction | null;
  createdAt: number;
};

function toSyncStatus(status: PendingStatus): SyncStatus {
  return status === 'failed' ? 'failed' : 'pending';
}

function reduceFundMutations(mutations: PendingMutation[]): Map<string, EffectiveChange> {
  const ordered = [...mutations].sort((a, b) => a.createdAt - b.createdAt);
  const map = new Map<string, EffectiveChange>();
  for (const m of ordered) {
    const syncStatus = toSyncStatus(m.status);
    const syncError = m.status === 'failed' ? (m.error ?? undefined) : undefined;
    const existing = map.get(m.localId);
    if (m.op === 'create' && m.payload) {
      map.set(m.localId, {
        original: null,
        current: { ...m.payload, id: m.localId, version: 0, syncStatus, syncError },
        createdAt: m.createdAt,
      });
    } else if (m.op === 'update' && m.payload) {
      const original = existing ? existing.original : m.previousTx;
      const version = m.version ?? existing?.current?.version ?? m.previousTx?.version ?? 0;
      map.set(m.localId, {
        original,
        current: { ...m.payload, id: m.localId, version, syncStatus, syncError },
        createdAt: existing?.createdAt ?? m.createdAt,
      });
    } else if (m.op === 'delete') {
      if (existing && existing.original === null) {
        map.delete(m.localId);
      } else {
        map.set(m.localId, {
          original: existing ? existing.original : m.previousTx,
          current: null,
          createdAt: existing?.createdAt ?? m.createdAt,
        });
      }
    }
  }
  return map;
}

function matchesTransactionQuery(tx: Transaction, params: URLSearchParams, categories: Category[] | undefined): boolean {
  const month = params.get('month');
  if (month && !tx.occurredOn.startsWith(month)) return false;
  const kind = params.get('kind');
  if (kind && tx.kind !== kind) return false;
  const accountId = params.get('accountId');
  if (accountId && tx.accountId !== accountId && tx.targetAccountId !== accountId) return false;
  const categoryId = params.get('categoryId');
  if (categoryId) {
    if (params.get('includeChildren') === 'true') {
      const childIds = new Set(
        (categories ?? []).filter(c => c.parentId === categoryId).map(c => c.id),
      );
      if (tx.categoryId !== categoryId && (!tx.categoryId || !childIds.has(tx.categoryId))) return false;
    } else if (tx.categoryId !== categoryId) {
      return false;
    }
  }
  return true;
}

function applyTransactionPageOverlay(
  page: TransactionPage,
  queryString: string,
  changes: Map<string, EffectiveChange>,
  categories: Category[] | undefined,
): TransactionPage {
  if (changes.size === 0) return page;
  const params = new URLSearchParams(queryString);
  const affectedIds = new Set<string>();
  for (const [localId, change] of changes) {
    affectedIds.add(localId);
    if (change.original?.id) affectedIds.add(change.original.id);
  }
  const baseItems = page.items.filter(item => !affectedIds.has(item.id));
  if (params.has('cursor')) {
    return { ...page, items: baseItems };
  }
  const added: { tx: Transaction; createdAt: number }[] = [];
  for (const change of changes.values()) {
    if (change.current && matchesTransactionQuery(change.current, params, categories)) {
      added.push({ tx: change.current, createdAt: change.createdAt });
    }
  }
  if (added.length === 0) return { ...page, items: baseItems };
  added.sort((a, b) => b.tx.occurredOn.localeCompare(a.tx.occurredOn) || b.createdAt - a.createdAt);

  // Merge added pending items into baseItems sorted by occurredOn DESC (pending items appear first on same date)
  const merged: Transaction[] = [];
  let i = 0;
  let j = 0;
  while (i < added.length && j < baseItems.length) {
    if (added[i].tx.occurredOn >= baseItems[j].occurredOn) {
      merged.push(added[i].tx);
      i++;
    } else {
      merged.push(baseItems[j]);
      j++;
    }
  }
  while (i < added.length) merged.push(added[i++].tx);
  while (j < baseItems.length) merged.push(baseItems[j++]);
  return { ...page, items: merged };
}

function applySummaryDelta(
  totals: { balance: bigint; income: bigint; expense: bigint },
  accountBalances: Map<string, bigint>,
  tx: Transaction,
  sign: 1n | -1n,
) {
  const amount = BigInt(tx.amount) * sign;
  if (tx.kind === 'income') {
    totals.income += amount;
    totals.balance += amount;
    if (accountBalances.has(tx.accountId)) {
      accountBalances.set(tx.accountId, accountBalances.get(tx.accountId)! + amount);
    }
  } else if (tx.kind === 'expense') {
    totals.expense += amount;
    totals.balance -= amount;
    if (accountBalances.has(tx.accountId)) {
      accountBalances.set(tx.accountId, accountBalances.get(tx.accountId)! - amount);
    }
  } else if (tx.kind === 'transfer') {
    if (accountBalances.has(tx.accountId)) {
      accountBalances.set(tx.accountId, accountBalances.get(tx.accountId)! - amount);
    }
    if (tx.targetAccountId && accountBalances.has(tx.targetAccountId)) {
      accountBalances.set(tx.targetAccountId, accountBalances.get(tx.targetAccountId)! + amount);
    }
  }
}

function applySummaryOverlay(summary: Summary, changes: Map<string, EffectiveChange>): Summary {
  if (changes.size === 0) return summary;
  const now = today();
  const totals = {
    balance: BigInt(summary.totalBalance),
    income: BigInt(summary.totalIncome),
    expense: BigInt(summary.totalExpense),
  };
  const accountBalances = new Map<string, bigint>();
  for (const acc of summary.accounts) {
    accountBalances.set(acc.id, BigInt(acc.balance));
  }
  for (const change of changes.values()) {
    if (change.original && change.original.occurredOn <= now) {
      applySummaryDelta(totals, accountBalances, change.original, -1n);
    }
    if (change.current && change.current.occurredOn <= now) {
      applySummaryDelta(totals, accountBalances, change.current, 1n);
    }
  }
  return {
    ...summary,
    totalBalance: totals.balance.toString(),
    totalIncome: totals.income.toString(),
    totalExpense: totals.expense.toString(),
    accounts: summary.accounts.map(acc => ({
      ...acc,
      balance: (accountBalances.get(acc.id) ?? BigInt(acc.balance)).toString(),
    })),
  };
}

function applyMonthlyOverlay(
  monthly: Monthly,
  changes: Map<string, EffectiveChange>,
  categories: Category[] | undefined,
): Monthly {
  if (changes.size === 0) return monthly;
  let income = BigInt(monthly.totalIncome);
  let expense = BigInt(monthly.totalExpense);
  const byCategory = new Map<string, { categoryId: string | null; parentId: string | null; name: string; amount: bigint }>();
  for (const row of monthly.expenseByCategory) {
    const matched = row.categoryId ? categories?.find(c => c.id === row.categoryId) : undefined;
    byCategory.set(row.categoryId ?? '__none__', {
      categoryId: row.categoryId,
      parentId: row.parentId ?? matched?.parentId ?? null,
      name: row.name,
      amount: BigInt(row.amount),
    });
  }

  const categoryInfo = (id: string | null) => {
    if (!id) return { name: 'Không phân loại', parentId: null as string | null };
    const found = categories?.find(c => c.id === id);
    return { name: found?.name ?? 'Không phân loại', parentId: found?.parentId ?? null };
  };

  const applyTx = (tx: Transaction, sign: 1n | -1n) => {
    if (!tx.occurredOn.startsWith(monthly.month)) return;
    const amount = BigInt(tx.amount) * sign;
    if (tx.kind === 'income') {
      income += amount;
    } else if (tx.kind === 'expense') {
      expense += amount;
      const key = tx.categoryId ?? '__none__';
      const existing = byCategory.get(key);
      if (existing) {
        existing.amount += amount;
      } else {
        const info = categoryInfo(tx.categoryId);
        byCategory.set(key, { categoryId: tx.categoryId, parentId: info.parentId, name: info.name, amount });
      }
    }
  };

  for (const change of changes.values()) {
    if (change.original) applyTx(change.original, -1n);
    if (change.current) applyTx(change.current, 1n);
  }

  const expenseByCategory = Array.from(byCategory.values())
    .filter(row => row.amount > 0n)
    .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : a.name.localeCompare(b.name)))
    .map(row => ({ categoryId: row.categoryId, parentId: row.parentId, name: row.name, amount: row.amount.toString() }));

  const previousExpense = BigInt(monthly.comparison.previousExpense);
  return {
    ...monthly,
    totalIncome: income.toString(),
    totalExpense: expense.toString(),
    net: (income - expense).toString(),
    expenseByCategory,
    comparison: {
      ...monthly.comparison,
      difference: (expense - previousExpense).toString(),
    },
  };
}

export function applyPendingOverlay<T>(
  path: string,
  data: T,
  allPending: PendingMutation[],
  getCategories: (fundId: string) => Category[] | undefined,
): T {
  if (!data || allPending.length === 0) return data;
  const txMatch = /^\/funds\/([^/]+)\/transactions(?:\?(.*))?$/.exec(path);
  if (txMatch) {
    const [, fundId, query = ''] = txMatch;
    const fundPending = allPending.filter(m => m.fundId === fundId);
    if (fundPending.length === 0) return data;
    return applyTransactionPageOverlay(data as unknown as TransactionPage, query, reduceFundMutations(fundPending), getCategories(fundId)) as unknown as T;
  }
  const summaryMatch = /^\/funds\/([^/]+)\/summary$/.exec(path);
  if (summaryMatch) {
    const [, fundId] = summaryMatch;
    const fundPending = allPending.filter(m => m.fundId === fundId);
    if (fundPending.length === 0) return data;
    return applySummaryOverlay(data as unknown as Summary, reduceFundMutations(fundPending)) as unknown as T;
  }
  const monthlyMatch = /^\/funds\/([^/]+)\/reports\/monthly\?month=(\d{4}-\d{2})$/.exec(path);
  if (monthlyMatch) {
    const [, fundId] = monthlyMatch;
    const fundPending = allPending.filter(m => m.fundId === fundId);
    if (fundPending.length === 0) return data;
    return applyMonthlyOverlay(data as unknown as Monthly, reduceFundMutations(fundPending), getCategories(fundId)) as unknown as T;
  }
  return data;
}
