import type { Account, Category, Fund, Monthly, Profile, Recurring, Summary, TransactionPage } from './domain';

const profile: Profile = { id: 'demo-user', username: 'demo', displayName: 'Trần Trung Kiên' };
const fund: Fund = { id: 'demo-fund', name: 'Quỹ chung', role: 'owner' };
const accounts: Account[] = [
  { id: 'cash', name: 'Ví tiền mặt', kind: 'cash', openingBalance: '2476005', openingOn: '2026-01-01', archivedAt: null },
  { id: 'bank', name: 'Ngân hàng', kind: 'bank', openingBalance: '2000000', openingOn: '2026-01-01', archivedAt: null },
];
const categories: Category[] = [
  { id: 'food', name: 'Ăn uống', kind: 'expense', archivedAt: null },
  { id: 'shopping', name: 'Mua sắm', kind: 'expense', archivedAt: null },
  { id: 'travel', name: 'Di chuyển', kind: 'expense', archivedAt: null },
  { id: 'other', name: 'Chi khác', kind: 'expense', archivedAt: null },
  { id: 'salary', name: 'Lương', kind: 'income', archivedAt: null },
];
const summary: Summary = {
  asOf: '2026-12-12', totalBalance: '4476005', totalIncome: '50000000', totalExpense: '45523995',
  accounts: accounts.map(row => ({ id: row.id, name: row.name, kind: row.kind, archivedAt: null, balance: row.openingBalance })),
};
const recurring: Recurring[] = [
  { note: 'Tiền điện', categoryId: 'other', months: 5, lastAmount: '420000', lastDate: '2026-12-08' },
];
const history: TransactionPage = { items: [
  { id: 't1', kind: 'expense', accountId: 'cash', targetAccountId: null, categoryId: 'food', amount: '120000', occurredOn: '2026-12-12', note: 'Ăn trưa', version: 1 },
  { id: 't2', kind: 'expense', accountId: 'bank', targetAccountId: null, categoryId: 'shopping', amount: '300000', occurredOn: '2026-12-11', note: 'Mua đồ gia đình', version: 1 },
], nextCursor: null };

const series: Record<string, [number, number]> = {
  '2026-07': [4_200_000, 2_100_000], '2026-08': [4_500_000, 2_300_000],
  '2026-09': [4_800_000, 2_200_000], '2026-10': [4_700_000, 2_100_000],
  '2026-11': [4_900_000, 2_180_000], '2026-12': [5_000_000, 2_450_000],
};

function monthBefore(value: string) {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

function monthly(month: string): Monthly {
  const [income, expense] = series[month] ?? [0, 0];
  const previousMonth = monthBefore(month);
  const previousExpense = series[previousMonth]?.[1] ?? 0;
  return {
    month, totalIncome: String(income), totalExpense: String(expense), net: String(income - expense),
    expenseByCategory: month === '2026-12' ? [
      { categoryId: 'food', name: 'Ăn uống', amount: '1200000' },
      { categoryId: 'shopping', name: 'Mua sắm', amount: '650000' },
      { categoryId: 'travel', name: 'Di chuyển', amount: '400000' },
      { categoryId: 'other', name: 'Chi khác', amount: '200000' },
    ] : expense ? [{ categoryId: 'food', name: 'Ăn uống', amount: String(expense) }] : [],
    comparison: { previousMonth, partialMonth: month === '2026-12', previousExpense: String(previousExpense),
      difference: String(expense - previousExpense), changes: [] },
  };
}

export async function demoApi<T>(path: string, method: string): Promise<T> {
  if (method !== 'GET' && path !== '/auth/logout') throw new Error('Bản demo chỉ dùng để xem giao diện.');
  let value: unknown;
  if (path === '/auth/me') value = profile;
  else if (path === '/auth/logout') value = undefined;
  else if (path === '/funds') value = [fund];
  else if (path === '/funds/demo-fund/accounts') value = accounts;
  else if (path === '/funds/demo-fund/categories') value = categories;
  else if (path === '/funds/demo-fund/summary') value = summary;
  else if (path.startsWith('/funds/demo-fund/reports/monthly?'))
    value = monthly(new URLSearchParams(path.split('?')[1]).get('month') ?? '2026-12');
  else if (path === '/funds/demo-fund/reports/recurring') value = recurring;
  else if (path.startsWith('/funds/demo-fund/transactions')) {
    const query = new URLSearchParams(path.includes('?') ? path.split('?')[1] : '');
    const kind = query.get('kind');
    const accountId = query.get('accountId');
    const categoryId = query.get('categoryId');
    value = {
      items: history.items.filter(row =>
        (!kind || row.kind === kind) && (!accountId || row.accountId === accountId) && (!categoryId || row.categoryId === categoryId)),
      nextCursor: null,
    };
  }
  else if (path === '/funds/demo-fund/members' || path === '/funds/demo-fund/invitations') value = [];
  else throw new Error(`Bản demo chưa có dữ liệu cho ${path}.`);
  return value as T;
}
