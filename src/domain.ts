export type Role = 'owner' | 'editor' | 'viewer';
export type Kind = 'expense' | 'income' | 'transfer';
export type Profile = { id: string; username: string; displayName: string };
export type Fund = { id: string; name: string; role: Role };
export type Account = {
  id: string; name: string; kind: 'cash' | 'bank';
  openingBalance: string; openingOn: string; archivedAt: string | null;
};
export type Category = {
  id: string; name: string; kind: 'expense' | 'income'; parentId?: string | null; archivedAt: string | null;
};
export type TransactionPayload = {
  kind: Kind; accountId: string; targetAccountId: string | null; categoryId: string | null;
  amount: string; occurredOn: string; note: string;
};
export type SyncStatus = 'pending' | 'failed';
export type Transaction = TransactionPayload & {
  id: string; version: number; syncStatus?: SyncStatus; syncError?: string;
};
export type TransactionPage = { items: Transaction[]; nextCursor: string | null };
export type Summary = {
  asOf: string; totalBalance: string; totalIncome: string; totalExpense: string;
  accounts: (Pick<Account, 'id' | 'name' | 'kind' | 'archivedAt'> & { balance: string })[];
};
export type Monthly = {
  month: string; totalIncome: string; totalExpense: string; net: string;
  expenseByCategory: { categoryId: string | null; parentId?: string | null; name: string; amount: string }[];
  comparison: {
    previousMonth: string; partialMonth: boolean; previousExpense: string; difference: string;
    changes: { categoryId: string | null; name: string; difference: string }[];
  };
};
export type Recurring = { note: string; categoryId: string | null; months: number; lastAmount: string; lastDate: string };
export type Member = { userId: string; username: string; displayName: string; role: Exclude<Role, 'owner'> };
export type Invitation = { id: string; username: string; role: Exclude<Role, 'owner'>; expiresAt: string; url?: string };

export const roleLabel = { owner: 'Chủ quỹ', editor: 'Được sửa', viewer: 'Chỉ xem' };
export const kindLabel = { expense: 'Chi tiền', income: 'Thu tiền', transfer: 'Chuyển tiền' };
export const accountLabel = { cash: 'Tiền mặt', bank: 'Ngân hàng' };
export const formatMoney = (amount: string) => amount.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' ₫';
export const shortDate = (value: string) => value.split('-').reverse().join('/');
export const monthLabel = (value: string) => `Tháng ${Number(value.slice(5, 7))}, ${value.slice(0, 4)}`;

export function parseAmount(value: string, opening = false) {
  const input = value.trim().toLowerCase();
  let amount: bigint;
  if (/^\d+k$/.test(input)) amount = BigInt(input.slice(0, -1)) * 1000n;
  else if (/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(input)) amount = BigInt(input.replaceAll('.', ''));
  else return null;
  if (amount > 999_999_999_999_999n || amount < (opening ? -999_999_999_999_999n : 1n)) return null;
  return amount.toString();
}

export function today() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function shiftMonth(value: string, offset: number) {
  const date = new Date(`${value}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function shiftDay(value: string, offset: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function dayHeading(value: string) {
  const now = today();
  if (value === now) return `Hôm nay · ${shortDate(value)}`;
  if (value === shiftDay(now, -1)) return `Hôm qua · ${shortDate(value)}`;
  return shortDate(value);
}

export const message = (error: unknown) => error instanceof Error ? error.message : 'Có lỗi khi xử lý.';

export function categoryFullName(category: Category | undefined, categories: Category[]) {
  if (!category) return 'Không phân loại';
  if (!category.parentId) return category.name;
  const parent = categories.find(item => item.id === category.parentId);
  return parent ? `${parent.name} / ${category.name}` : category.name;
}
