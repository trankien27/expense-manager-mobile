import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { categoryFullName, formatMoney, monthLabel, parseAmount, shortDate, today } from './domain';
import type { Account, Category, Monthly, Transaction } from './domain';
import {
  exportTransactionsCsv, formatReminderTime, isPastReminderTime, openAndroidDailyAlarm,
  setFundBudget, setReminder, shareMonthlySummary, useFundBudget, useReminder,
} from './extras';
import { AnimatedProgress, FadeSlide, MotionPressable } from './motion';
import { useTheme } from './theme';
import { Action, Card, colors, ErrorNote, Field, Icon, SectionTitle, Sheet } from './ui';

function compactMoney(amount: bigint): string {
  const neg = amount < 0n;
  const abs = neg ? -amount : amount;
  const num = Number(abs);
  const prefix = neg ? '-' : '';
  if (num >= 1_000_000_000) return `${prefix}${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}tỷ`;
  if (num >= 1_000_000) return `${prefix}${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (num >= 1_000) return `${prefix}${Math.round(num / 1_000)}k`;
  return `${prefix}${num}`;
}

function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function remainingDaysInCurrentMonth(month: string): number {
  const now = today();
  const totalDays = daysInMonth(month);
  if (now.slice(0, 7) !== month) return totalDays;
  const currentDay = Number(now.slice(8, 10));
  return Math.max(1, totalDays - currentDay + 1);
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

/* ============================================================================
 * Feature 1: Monthly Budget Card & Budget Editor Sheet
 * ========================================================================== */

export function BudgetOverviewCard({
  fundId,
  monthly,
  categories,
  onEdit,
}: {
  fundId: string;
  monthly?: Monthly;
  categories: Category[];
  onEdit: () => void;
}) {
  const { palette } = useTheme();
  const budget = useFundBudget(fundId);
  const month = monthly?.month ?? today().slice(0, 7);
  const limit = budget.monthlyLimit ? BigInt(budget.monthlyLimit) : 0n;
  const spent = BigInt(monthly?.totalExpense ?? '0');

  const categoryEntries = Object.entries(budget.categoryLimits).filter(([, val]) => val && BigInt(val) > 0n);
  const hasAnyBudget = limit > 0n || categoryEntries.length > 0;

  if (!hasAnyBudget) {
    return <FadeSlide offset={12} delay={50}>
      <Card>
        <Pressable accessibilityRole="button" onPress={onEdit}
          style={({ pressed }) => [styles.budgetEmptyRow, pressed && styles.pressed]}>
          <View style={[styles.iconTile, { backgroundColor: palette.light }]}>
            <Icon name="speedometer-outline" size={20} color={palette.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.budgetEmptyTitle, { color: palette.ink }]}>Hạn mức chi tiêu tháng</Text>
            <Text style={[styles.mutedSmall, { color: palette.muted }]}>Đặt hạn mức để theo dõi tốc độ chi & số tiền còn được tiêu/ngày</Text>
          </View>
          <View style={[styles.pillBtn, { backgroundColor: palette.light }]}>
            <Text style={[styles.pillBtnText, { color: palette.accent }]}>Đặt ngay</Text>
          </View>
        </Pressable>
      </Card>
    </FadeSlide>;
  }

  const ratio = limit > 0n ? Number((spent * 1000n) / limit) / 1000 : 0;
  const percent = Math.round(ratio * 100);
  const remaining = limit - spent;
  const daysLeft = remainingDaysInCurrentMonth(month);
  const perDay = remaining > 0n ? remaining / BigInt(daysLeft) : 0n;
  const statusColor = ratio >= 1 ? palette.danger : ratio >= 0.8 ? palette.amber : palette.income;
  const statusBg = ratio >= 1 ? 'rgba(217, 68, 108, 0.12)' : ratio >= 0.8 ? 'rgba(245, 166, 75, 0.16)' : 'rgba(46, 158, 114, 0.13)';

  // Compute spend by root category for category budgets
  const categorySpendMap = new Map<string, bigint>();
  for (const row of monthly?.expenseByCategory ?? []) {
    if (!row.categoryId) continue;
    const amt = BigInt(row.amount || '0');
    categorySpendMap.set(row.categoryId, (categorySpendMap.get(row.categoryId) ?? 0n) + amt);
    if (row.parentId) {
      categorySpendMap.set(row.parentId, (categorySpendMap.get(row.parentId) ?? 0n) + amt);
    }
  }

  return <FadeSlide offset={12} delay={50}>
    <Card>
      <View style={styles.split}>
        <View style={styles.rowCenter}>
          <SectionTitle>Hạn mức {monthLabel(month)}</SectionTitle>
          {limit > 0n && <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
            <Text style={[styles.statusBadgeText, { color: statusColor }]}>{percent}%</Text>
          </View>}
        </View>
        <Pressable accessibilityRole="button" onPress={onEdit} style={({ pressed }) => [styles.editLink, pressed && styles.pressed]}>
          <Icon name="create-outline" size={14} color={palette.accent} />
          <Text style={[styles.editLinkText, { color: palette.accent }]}>Sửa</Text>
        </Pressable>
      </View>

      {limit > 0n && <View style={styles.budgetMain}>
        <View style={styles.split}>
          <Text style={[styles.budgetSpent, { color: palette.ink }]}>
            {formatMoney(spent.toString())}
            <Text style={[styles.budgetOf, { color: palette.muted }]}> / {formatMoney(limit.toString())}</Text>
          </Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: palette.light, height: 9 }]}>
          <AnimatedProgress percent={Math.min(100, Math.round(ratio * 100))} style={[styles.progressFill, { backgroundColor: statusColor }]} />
        </View>
        <View style={[styles.dailyBox, { backgroundColor: statusBg }]}>
          <Icon name={remaining >= 0n ? 'sparkles-outline' : 'warning-outline'} size={16} color={statusColor} />
          <Text style={[styles.dailyBoxText, { color: statusColor }]}>
            {remaining >= 0n
              ? `Còn ${formatMoney(remaining.toString())} · Được tiêu ~${formatMoney(perDay.toString())}/ngày (${daysLeft} ngày còn lại)`
              : `Đã vượt hạn mức ${formatMoney((-remaining).toString())}`}
          </Text>
        </View>
      </View>}

      {categoryEntries.length > 0 && <View style={styles.catBudgetList}>
        {categoryEntries.slice(0, 5).map(([catId, catLimitStr]) => {
          const cat = categories.find(item => item.id === catId);
          if (!cat) return null;
          const catLimit = BigInt(catLimitStr);
          const catSpent = categorySpendMap.get(catId) ?? 0n;
          const catRatio = catLimit > 0n ? Number((catSpent * 1000n) / catLimit) / 1000 : 0;
          const catColor = catRatio >= 1 ? palette.danger : catRatio >= 0.8 ? palette.amber : palette.accent;
          return <View key={catId} style={styles.catBudgetRow}>
            <View style={styles.split}>
              <Text numberOfLines={1} style={[styles.catBudgetName, { color: palette.ink }]}>{cat.name}</Text>
              <Text style={[styles.catBudgetVal, { color: catRatio >= 1 ? palette.danger : palette.muted }]}>
                {compactMoney(catSpent)} / {compactMoney(catLimit)} ({Math.round(catRatio * 100)}%)
              </Text>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: palette.light, height: 6 }]}>
              <AnimatedProgress percent={Math.min(100, Math.round(catRatio * 100))} style={[styles.progressFill, { backgroundColor: catColor }]} />
            </View>
          </View>;
        })}
      </View>}
    </Card>
  </FadeSlide>;
}

const budgetPresets = [
  { label: '5tr', value: '5000000' },
  { label: '8tr', value: '8000000' },
  { label: '10tr', value: '10000000' },
  { label: '15tr', value: '15000000' },
  { label: '20tr', value: '20000000' },
];

export function BudgetSheet({
  fundId,
  categories,
  close,
  saved,
}: {
  fundId: string;
  categories: Category[];
  close: () => void;
  saved: (msg: string) => void;
}) {
  const { palette } = useTheme();
  const current = useFundBudget(fundId);
  const [monthlyInput, setMonthlyInput] = useState(current.monthlyLimit);
  const [catInputs, setCatInputs] = useState<Record<string, string>>(() => ({ ...current.categoryLimits }));
  const [error, setError] = useState('');

  const rootExpenseCategories = categories.filter(item => item.kind === 'expense' && !item.parentId && !item.archivedAt);

  function handleSave() {
    let parsedMonthly = '';
    if (monthlyInput.trim()) {
      const parsed = parseAmount(monthlyInput);
      if (!parsed) {
        setError('Hạn mức tháng chưa hợp lệ (vd: 10000000 hoặc 10000k).');
        return;
      }
      parsedMonthly = parsed;
    }
    const nextCats: Record<string, string> = {};
    for (const [catId, raw] of Object.entries(catInputs)) {
      if (!raw.trim()) continue;
      const parsed = parseAmount(raw);
      if (!parsed) {
        const name = rootExpenseCategories.find(c => c.id === catId)?.name ?? 'danh mục';
        setError(`Hạn mức cho "${name}" chưa hợp lệ.`);
        return;
      }
      nextCats[catId] = parsed;
    }
    setFundBudget(fundId, { monthlyLimit: parsedMonthly, categoryLimits: nextCats });
    saved(parsedMonthly || Object.keys(nextCats).length > 0 ? 'Đã lưu hạn mức chi tiêu' : 'Đã xóa hạn mức');
  }

  function handleClear() {
    setFundBudget(fundId, { monthlyLimit: '', categoryLimits: {} });
    saved('Đã xóa hạn mức chi tiêu');
  }

  return <Sheet title="Hạn mức chi tiêu tháng" close={close}>
    <Field label="Tổng hạn mức chi trong tháng (VND)" value={monthlyInput}
      onChangeText={val => { setMonthlyInput(val); setError(''); }}
      placeholder="Ví dụ: 10000000 hoặc 10000k" keyboardType="numeric" />
    <View style={styles.presetRow}>
      {budgetPresets.map(preset => {
        const active = monthlyInput === preset.value;
        return <Pressable key={preset.value} accessibilityRole="button"
          onPress={() => { setMonthlyInput(preset.value); setError(''); }}
          style={[styles.presetChip, { borderColor: active ? palette.accent : palette.border, backgroundColor: active ? palette.blush : palette.paper }]}>
          <Text style={[styles.presetText, { color: active ? palette.accent : palette.ink }]}>{preset.label}</Text>
        </Pressable>;
      })}
    </View>

    {rootExpenseCategories.length > 0 && <View style={styles.catEditorBlock}>
      <Text style={[styles.subHeader, { color: palette.muted }]}>Hạn mức theo danh mục (tuỳ chọn)</Text>
      {rootExpenseCategories.slice(0, 8).map(cat => (
        <View key={cat.id} style={styles.catInputRow}>
          <Text numberOfLines={1} style={[styles.catInputLabel, { color: palette.ink }]}>{cat.name}</Text>
          <TextInput
            value={catInputs[cat.id] ?? ''}
            onChangeText={val => { setCatInputs(prev => ({ ...prev, [cat.id]: val })); setError(''); }}
            placeholder="Không giới hạn"
            placeholderTextColor={palette.muted}
            keyboardType="numeric"
            style={[styles.catInputBox, { borderColor: palette.border, color: palette.ink, backgroundColor: palette.paper }]}
          />
        </View>
      ))}
    </View>}

    <ErrorNote error={error} />
    <Action label="Lưu hạn mức" icon="checkmark" onPress={handleSave} />
    {(current.monthlyLimit || Object.keys(current.categoryLimits).length > 0) && (
      <Action label="Xóa toàn bộ hạn mức" tone="light" onPress={handleClear} />
    )}
  </Sheet>;
}

/* ============================================================================
 * Feature 2: Calendar Heatmap View (Lịch chi tiêu theo ngày)
 * ========================================================================== */

const weekDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export function ExpenseCalendarCard({
  month,
  rows,
  selectedDay,
  onSelectDay,
}: {
  month: string;
  rows: Transaction[];
  selectedDay: string;
  onSelectDay: (day: string) => void;
}) {
  const { palette } = useTheme();
  const [year, monthNum] = month.split('-').map(Number);
  const totalDays = daysInMonth(month);
  // JS getDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> convert to Mon=0..Sun=6
  const firstWeekday = (new Date(year, monthNum - 1, 1).getDay() + 6) % 7;
  const todayStr = today();

  const dailyExpense = new Map<string, bigint>();
  const dailyIncome = new Map<string, bigint>();
  let maxExpense = 0n;
  let totalExpense = 0n;
  let peakDay = '';

  for (const row of rows) {
    if (!row.occurredOn.startsWith(month)) continue;
    const amt = BigInt(row.amount || '0');
    if (row.kind === 'expense') {
      const next = (dailyExpense.get(row.occurredOn) ?? 0n) + amt;
      dailyExpense.set(row.occurredOn, next);
      totalExpense += amt;
      if (next > maxExpense) {
        maxExpense = next;
        peakDay = row.occurredOn;
      }
    } else if (row.kind === 'income') {
      dailyIncome.set(row.occurredOn, (dailyIncome.get(row.occurredOn) ?? 0n) + amt);
    }
  }

  const activeSpendDays = dailyExpense.size;
  const avgPerSpendDay = activeSpendDays > 0 ? totalExpense / BigInt(activeSpendDays) : 0n;

  const cells: { key: string; dayNum?: number; dateStr?: string }[] = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ key: `pad-start-${i}` });
  }
  for (let d = 1; d <= totalDays; d++) {
    const dateStr = `${month}-${String(d).padStart(2, '0')}`;
    cells.push({ key: dateStr, dayNum: d, dateStr });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ key: `pad-end-${cells.length}` });
  }

  const weeks: typeof cells[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  function heatColor(exp: bigint): string {
    if (exp <= 0n || maxExpense <= 0n) return 'transparent';
    const ratio = Number((exp * 100n) / maxExpense) / 100;
    if (ratio >= 0.75) return `${palette.accent}52`;
    if (ratio >= 0.45) return `${palette.accent}36`;
    if (ratio >= 0.2) return `${palette.accent}22`;
    return `${palette.accent}14`;
  }

  return <Card>
    <View style={styles.split}>
      <SectionTitle>Lịch chi tiêu · {monthLabel(month)}</SectionTitle>
      {Boolean(selectedDay) && (
        <Pressable accessibilityRole="button" onPress={() => onSelectDay('')} style={styles.editLink}>
          <Text style={[styles.editLinkText, { color: palette.accent }]}>Bỏ chọn ngày</Text>
        </Pressable>
      )}
    </View>

    <View style={styles.calSummaryRow}>
      <View style={[styles.calStatTile, { backgroundColor: palette.light }]}>
        <Text style={[styles.calStatLabel, { color: palette.muted }]}>Ngày có chi</Text>
        <Text style={[styles.calStatVal, { color: palette.ink }]}>{activeSpendDays}/{totalDays}</Text>
      </View>
      <View style={[styles.calStatTile, { backgroundColor: palette.light }]}>
        <Text style={[styles.calStatLabel, { color: palette.muted }]}>TB ngày chi</Text>
        <Text style={[styles.calStatVal, { color: palette.ink }]}>{avgPerSpendDay > 0n ? compactMoney(avgPerSpendDay) : '0 ₫'}</Text>
      </View>
      <View style={[styles.calStatTile, { backgroundColor: palette.light }]}>
        <Text style={[styles.calStatLabel, { color: palette.muted }]}>Cao nhất</Text>
        <Text style={[styles.calStatVal, { color: palette.accent }]}>
          {peakDay ? `${peakDay.slice(8, 10)}/${peakDay.slice(5, 7)} · ${compactMoney(maxExpense)}` : '—'}
        </Text>
      </View>
    </View>

    <View style={styles.calWeekRow}>
      {weekDays.map(day => (
        <Text key={day} style={[styles.calWeekday, { color: palette.muted }]}>{day}</Text>
      ))}
    </View>

    <View style={styles.calGrid}>
      {weeks.map((week, wIdx) => (
        <View key={wIdx} style={styles.calWeekRow}>
          {week.map(cell => {
            if (!cell.dateStr || !cell.dayNum) {
              return <View key={cell.key} style={styles.calCellEmpty} />;
            }
            const exp = dailyExpense.get(cell.dateStr) ?? 0n;
            const inc = dailyIncome.get(cell.dateStr) ?? 0n;
            const selected = selectedDay === cell.dateStr;
            const isToday = cell.dateStr === todayStr;
            const bg = selected ? palette.accent : heatColor(exp);
            return <MotionPressable key={cell.key} accessibilityRole="button"
              accessibilityLabel={`Ngày ${shortDate(cell.dateStr)}`}
              accessibilityState={{ selected }}
              onPress={() => onSelectDay(selected ? '' : cell.dateStr!)}
              scaleTo={0.92}
              style={[
                styles.calCell,
                { backgroundColor: bg, borderColor: isToday && !selected ? palette.accent : 'transparent' },
                isToday && !selected && { borderWidth: 1.5 },
              ]}>
              <Text style={[styles.calDayNum, { color: selected ? colors.white : palette.ink }]}>{cell.dayNum}</Text>
              {exp > 0n ? (
                <Text numberOfLines={1} style={[styles.calDayAmt, { color: selected ? 'rgba(255,255,255,0.92)' : palette.deep }]}>
                  {compactMoney(exp)}
                </Text>
              ) : (
                <View style={styles.calDotHolder}>
                  {inc > 0n && <View style={[styles.calIncomeDot, { backgroundColor: selected ? colors.white : palette.income }]} />}
                </View>
              )}
              {exp > 0n && inc > 0n && (
                <View style={[styles.calCornerDot, { backgroundColor: selected ? colors.white : palette.income }]} />
              )}
            </MotionPressable>;
          })}
        </View>
      ))}
    </View>

    <View style={styles.calLegendRow}>
      <Text style={[styles.calLegendText, { color: palette.muted }]}>Ít</Text>
      {[0.14, 0.24, 0.38, 0.54].map((alpha, i) => (
        <View key={i} style={[styles.calLegendBox, { backgroundColor: `${palette.accent}${Math.round(alpha * 255).toString(16).padStart(2, '0')}` }]} />
      ))}
      <Text style={[styles.calLegendText, { color: palette.muted }]}>Nhiều</Text>
      <View style={{ flex: 1 }} />
      <View style={[styles.calIncomeDot, { backgroundColor: palette.income }]} />
      <Text style={[styles.calLegendText, { color: palette.muted }]}>Có thu nhập</Text>
    </View>
  </Card>;
}

/* ============================================================================
 * Feature 5: History Search & Smart Filter Bar
 * ========================================================================== */

export type AmountBand = 'all' | 'under100k' | '100kTo500k' | 'over500k';
export type HistoryViewMode = 'list' | 'calendar';

const amountBands: readonly { id: AmountBand; label: string }[] = [
  { id: 'all', label: 'Mọi mức' },
  { id: 'under100k', label: '< 100k' },
  { id: '100kTo500k', label: '100k–500k' },
  { id: 'over500k', label: '> 500k' },
];

export function filterTransactions(
  rows: Transaction[],
  {
    query,
    amountBand,
    selectedDay,
    accounts,
    categories,
  }: {
    query: string;
    amountBand: AmountBand;
    selectedDay: string;
    accounts: Account[];
    categories: Category[];
  },
): Transaction[] {
  const q = normalizeText(query);
  return rows.filter(row => {
    if (selectedDay && row.occurredOn !== selectedDay) return false;
    const amt = BigInt(row.amount || '0');
    if (amountBand === 'under100k' && amt >= 100_000n) return false;
    if (amountBand === '100kTo500k' && (amt < 100_000n || amt > 500_000n)) return false;
    if (amountBand === 'over500k' && amt <= 500_000n) return false;
    if (q) {
      const cat = row.categoryId ? categories.find(c => c.id === row.categoryId) : undefined;
      const acc = accounts.find(a => a.id === row.accountId);
      const target = row.targetAccountId ? accounts.find(a => a.id === row.targetAccountId) : undefined;
      const haystack = normalizeText([
        row.note,
        categoryFullName(cat, categories),
        acc?.name ?? '',
        target?.name ?? '',
        row.amount,
        shortDate(row.occurredOn),
      ].join(' '));
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function HistorySearchBar({
  query,
  onQueryChange,
  amountBand,
  onAmountBandChange,
  viewMode,
  onViewModeChange,
  selectedDay,
  onClearDay,
  matchedRows,
  totalLoaded,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  amountBand: AmountBand;
  onAmountBandChange: (band: AmountBand) => void;
  viewMode: HistoryViewMode;
  onViewModeChange: (mode: HistoryViewMode) => void;
  selectedDay: string;
  onClearDay: () => void;
  matchedRows: Transaction[];
  totalLoaded: number;
}) {
  const { palette, pillSurface } = useTheme();
  const hasFilter = Boolean(query.trim()) || amountBand !== 'all' || Boolean(selectedDay);
  const filteredExpense = matchedRows.reduce((sum, row) => row.kind === 'expense' ? sum + BigInt(row.amount || '0') : sum, 0n);

  return <View style={styles.searchWrap}>
    <View style={styles.searchTopRow}>
      <View style={[styles.searchBox, pillSurface]}>
        <Icon name="search-outline" size={18} color={palette.muted} />
        <TextInput
          value={query}
          onChangeText={onQueryChange}
          placeholder="Tìm ghi chú, danh mục, ví, số tiền…"
          placeholderTextColor={palette.muted}
          style={[styles.searchInput, { color: palette.ink }]}
          returnKeyType="search"
        />
        {Boolean(query) && (
          <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" onPress={() => onQueryChange('')}>
            <Icon name="close-circle" size={18} color={palette.muted} />
          </Pressable>
        )}
      </View>
      <View style={[styles.viewSwitch, { backgroundColor: palette.light, borderColor: palette.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem danh sách"
          onPress={() => onViewModeChange('list')}
          style={[styles.viewSwitchBtn, viewMode === 'list' && { backgroundColor: palette.accent }]}>
          <Icon name="list-outline" size={17} color={viewMode === 'list' ? colors.white : palette.muted} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem lịch chi tiêu"
          onPress={() => onViewModeChange('calendar')}
          style={[styles.viewSwitchBtn, viewMode === 'calendar' && { backgroundColor: palette.accent }]}>
          <Icon name="calendar-outline" size={17} color={viewMode === 'calendar' ? colors.white : palette.muted} />
        </Pressable>
      </View>
    </View>

    <View style={styles.bandRow}>
      {amountBands.map(band => {
        const active = amountBand === band.id;
        return <Pressable key={band.id} accessibilityRole="button" accessibilityState={{ selected: active }}
          onPress={() => onAmountBandChange(band.id)}
          style={[
            styles.bandChip,
            {
              backgroundColor: active ? palette.accent : (Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255,255,255,0.85)'),
              borderColor: active ? palette.accent : palette.border,
            },
          ]}>
          <Text style={[styles.bandChipText, { color: active ? colors.white : palette.muted }]}>{band.label}</Text>
        </Pressable>;
      })}
    </View>

    {hasFilter && (
      <View style={[styles.filterSummaryBar, { backgroundColor: palette.light, borderColor: palette.border }]}>
        <Text numberOfLines={1} style={[styles.filterSummaryText, { color: palette.ink }]}>
          {selectedDay ? `Ngày ${shortDate(selectedDay)} · ` : ''}
          {matchedRows.length}/{totalLoaded} giao dịch
          {filteredExpense > 0n ? ` · Chi ${formatMoney(filteredExpense.toString())}` : ''}
        </Text>
        <Pressable accessibilityRole="button"
          onPress={() => { onQueryChange(''); onAmountBandChange('all'); onClearDay(); }}>
          <Text style={[styles.editLinkText, { color: palette.accent }]}>Xóa lọc</Text>
        </Pressable>
      </View>
    )}
  </View>;
}

/* ============================================================================
 * Feature 8: Daily Evening Reminder & Monthly Export (CSV + Summary Share)
 * ========================================================================== */

export function DailyReminderBanner({
  recent,
  onRecord,
}: {
  recent: Transaction[];
  onRecord?: () => void;
}) {
  const { palette } = useTheme();
  const reminder = useReminder();
  const [dismissedDate, setDismissedDate] = useState('');
  const todayStr = today();

  if (!reminder.enabled || !isPastReminderTime(reminder) || dismissedDate === todayStr) return null;
  const hasTodayTx = recent.some(row => row.occurredOn === todayStr);
  if (hasTodayTx) return null;

  return <FadeSlide offset={10}>
    <Card>
      <View style={styles.reminderBannerRow}>
        <View style={[styles.iconTile, { backgroundColor: palette.blush }]}>
          <Icon name="notifications-outline" size={20} color={palette.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.budgetEmptyTitle, { color: palette.ink }]}>
            Nhắc ghi chi tiêu ({formatReminderTime(reminder.hour, reminder.minute)})
          </Text>
          <Text style={[styles.mutedSmall, { color: palette.muted }]}>
            Hôm nay bạn chưa ghi giao dịch nào. Ghi nhanh trước khi quên nhé!
          </Text>
        </View>
      </View>
      <View style={styles.reminderBannerActions}>
        {onRecord && (
          <Pressable accessibilityRole="button" onPress={onRecord}
            style={[styles.reminderPrimaryBtn, { backgroundColor: palette.accent }]}>
            <Icon name="add" size={16} color={colors.white} />
            <Text style={styles.reminderPrimaryText}>Ghi ngay</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" onPress={() => setDismissedDate(todayStr)}
          style={[styles.reminderGhostBtn, { backgroundColor: palette.light }]}>
          <Text style={[styles.reminderGhostText, { color: palette.muted }]}>Ẩn hôm nay</Text>
        </Pressable>
      </View>
    </Card>
  </FadeSlide>;
}

const reminderTimes = [
  { hour: 19, minute: 30, label: '19:30' },
  { hour: 20, minute: 0, label: '20:00' },
  { hour: 21, minute: 0, label: '21:00' },
  { hour: 21, minute: 30, label: '21:30' },
  { hour: 22, minute: 0, label: '22:00' },
];

export function ReminderSettingsCard({ notify }: { notify?: (msg: string) => void }) {
  const { palette } = useTheme();
  const reminder = useReminder();
  const [open, setOpen] = useState(false);

  async function handleSystemAlarm() {
    try {
      await openAndroidDailyAlarm(reminder.hour, reminder.minute);
    } catch {
      notify?.('Không mở được ứng dụng Đồng hồ trên máy.');
    }
  }

  return <Card>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
      onPress={() => setOpen(v => !v)}
      style={({ pressed }) => [styles.budgetEmptyRow, pressed && styles.pressed]}>
      <View style={[styles.iconTile, { backgroundColor: palette.light }]}>
        <Icon name="alarm-outline" size={19} color={palette.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.budgetEmptyTitle, { color: palette.ink }]}>Nhắc ghi chi tiêu cuối ngày</Text>
        <Text style={[styles.mutedSmall, { color: palette.muted }]}>
          {reminder.enabled ? `Đang bật · ${formatReminderTime(reminder.hour, reminder.minute)} mỗi ngày` : 'Đang tắt'}
        </Text>
      </View>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={palette.muted} />
    </Pressable>

    {open && <View style={styles.reminderBody}>
      <View style={styles.split}>
        <Text style={[styles.catInputLabel, { color: palette.ink }]}>Bật nhắc khi mở app buổi tối</Text>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: reminder.enabled }}
          onPress={() => {
            const next = !reminder.enabled;
            setReminder({ ...reminder, enabled: next });
            notify?.(next ? `Đã bật nhắc lúc ${formatReminderTime(reminder.hour, reminder.minute)}` : 'Đã tắt nhắc cuối ngày');
          }}
          style={[styles.toggleTrack, { backgroundColor: reminder.enabled ? palette.accent : palette.border }]}>
          <View style={[styles.toggleThumb, reminder.enabled && styles.toggleThumbOn]} />
        </Pressable>
      </View>

      <Text style={[styles.mutedSmall, { color: palette.muted }]}>Chọn khung giờ nhắc:</Text>
      <View style={styles.presetRow}>
        {reminderTimes.map(slot => {
          const active = reminder.hour === slot.hour && reminder.minute === slot.minute;
          return <Pressable key={slot.label} accessibilityRole="button"
            onPress={() => {
              setReminder({ enabled: true, hour: slot.hour, minute: slot.minute });
              notify?.(`Đã đặt giờ nhắc ${slot.label}`);
            }}
            style={[styles.presetChip, { borderColor: active ? palette.accent : palette.border, backgroundColor: active ? palette.blush : palette.paper }]}>
            <Text style={[styles.presetText, { color: active ? palette.accent : palette.ink }]}>{slot.label}</Text>
          </Pressable>;
        })}
      </View>

      {Platform.OS === 'android' && (
        <Action label={`Đặt báo thức ${formatReminderTime(reminder.hour, reminder.minute)} trên máy`}
          icon="notifications-outline" tone="light" onPress={() => void handleSystemAlarm()} />
      )}
    </View>}
  </Card>;
}

export function ExportReportCard({
  fundName,
  month,
  monthly,
  totalBalance,
  fetchMonthRows,
  accounts,
  categories,
  onOpenCalendar,
  notify,
}: {
  fundName: string;
  month: string;
  monthly?: Monthly;
  totalBalance?: string;
  fetchMonthRows: () => Promise<Transaction[]>;
  accounts: Account[];
  categories: Category[];
  onOpenCalendar?: () => void;
  notify: (msg: string) => void;
}) {
  const { palette } = useTheme();
  const [busy, setBusy] = useState<'share' | 'csv' | null>(null);

  async function handleShareSummary() {
    if (!monthly) return;
    setBusy('share');
    try {
      await shareMonthlySummary({ fundName, month, monthly, totalBalance });
      if (Platform.OS === 'web') notify('Đã sao chép tóm tắt tháng');
    } catch {
      notify('Không chia sẻ được tóm tắt tháng.');
    } finally {
      setBusy(null);
    }
  }

  async function handleExportCsv() {
    setBusy('csv');
    try {
      const monthRows = (await fetchMonthRows()).filter(row => row.occurredOn.startsWith(month));
      if (monthRows.length === 0) {
        notify('Tháng này chưa có giao dịch để xuất CSV.');
        return;
      }
      const result = await exportTransactionsCsv({ fundName, month, rows: monthRows, accounts, categories });
      notify(`Đã xuất ${result.count} giao dịch (${result.fileName})`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Không xuất được file CSV.');
    } finally {
      setBusy(null);
    }
  }

  return <Card>
    <View style={styles.split}>
      <SectionTitle>Chia sẻ & Xuất báo cáo</SectionTitle>
      {onOpenCalendar && (
        <Pressable accessibilityRole="button" onPress={onOpenCalendar} style={styles.editLink}>
          <Icon name="calendar-outline" size={14} color={palette.accent} />
          <Text style={[styles.editLinkText, { color: palette.accent }]}>Lịch tháng</Text>
        </Pressable>
      )}
    </View>
    <Text style={[styles.mutedSmall, { color: palette.muted }]}>
      Gửi nhanh tóm tắt {monthLabel(month)} cho gia đình hoặc xuất file CSV mở bằng Excel / Google Sheets.
    </Text>
    <View style={styles.exportBtnsRow}>
      <MotionPressable accessibilityRole="button" disabled={!monthly || busy !== null}
        onPress={() => void handleShareSummary()} scaleTo={0.96}
        style={[styles.exportBtn, { backgroundColor: palette.accent, opacity: !monthly || busy !== null ? 0.55 : 1 }]}>
        <Icon name="share-social-outline" size={18} color={colors.white} />
        <Text style={styles.exportBtnLightText}>{busy === 'share' ? 'Đang tạo…' : 'Gửi tóm tắt'}</Text>
      </MotionPressable>
      <MotionPressable accessibilityRole="button" disabled={busy !== null}
        onPress={() => void handleExportCsv()} scaleTo={0.96}
        style={[styles.exportBtn, { backgroundColor: palette.light, borderWidth: 1, borderColor: palette.border, opacity: busy !== null ? 0.55 : 1 }]}>
        <Icon name="download-outline" size={18} color={palette.accent} />
        <Text style={[styles.exportBtnDarkText, { color: palette.accent }]}>{busy === 'csv' ? 'Đang xuất…' : 'Xuất CSV'}</Text>
      </MotionPressable>
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  pressed: { opacity: 0.72 },
  iconTile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mutedSmall: { fontSize: 12, lineHeight: 17 },
  budgetEmptyRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  budgetEmptyTitle: { fontSize: 14, fontWeight: '700' },
  pillBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  pillBtnText: { fontSize: 12, fontWeight: '700' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  editLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 6 },
  editLinkText: { fontSize: 12, fontWeight: '700' },
  budgetMain: { gap: 8 },
  progressTrack: { borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  budgetSpent: { fontSize: 18, fontWeight: '700', letterSpacing: -0.4 },
  budgetOf: { fontSize: 13, fontWeight: '500' },
  dailyBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14 },
  dailyBoxText: { flex: 1, fontSize: 12, fontWeight: '600', lineHeight: 17 },
  catBudgetList: { gap: 9, paddingTop: 4 },
  catBudgetRow: { gap: 4 },
  catBudgetName: { flex: 1, fontSize: 13, fontWeight: '600' },
  catBudgetVal: { fontSize: 12, fontWeight: '600' },

  /* Budget editor */
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  presetText: { fontSize: 13, fontWeight: '700' },
  catEditorBlock: { gap: 8, paddingTop: 4 },
  subHeader: { fontSize: 12, fontWeight: '700' },
  catInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catInputLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  catInputBox: { width: 140, minHeight: 40, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 13, textAlign: 'right' },

  /* Calendar */
  calSummaryRow: { flexDirection: 'row', gap: 8 },
  calStatTile: { flex: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  calStatLabel: { fontSize: 11, fontWeight: '500' },
  calStatVal: { fontSize: 13, fontWeight: '700' },
  calWeekRow: { flexDirection: 'row', gap: 4 },
  calWeekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', paddingVertical: 4 },
  calGrid: { gap: 4 },
  calCellEmpty: { flex: 1, height: 48 },
  calCell: {
    flex: 1, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 2, position: 'relative', gap: 1,
  },
  calDayNum: { fontSize: 12, fontWeight: '700' },
  calDayAmt: { fontSize: 9, fontWeight: '700' },
  calDotHolder: { height: 11, alignItems: 'center', justifyContent: 'center' },
  calIncomeDot: { width: 5, height: 5, borderRadius: 3 },
  calCornerDot: { position: 'absolute', top: 4, right: 4, width: 4, height: 4, borderRadius: 2 },
  calLegendRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2 },
  calLegendBox: { width: 12, height: 12, borderRadius: 4 },
  calLegendText: { fontSize: 11, fontWeight: '500' },

  /* Search & Filter */
  searchWrap: { gap: 8 },
  searchTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44,
    paddingHorizontal: 13, borderRadius: 16,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  viewSwitch: { flexDirection: 'row', padding: 3, borderRadius: 14, borderWidth: 1, gap: 2 },
  viewSwitchBtn: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  bandRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  bandChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  bandChipText: { fontSize: 12, fontWeight: '600' },
  filterSummaryBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1,
  },
  filterSummaryText: { flex: 1, fontSize: 12, fontWeight: '600' },

  /* Reminder */
  reminderBannerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  reminderBannerActions: { flexDirection: 'row', gap: 8 },
  reminderPrimaryBtn: {
    flex: 1, minHeight: 40, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
  },
  reminderPrimaryText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  reminderGhostBtn: { paddingHorizontal: 14, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  reminderGhostText: { fontSize: 13, fontWeight: '600' },
  reminderBody: { gap: 10, paddingTop: 4 },
  toggleTrack: { width: 46, height: 26, borderRadius: 13, padding: 3, justifyContent: 'center' },
  toggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  toggleThumbOn: { alignSelf: 'flex-end' },

  /* Export */
  exportBtnsRow: { flexDirection: 'row', gap: 10 },
  exportBtn: {
    flex: 1, minHeight: 44, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
  },
  exportBtnLightText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  exportBtnDarkText: { fontSize: 13, fontWeight: '700' },
});
