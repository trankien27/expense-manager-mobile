import type { Account, Category, Fund, Monthly, Profile, Recurring, Summary, TransactionPage } from './domain';

const profile: Profile = { id: 'demo-user', username: 'demo', displayName: 'Trần Trung Kiên' };
const fund: Fund = { id: 'demo-fund', name: 'Quỹ chung', role: 'owner' };
const accounts: Account[] = [
  { id: 'cash', name: 'Ví tiền mặt', kind: 'cash', openingBalance: '2476005', openingOn: '2026-01-01', archivedAt: null },
  { id: 'bank', name: 'Ngân hàng', kind: 'bank', openingBalance: '2000000', openingOn: '2026-01-01', archivedAt: null },
];
const categories: Category[] = [
  { id: 'food', name: 'Ăn uống', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'food-market', name: 'Đi chợ', kind: 'expense', parentId: 'food', archivedAt: null },
  { id: 'food-breakfast', name: 'Ăn sáng', kind: 'expense', parentId: 'food', archivedAt: null },
  { id: 'food-coffee', name: 'Cà phê', kind: 'expense', parentId: 'food', archivedAt: null },
  { id: 'bills', name: 'Hóa đơn', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'bills-utility', name: 'Điện nước', kind: 'expense', parentId: 'bills', archivedAt: null },
  { id: 'bills-phone', name: 'Điện thoại', kind: 'expense', parentId: 'bills', archivedAt: null },
  { id: 'home', name: 'Nhà cửa', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'home-repair', name: 'Sửa chữa', kind: 'expense', parentId: 'home', archivedAt: null },
  { id: 'home-goods', name: 'Đồ gia dụng', kind: 'expense', parentId: 'home', archivedAt: null },
  { id: 'travel', name: 'Di chuyển', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'travel-fuel', name: 'Xăng xe', kind: 'expense', parentId: 'travel', archivedAt: null },
  { id: 'shopping', name: 'Mua sắm', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'shopping-clothes', name: 'Trang phục', kind: 'expense', parentId: 'shopping', archivedAt: null },
  { id: 'health', name: 'Sức khỏe', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'health-insurance', name: 'Bảo hiểm', kind: 'expense', parentId: 'health', archivedAt: null },
  { id: 'family', name: 'Gia đình', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'family-kids', name: 'Con cái', kind: 'expense', parentId: 'family', archivedAt: null },
  { id: 'family-gift', name: 'Quà tặng', kind: 'expense', parentId: 'family', archivedAt: null },
  { id: 'study', name: 'Học tập', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'fun', name: 'Giải trí', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'fun-play', name: 'Vui chơi', kind: 'expense', parentId: 'fun', archivedAt: null },
  { id: 'fun-trip', name: 'Du lịch', kind: 'expense', parentId: 'fun', archivedAt: null },
  { id: 'other', name: 'Chi khác', kind: 'expense', parentId: null, archivedAt: null },
  { id: 'salary', name: 'Lương', kind: 'income', parentId: null, archivedAt: null },
  { id: 'bonus', name: 'Thưởng', kind: 'income', parentId: null, archivedAt: null },
  { id: 'income-other', name: 'Thu khác', kind: 'income', parentId: null, archivedAt: null },
  { id: 'income-biz', name: 'Kinh doanh', kind: 'income', parentId: 'income-other', archivedAt: null },
  { id: 'income-refund', name: 'Hoàn tiền', kind: 'income', parentId: 'income-other', archivedAt: null },
];
const summary: Summary = {
  asOf: '2026-12-12', totalBalance: '4476005', totalIncome: '50000000', totalExpense: '45523995',
  accounts: accounts.map(row => ({ id: row.id, name: row.name, kind: row.kind, archivedAt: null, balance: row.openingBalance })),
};
const recurring: Recurring[] = [
  { note: 'Tiền điện', categoryId: 'other', months: 5, lastAmount: '420000', lastDate: '2026-12-08' },
];
const history: TransactionPage = { items: [
  { id: 't1', kind: 'expense', accountId: 'cash', targetAccountId: null, categoryId: 'food-breakfast', amount: '120000', occurredOn: '2026-12-12', note: 'Ăn sáng', version: 1 },
  { id: 't2', kind: 'expense', accountId: 'bank', targetAccountId: null, categoryId: 'home-goods', amount: '300000', occurredOn: '2026-12-11', note: 'Mua đồ gia đình', version: 1 },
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
      { categoryId: 'food-breakfast', parentId: 'food', name: 'Ăn sáng', amount: '750000' },
      { categoryId: 'food-coffee', parentId: 'food', name: 'Cà phê', amount: '450000' },
      { categoryId: 'home-goods', parentId: 'home', name: 'Đồ gia dụng', amount: '650000' },
      { categoryId: 'travel-fuel', parentId: 'travel', name: 'Xăng xe', amount: '400000' },
      { categoryId: 'bills-utility', parentId: 'bills', name: 'Điện nước', amount: '200000' },
    ] : expense ? [{ categoryId: 'food', parentId: null, name: 'Ăn uống', amount: String(expense) }] : [],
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
    const includeChildren = query.get('includeChildren') === 'true';
    const childIds = includeChildren && categoryId
      ? new Set(categories.filter(c => c.parentId === categoryId).map(c => c.id))
      : null;
    value = {
      items: history.items.filter(row =>
        (!kind || row.kind === kind) &&
        (!accountId || row.accountId === accountId) &&
        (!categoryId || row.categoryId === categoryId || Boolean(childIds && row.categoryId && childIds.has(row.categoryId)))),
      nextCursor: null,
    };
  }
  else if (path === '/funds/demo-fund/members' || path === '/funds/demo-fund/invitations') value = [];
  else throw new Error(`Bản demo chưa có dữ liệu cho ${path}.`);
  return value as T;
}
