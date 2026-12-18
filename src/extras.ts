import { useSyncExternalStore } from 'react';
import { Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as SecureStore from 'expo-secure-store';
import { accountLabel, categoryFullName, formatMoney, kindLabel, monthLabel } from './domain';
import type { Account, Category, Monthly, Transaction } from './domain';

/* ============================================================================
 * 1. Monthly Budget Store (per-fund, persisted locally)
 * ========================================================================== */

export type FundBudget = {
  monthlyLimit: string; // integer VND string or ''
  categoryLimits: Record<string, string>; // categoryId -> integer VND string
};

const emptyBudget: FundBudget = { monthlyLimit: '', categoryLimits: {} };
const budgetCache = new Map<string, FundBudget>();
const budgetListeners = new Set<() => void>();

function budgetStorageKey(fundId: string) {
  return `chi_tieu_budget_${fundId.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
}

function notifyBudgetListeners() {
  budgetListeners.forEach(listener => listener());
}

export function getFundBudget(fundId: string): FundBudget {
  return budgetCache.get(fundId) ?? emptyBudget;
}

export async function loadFundBudget(fundId: string): Promise<FundBudget> {
  if (!fundId) return emptyBudget;
  const key = budgetStorageKey(fundId);
  try {
    const raw = Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null)
      : await SecureStore.getItemAsync(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FundBudget>;
      const normalized: FundBudget = {
        monthlyLimit: typeof parsed.monthlyLimit === 'string' ? parsed.monthlyLimit : '',
        categoryLimits: parsed.categoryLimits && typeof parsed.categoryLimits === 'object' ? parsed.categoryLimits : {},
      };
      budgetCache.set(fundId, normalized);
      notifyBudgetListeners();
      return normalized;
    }
  } catch { /* Ignore malformed local budget. */ }
  if (!budgetCache.has(fundId)) {
    budgetCache.set(fundId, emptyBudget);
  }
  return budgetCache.get(fundId) ?? emptyBudget;
}

export function setFundBudget(fundId: string, next: FundBudget) {
  if (!fundId) return;
  const cleanedCategories: Record<string, string> = {};
  Object.entries(next.categoryLimits).forEach(([catId, value]) => {
    if (value && /^\d+$/.test(value) && BigInt(value) > 0n) {
      cleanedCategories[catId] = value;
    }
  });
  const normalized: FundBudget = {
    monthlyLimit: next.monthlyLimit && /^\d+$/.test(next.monthlyLimit) && BigInt(next.monthlyLimit) > 0n
      ? next.monthlyLimit
      : '',
    categoryLimits: cleanedCategories,
  };
  budgetCache.set(fundId, normalized);
  notifyBudgetListeners();
  const key = budgetStorageKey(fundId);
  const serialized = JSON.stringify(normalized);
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, serialized);
    } else {
      void SecureStore.setItemAsync(key, serialized).catch(() => {});
    }
  } catch { /* Non-fatal preference save failure. */ }
}

function subscribeBudget(listener: () => void) {
  budgetListeners.add(listener);
  return () => { budgetListeners.delete(listener); };
}

export function useFundBudget(fundId: string): FundBudget {
  return useSyncExternalStore(
    subscribeBudget,
    () => getFundBudget(fundId),
    () => getFundBudget(fundId),
  );
}

/* ============================================================================
 * 2. Daily Evening Reminder Store (persisted locally)
 * ========================================================================== */

export type ReminderConfig = {
  enabled: boolean;
  hour: number;
  minute: number;
};

const reminderStorageKey = 'chi_tieu_reminder_v1';
let currentReminder: ReminderConfig = { enabled: false, hour: 21, minute: 0 };
const reminderListeners = new Set<() => void>();

function notifyReminderListeners() {
  reminderListeners.forEach(listener => listener());
}

export function getReminder(): ReminderConfig {
  return currentReminder;
}

export function setReminder(next: ReminderConfig) {
  const clamped: ReminderConfig = {
    enabled: Boolean(next.enabled),
    hour: Math.max(0, Math.min(23, Math.floor(next.hour))),
    minute: Math.max(0, Math.min(59, Math.floor(next.minute))),
  };
  currentReminder = clamped;
  notifyReminderListeners();
  const serialized = JSON.stringify(clamped);
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(reminderStorageKey, serialized);
    } else {
      void SecureStore.setItemAsync(reminderStorageKey, serialized).catch(() => {});
    }
  } catch { /* Non-fatal preference save failure. */ }
}

export async function loadSavedReminder(): Promise<ReminderConfig> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' ? localStorage.getItem(reminderStorageKey) : null)
      : await SecureStore.getItemAsync(reminderStorageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
      if (typeof parsed.enabled === 'boolean' && typeof parsed.hour === 'number' && typeof parsed.minute === 'number') {
        currentReminder = {
          enabled: parsed.enabled,
          hour: Math.max(0, Math.min(23, Math.floor(parsed.hour))),
          minute: Math.max(0, Math.min(59, Math.floor(parsed.minute))),
        };
        notifyReminderListeners();
      }
    }
  } catch { /* Use default reminder config. */ }
  return currentReminder;
}

function subscribeReminder(listener: () => void) {
  reminderListeners.add(listener);
  return () => { reminderListeners.delete(listener); };
}

export function useReminder(): ReminderConfig {
  return useSyncExternalStore(subscribeReminder, getReminder, getReminder);
}

export function formatReminderTime(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function isPastReminderTime(config: ReminderConfig): boolean {
  if (!config.enabled) return false;
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = config.hour * 60 + config.minute;
  return currentMinutes >= targetMinutes;
}

export async function openAndroidDailyAlarm(hour: number, minute: number): Promise<void> {
  if (Platform.OS !== 'android') return;
  await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
    extra: {
      'android.intent.extra.alarm.HOUR': hour,
      'android.intent.extra.alarm.MINUTES': minute,
      'android.intent.extra.alarm.MESSAGE': 'Ghi chi tiêu hôm nay',
      'android.intent.extra.alarm.DAYS': [1, 2, 3, 4, 5, 6, 7],
      'android.intent.extra.alarm.SKIP_UI': false,
    },
  });
}

/* ============================================================================
 * 3. Monthly Summary Share & CSV Export
 * ========================================================================== */

export function buildMonthlySummaryText({
  fundName,
  month,
  monthly,
  totalBalance,
}: {
  fundName: string;
  month: string;
  monthly: Monthly;
  totalBalance?: string;
}): string {
  const lines: string[] = [
    `📊 Tóm tắt chi tiêu · ${fundName}`,
    `📅 ${monthLabel(month)}`,
    '────────────────────',
    `• Tổng thu: +${formatMoney(monthly.totalIncome)}`,
    `• Tổng chi: -${formatMoney(monthly.totalExpense)}`,
    `• Chênh lệch: ${monthly.net.startsWith('-') ? '' : '+'}${formatMoney(monthly.net)}`,
  ];
  if (totalBalance) {
    lines.push(`• Tổng số dư hiện tại: ${formatMoney(totalBalance)}`);
  }
  const diff = BigInt(monthly.comparison.difference || '0');
  if (diff !== 0n) {
    const sign = diff > 0n ? 'tăng' : 'giảm';
    const absDiff = (diff < 0n ? -diff : diff).toString();
    lines.push(`• So với ${monthLabel(monthly.comparison.previousMonth)}: ${sign} ${formatMoney(absDiff)}`);
  }
  const topCategories = [...monthly.expenseByCategory]
    .sort((a, b) => Number(BigInt(b.amount) - BigInt(a.amount)))
    .slice(0, 5);
  if (topCategories.length > 0) {
    lines.push('', '🏷️ Top danh mục chi:');
    const totalExp = BigInt(monthly.totalExpense || '0');
    topCategories.forEach((cat, idx) => {
      const pct = totalExp > 0n ? Math.round(Number((BigInt(cat.amount) * 100n) / totalExp)) : 0;
      lines.push(`${idx + 1}. ${cat.name}: ${formatMoney(cat.amount)} (${pct}%)`);
    });
  }
  return lines.join('\n');
}

export async function shareMonthlySummary(params: {
  fundName: string;
  month: string;
  monthly: Monthly;
  totalBalance?: string;
}): Promise<void> {
  const text = buildMonthlySummaryText(params);
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  }
  await Share.share({ message: text, title: `Tóm tắt ${monthLabel(params.month)}` });
}

function csvCell(value: string): string {
  const escaped = value.replace(/"/g, '""');
  return /[",\r\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

export function buildTransactionsCsv(
  rows: Transaction[],
  accounts: Account[],
  categories: Category[],
): string {
  const header = ['Ngày', 'Loại', 'Số tiền (VND)', 'Danh mục', 'Nguồn tiền', 'Nguồn nhận', 'Ghi chú'];
  const lines = [header.map(csvCell).join(',')];
  for (const row of rows) {
    const account = accounts.find(item => item.id === row.accountId);
    const target = row.targetAccountId ? accounts.find(item => item.id === row.targetAccountId) : undefined;
    const category = row.categoryId ? categories.find(item => item.id === row.categoryId) : undefined;
    const accountText = account ? `${account.name} (${accountLabel[account.kind]})` : '';
    const targetText = target ? `${target.name} (${accountLabel[target.kind]})` : '';
    const categoryText = row.kind === 'transfer' ? 'Chuyển tiền' : categoryFullName(category, categories);
    const signedAmount = row.kind === 'expense' ? `-${row.amount}` : row.amount;
    lines.push([
      row.occurredOn,
      kindLabel[row.kind],
      signedAmount,
      categoryText,
      accountText,
      targetText,
      row.note ?? '',
    ].map(csvCell).join(','));
  }
  // UTF-8 BOM so Microsoft Excel displays Vietnamese characters cleanly.
  return '\uFEFF' + lines.join('\r\n');
}

export async function exportTransactionsCsv({
  fundName,
  month,
  rows,
  accounts,
  categories,
}: {
  fundName: string;
  month: string;
  rows: Transaction[];
  accounts: Account[];
  categories: Category[];
}): Promise<{ fileName: string; count: number }> {
  const safeFund = fundName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quy';
  const fileName = `chi-tieu-${safeFund}-${month}.csv`;
  const csv = buildTransactionsCsv(rows, accounts, categories);

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
    return { fileName, count: rows.length };
  }

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!baseDir) throw new Error('Không truy cập được thư mục lưu tạm.');
  const fileUri = `${baseDir}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });

  if (Platform.OS === 'android') {
    const contentUri = await FileSystem.getContentUriAsync(fileUri);
    await IntentLauncher.startActivityAsync('android.intent.action.SEND', {
      type: 'text/csv',
      flags: 1,
      extra: {
        'android.intent.extra.STREAM': contentUri,
        'android.intent.extra.SUBJECT': `Báo cáo chi tiêu ${monthLabel(month)}`,
      },
    });
  } else {
    await Share.share({ url: fileUri, title: fileName });
  }

  return { fileName, count: rows.length };
}
