import { useState } from 'react';
import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, login } from './api';
import { CategoryIcon } from './category-icons';
import { accountLabel, formatMoney, kindLabel, message, monthLabel, roleLabel, shortDate, shiftMonth, today } from './domain';
import type { Account, Category, Fund, Invitation, Member, Monthly, Profile, Recurring, Summary, Transaction } from './domain';
import { Action, Card, colors, Empty, ErrorNote, Field, Icon, IconButton, SectionTitle } from './ui';

export function SessionScreen({ onLogin }: { onLogin: (profile: Profile) => void }) {
  const [register, setRegister] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (register) {
        await api('/auth/register', 'POST', { username, displayName, password });
        setRegister(false);
      }
      await login(username, password);
      onLogin(await api<Profile>('/auth/me'));
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.session}>
      <View style={styles.masthead}>
        <Image source={require('../assets/icon.png')} style={styles.logo} accessibilityLabel="Biểu tượng Chi tiêu gia đình" />
        <Text style={styles.brandTitle} accessibilityRole="header">Chi tiêu gia đình</Text>
        <Text style={styles.brandSub}>Ghi thu chi và theo dõi quỹ chung.</Text>
      </View>
      <Card>
        <SectionTitle>{register ? 'Tạo tài khoản' : 'Đăng nhập'}</SectionTitle>
        {register && <Field label="Tên hiển thị" value={displayName} onChangeText={setDisplayName} maxLength={100} />}
        <Field label="Tên đăng nhập" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
          autoComplete="username" maxLength={50} />
        <Field label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry maxLength={128}
          autoComplete={register ? 'new-password' : 'current-password'} onSubmitEditing={() => { if (!busy && username && password) void submit(); }} />
        <ErrorNote error={error} />
        <Action label={register ? 'Tạo tài khoản' : 'Đăng nhập'} loading={busy} icon="arrow-forward"
          disabled={!username || !password || (register && !displayName.trim())} onPress={() => void submit()} />
        <Action label={register ? 'Quay lại đăng nhập' : 'Tạo tài khoản mới'} tone="light"
          disabled={busy} onPress={() => { setRegister(!register); setError(''); }} />
      </Card>
    </ScrollView>
  </KeyboardAvoidingView>;
}

export function MonthControl({ month, change }: { month: string; change: (month: string) => void }) {
  return <View style={styles.month}>
    <IconButton name="chevron-back" label="Tháng trước" onPress={() => change(shiftMonth(month, -1))} disabled={month <= '1900-01'} />
    <Text style={styles.monthLabel}>{monthLabel(month)}</Text>
    <IconButton name="chevron-forward" label="Tháng sau" onPress={() => change(shiftMonth(month, 1))} disabled={month >= today().slice(0, 7)} />
  </View>;
}

export function Overview({ summary, monthly, recent, accounts, categories, goHistory, goAccounts, addAccount }: {
  summary?: Summary; monthly?: Monthly; recent: Transaction[]; accounts: Account[]; categories: Category[];
  goHistory: () => void; goAccounts: () => void; addAccount?: () => void;
}) {
  return <>
    {summary && <Pressable accessibilityRole="button" accessibilityLabel="Xem tài khoản" onPress={goAccounts} style={styles.homeBalance}>
      <View style={styles.split}><Text style={styles.homeBalanceLabel}>Số dư khả dụng</Text><Icon name="chevron-forward" color={colors.muted} /></View>
      <Text selectable style={styles.homeBalanceAmount}>{formatMoney(summary.totalBalance)}</Text>
      <View style={styles.homeDivider} />
      <View style={styles.split}><Text style={styles.hint}>{summary.accounts.length} nguồn tiền</Text><Text style={styles.hint}>Cập nhật {shortDate(summary.asOf)}</Text></View>
    </Pressable>}
    {monthly && <Card><View style={styles.split}><SectionTitle>Thu chi tháng này</SectionTitle>
      <Icon name="stats-chart-outline" color={colors.green} /></View>
      <View style={styles.metrics}>
        <Metric title="Tiền thu" value={monthly.totalIncome} tone="income" />
        <Metric title="Tiền chi" value={monthly.totalExpense} tone="expense" />
      </View></Card>}
    <Card><View style={styles.split}><SectionTitle>Tính năng thường dùng</SectionTitle>
      <Icon name="flash-outline" color={colors.green} /></View>
      <View style={styles.quickLinks}>
        <Pressable accessibilityRole="button" onPress={goHistory} style={styles.quickLink}><Icon name="time-outline" size={26} /><Text style={styles.quickLabel}>Lịch sử</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={goAccounts} style={styles.quickLink}><Icon name="wallet-outline" size={26} /><Text style={styles.quickLabel}>Tài khoản</Text></Pressable>
        {addAccount && <Pressable accessibilityRole="button" onPress={addAccount} style={styles.quickLink}><Icon name="add-circle-outline" size={26} /><Text style={styles.quickLabel}>Thêm nguồn</Text></Pressable>}
      </View></Card>
    <HistoryCard title="Giao dịch gần đây" rows={recent} accounts={accounts} categories={categories}
      end={<Action label="Xem lịch sử" tone="light" icon="arrow-forward" onPress={goHistory} />} />
  </>;
}

export function AccountsView({ summary, fund, accounts, addAccount, editAccount }: {
  summary?: Summary; fund: Fund; accounts: Account[]; addAccount?: () => void; editAccount?: (row: Account) => void;
}) {
  const active = summary?.accounts.filter(row => !row.archivedAt) ?? [];
  const archived = summary?.accounts.filter(row => row.archivedAt) ?? [];
  const accountRow = (row: Summary['accounts'][number]) => {
    const item = accounts.find(account => account.id === row.id);
    const body = <><View style={styles.accountSymbol}><Icon name={row.kind === 'cash' ? 'cash-outline' : 'card-outline'} size={23} /></View>
      <View style={styles.rowBody}><Text style={styles.accountName}>{row.name}</Text>
        <Text style={styles.hint}>{accountLabel[row.kind]} · {row.archivedAt ? 'Ngừng dùng' : 'Đang dùng'}</Text></View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}><Text style={styles.amount}>{formatMoney(row.balance)}</Text>
        {item && editAccount && <Text style={styles.linkText}>Chi tiết</Text>}</View></>;
    return item && editAccount ? <Pressable key={row.id} accessibilityRole="button" onPress={() => editAccount(item)} style={styles.accountRow}>{body}</Pressable>
      : <View key={row.id} style={styles.accountRow}>{body}</View>;
  };
  return <>
    {summary && <View style={styles.accountHero}><Text style={styles.accountHeroLabel}>Tổng tài sản trong quỹ</Text>
      <Text selectable style={styles.accountHeroAmount}>{formatMoney(summary.totalBalance)}</Text>
      <Text style={styles.accountHeroHint}>{fund.name} · {summary.accounts.length} nguồn tiền</Text></View>}
    <Card><View style={styles.split}><SectionTitle>Tài khoản đang dùng</SectionTitle>
      {addAccount && <Pressable accessibilityRole="button" onPress={addAccount} style={styles.smallAdd}><Icon name="add" size={20} color={colors.white} /></Pressable>}</View>
      {active.length ? active.map(accountRow) : <Empty title="Chưa có nguồn tiền" detail="Thêm ví tiền mặt hoặc tài khoản ngân hàng." />}</Card>
    {archived.length > 0 && <Card><SectionTitle>Đã ngừng dùng</SectionTitle>{archived.map(accountRow)}</Card>}
  </>;
}

export function HistoryCard({ title, rows, accounts, categories, select, end }: {
  title: string; rows: Transaction[]; accounts: Account[]; categories: Category[];
  select?: (transaction: Transaction) => void; end?: ReactNode;
}) {
  const accountName = (id: string | null) => accounts.find(row => row.id === id)?.name ?? 'Nguồn tiền';
  return <Card><SectionTitle>{title}</SectionTitle>
    {rows.length === 0 ? <Empty title="Chưa có giao dịch" icon="receipt-outline" /> : rows.map(row => {
      const direction = row.kind === 'income' ? '+' : row.kind === 'expense' ? '−' : '';
      const category = categories.find(item => item.id === row.categoryId);
      const content = <>
        {category && row.kind !== 'transfer' ? <CategoryIcon name={category.name} kind={category.kind} size={39} />
          : <View style={styles.symbol}><Icon name={row.kind === 'transfer' ? 'swap-horizontal-outline' : row.kind === 'income' ? 'arrow-down-outline' : 'arrow-up-outline'} size={18} /></View>}
        <View style={styles.rowBody}><Text style={styles.rowTitle}>{row.note || kindLabel[row.kind]}</Text>
          <Text style={styles.hint}>{row.kind === 'transfer'
            ? `${accountName(row.accountId)} → ${accountName(row.targetAccountId)}`
            : `${category?.name ?? 'Không phân loại'} · ${accountName(row.accountId)}`}</Text>
          <Text style={styles.hint}>{shortDate(row.occurredOn)}</Text>
        </View>
        <Text style={styles.amount}>{direction}{formatMoney(row.amount)}</Text>
        {select && <Icon name="chevron-forward" size={14} />}
      </>;
      return select ? <Pressable key={row.id} accessibilityRole="button" onPress={() => select(row)} style={styles.dataRow}>{content}</Pressable>
        : <View key={row.id} style={styles.dataRow}>{content}</View>;
    })}
    {end}
  </Card>;
}

function Metric({ title, value, detail, tone }: { title: string; value: string; detail?: string; tone?: 'income' | 'expense' }) {
  return <View style={[styles.metric, tone === 'income' && styles.metricIncome, tone === 'expense' && styles.metricExpense]}>
    <Text style={styles.hint}>{title}</Text><Text style={styles.metricValue}>{formatMoney(value)}</Text>
    {detail && <Text style={styles.hint}>{detail}</Text>}
  </View>;
}

type TrendMonth = { month: string; data?: Monthly };

function shortMoney(amount: string) {
  const value = Number(amount);
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',')}tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function Report({ monthly, summary, monthControl, trend, recurring, goAccounts, reuse }: {
  monthly?: Monthly; summary?: Summary; monthControl: ReactNode; trend: TrendMonth[];
  recurring: Recurring[]; goAccounts: () => void; reuse?: (row: Recurring) => void;
}) {
  if (!monthly) return null;
  const expense = Number(monthly.totalExpense);
  const previous = Number(monthly.comparison.previousExpense);
  const percentChange = previous > 0 ? Math.round((expense - previous) / previous * 100) : null;
  const comparison = previous === 0
    ? 'Tháng trước chưa có chi tiêu'
    : `${percentChange! > 0 ? '↑' : percentChange! < 0 ? '↓' : '='} ${Math.abs(percentChange!)}% so với ${monthly.comparison.partialMonth ? 'cùng kỳ tháng trước' : 'tháng trước'}`;
  const comparisonColor = percentChange === null || percentChange === 0 ? colors.muted
    : percentChange > 0 ? colors.danger : '#16855a';
  const sorted = [...monthly.expenseByCategory].sort((a, b) => Number(b.amount) - Number(a.amount));
  const categories = sorted.length > 4
    ? [...sorted.slice(0, 4), { categoryId: 'other', name: 'Danh mục khác', amount: String(sorted.slice(4).reduce((sum, row) => sum + Number(row.amount), 0)) }]
    : sorted;
  const maxTrend = Math.max(1, ...trend.flatMap(row => row.data
    ? [Number(row.data.totalIncome), Number(row.data.totalExpense)] : []));
  return <>
    <View style={styles.reportMonth}>{monthControl}</View>
    <View style={styles.reportMainCard}>
      <Text style={styles.reportEyebrow}>ĐÃ CHI THÁNG NÀY</Text>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={styles.reportExpense}>{formatMoney(monthly.totalExpense)}</Text>
      <View style={[styles.reportCompare, { backgroundColor: percentChange !== null && percentChange > 0 ? '#fff0f0' : '#e8f8f0' }]}>
        <Text style={[styles.reportCompareText, { color: comparisonColor }]}>{comparison}</Text>
      </View>
      <View style={styles.reportDivider} />
      <View style={styles.reportMetrics}>
        <View style={styles.reportMetric}><Icon name="arrow-down-circle-outline" size={22} color="#16855a" />
          <View style={styles.reportMetricBody}><Text style={styles.reportMetricLabel}>Thu</Text>
            <Text style={[styles.reportMetricValue, { color: '#16855a' }]} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(monthly.totalIncome)}</Text></View></View>
        <View style={styles.reportMetric}><Icon name="stats-chart-outline" size={22} color={colors.green} />
          <View style={styles.reportMetricBody}><Text style={styles.reportMetricLabel}>Chênh lệch</Text>
            <Text style={[styles.reportMetricValue, { color: Number(monthly.net) < 0 ? colors.danger : '#16855a' }]} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(monthly.net)}</Text></View></View>
      </View>
    </View>
    <Card><SectionTitle>Chi theo danh mục</SectionTitle>
      {categories.length ? categories.map(row => {
        const percentage = expense > 0 ? Math.round(Number(row.amount) / expense * 100) : 0;
        return <View key={row.categoryId ?? 'none'} style={styles.reportCategory}>
          <View style={styles.reportCategoryHeader}>
            {row.categoryId === 'other' ? <View style={styles.reportOtherIcon}><Icon name="ellipsis-horizontal" size={18} color={colors.amber} /></View>
              : <CategoryIcon name={row.name} size={34} />}
            <Text style={styles.reportCategoryName} numberOfLines={1}>{row.name}</Text>
            <Text style={styles.reportCategoryAmount}>{formatMoney(row.amount)}</Text>
            <Text style={styles.reportCategoryPercent}>{percentage}%</Text>
          </View>
          <View style={styles.reportCategoryTrack}><View style={[styles.reportCategoryFill, { width: `${percentage}%` }]} /></View>
        </View>;
      }) : <Empty title="Chưa có khoản chi trong tháng" detail="Ghi khoản chi đầu tiên để xem danh mục sử dụng tiền." icon="bar-chart-outline" />}
    </Card>
    <Card><View style={styles.split}><SectionTitle>Xu hướng thu chi</SectionTitle>
      <View style={styles.reportLegend}><View style={[styles.reportLegendDot, { backgroundColor: colors.green }]} /><Text style={styles.reportLegendText}>Thu</Text>
        <View style={[styles.reportLegendDot, { backgroundColor: '#f46b75' }]} /><Text style={styles.reportLegendText}>Chi</Text></View></View>
      {trend.some(row => row.data) ? <View style={styles.reportChart}>
        {trend.map(row => {
          const income = Number(row.data?.totalIncome ?? 0);
          const outgo = Number(row.data?.totalExpense ?? 0);
          return <View key={row.month} style={styles.reportChartGroup} accessibilityLabel={row.data
            ? `${monthLabel(row.month)}: thu ${formatMoney(String(income))}, chi ${formatMoney(String(outgo))}`
            : `${monthLabel(row.month)}: chưa tải dữ liệu`}>
            <View style={styles.reportChartBars}>
              <View style={styles.reportChartColumn}><Text style={styles.reportChartValue}>{income > 0 ? shortMoney(String(income)) : ''}</Text>
                <View style={[styles.reportChartBar, { height: income > 0 ? Math.max(4, income / maxTrend * 83) : row.data ? 0 : 3,
                  backgroundColor: row.data ? colors.green : colors.border }]} /></View>
              <View style={styles.reportChartColumn}><Text style={styles.reportChartValue}>{outgo > 0 ? shortMoney(String(outgo)) : ''}</Text>
                <View style={[styles.reportChartBar, { height: outgo > 0 ? Math.max(4, outgo / maxTrend * 83) : row.data ? 0 : 3,
                  backgroundColor: row.data ? '#f46b75' : colors.border }]} /></View>
            </View>
            <Text style={styles.reportChartMonth}>T{Number(row.month.slice(5))}</Text>
          </View>;
        })}
      </View> : <Text style={styles.hint}>Chưa có dữ liệu xu hướng.</Text>}
      <Text style={styles.reportChartCaption}>{trend.some(row => !row.data) ? 'Một số tháng chưa tải được' :
        `${monthLabel(monthly.month)} · Thu ${shortMoney(monthly.totalIncome)} · Chi ${shortMoney(monthly.totalExpense)}`}</Text>
    </Card>
    {summary && <Pressable accessibilityRole="button" accessibilityLabel="Xem tài sản hiện có" onPress={goAccounts} style={styles.reportAsset}>
      <View style={styles.reportAssetIcon}><Icon name="wallet-outline" size={25} /></View>
      <View style={styles.reportAssetBody}><Text style={styles.reportAssetLabel}>Tài sản hiện có</Text>
        <Text selectable style={styles.reportAssetAmount} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(summary.totalBalance)}</Text></View>
      <Icon name="chevron-forward" color={colors.muted} />
    </Pressable>}
    {recurring.length > 0 && <Card><SectionTitle>Khoản chi lặp lại</SectionTitle>
      {recurring.map(row => <View key={`${row.categoryId}-${row.note}`} style={styles.split}>
        <View style={styles.rowBody}><Text style={styles.rowTitle}>{row.note}</Text>
          <Text style={styles.hint}>{row.months} tháng · {formatMoney(row.lastAmount)} lần gần nhất</Text></View>
        {reuse && <Action label="Ghi lại" tone="light" onPress={() => reuse(row)} />}
      </View>)}
    </Card>}
  </>;
}

export function FundSettings({ fund, accounts, categories, members, invitations, editAccount, editCategory, invite, manageMember, revokeInvitation }: {
  fund: Fund; accounts: Account[]; categories: Category[]; members: Member[]; invitations: Invitation[];
  editAccount: (row?: Account) => void; editCategory: (row?: Category) => void; invite: () => void;
  manageMember: (row: Member) => void; revokeInvitation: (row: Invitation) => void;
}) {
  if (fund.role !== 'owner') return <Card><SectionTitle>Quỹ đang sử dụng</SectionTitle>
    <Text style={styles.hint}>{fund.name} · {roleLabel[fund.role]}</Text>
  </Card>;
  return <>
    <Card><View style={styles.split}><SectionTitle>Nguồn tiền</SectionTitle>
      <Action label="Thêm nguồn" icon="add" tone="light" onPress={() => editAccount()} /></View>
      {accounts.map(row => <SettingRow key={row.id} title={row.name} onPress={() => editAccount(row)}
        detail={`${row.archivedAt ? 'Ngừng dùng' : accountLabel[row.kind]} · Đầu kỳ ${formatMoney(row.openingBalance)}`} />)}
    </Card>
    <Card><View style={styles.split}><SectionTitle>Danh mục</SectionTitle>
      <Action label="Thêm danh mục" icon="add" tone="light" onPress={() => editCategory()} /></View>
      {categories.map(row => <SettingRow key={row.id} title={row.name} leading={<CategoryIcon name={row.name} kind={row.kind} size={35} />}
        onPress={() => editCategory(row)}
        detail={row.archivedAt ? 'Ngừng dùng' : kindLabel[row.kind]} />)}
    </Card>
    <Card><View style={styles.split}><SectionTitle>Chia sẻ quỹ</SectionTitle>
      <Action label="Mời thành viên" icon="person-add-outline" tone="light" onPress={invite} /></View>
      {members.map(row => <SettingRow key={row.userId} title={row.displayName} detail={`@${row.username} · ${roleLabel[row.role]}`} onPress={() => manageMember(row)} />)}
      {invitations.map(row => <SettingRow key={row.id} title={`@${row.username}`}
        detail={`Đang chờ · ${roleLabel[row.role]}`} onPress={() => revokeInvitation(row)} />)}
      {!members.length && !invitations.length && <Text style={styles.hint}>Quỹ chưa chia sẻ.</Text>}
    </Card>
  </>;
}

function SettingRow({ title, detail, leading, onPress }: { title: string; detail: string; leading?: ReactNode; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.dataRow}>
    {leading}
    <View style={styles.rowBody}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.hint}>{detail}</Text></View>
    <Icon name="chevron-forward" size={16} />
  </Pressable>;
}

export const styles = StyleSheet.create({
  session: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 18, paddingTop: 36, gap: 18 },
  masthead: { backgroundColor: colors.deep, borderRadius: 25, padding: 25, gap: 12, alignItems: 'flex-start' },
  logo: { width: 56, height: 56, borderRadius: 16 },
  brandTitle: { fontSize: 36, lineHeight: 42, fontWeight: '900', color: colors.white, letterSpacing: -1.5 },
  brandSub: { fontSize: 14, color: '#dce8ff' },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  monthLabel: { fontSize: 15, fontWeight: '800', color: colors.ink },
  homeBalance: { padding: 21, borderRadius: 23, backgroundColor: colors.white, gap: 13 },
  homeBalanceLabel: { color: colors.green, fontSize: 15, fontWeight: '700' },
  homeBalanceAmount: { fontSize: 34, color: colors.ink, fontWeight: '900', letterSpacing: -1.4 },
  homeDivider: { height: 1, backgroundColor: colors.border },
  accountHero: { padding: 21, borderRadius: 22, backgroundColor: colors.white, gap: 9 },
  accountHeroLabel: { color: colors.muted, fontSize: 15 },
  accountHeroAmount: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  accountHeroHint: { color: colors.muted, fontSize: 13 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  accountSymbol: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  accountName: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  linkText: { color: colors.green, fontSize: 11, fontWeight: '700' },
  smallAdd: { backgroundColor: colors.green, width: 33, height: 33, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  reportHero: { backgroundColor: colors.deep, padding: 22, borderRadius: 23, gap: 11 },
  reportHeroLabel: { color: '#dce8ff', textAlign: 'center', fontSize: 16 },
  reportHeroAmount: { color: colors.white, textAlign: 'center', fontSize: 31, fontWeight: '900' },
  reportHeroMetrics: { flexDirection: 'row', gap: 10, marginTop: 4 },
  reportHeroMetric: { flex: 1, borderRadius: 16, backgroundColor: '#ffffff20', padding: 12, gap: 5 },
  reportHeroHint: { color: '#dce8ff', fontSize: 12 },
  reportHeroValue: { color: colors.white, fontSize: 15, fontWeight: '800' },
  reportMonth: { alignSelf: 'center', width: '100%', maxWidth: 280, backgroundColor: colors.white,
    borderRadius: 25, paddingHorizontal: 6, paddingVertical: 3 },
  reportMainCard: { backgroundColor: colors.white, borderRadius: 23, padding: 20, gap: 10 },
  reportEyebrow: { color: colors.muted, fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },
  reportExpense: { color: '#ed4d5b', fontSize: 34, fontWeight: '900', letterSpacing: -1.2 },
  reportCompare: { alignSelf: 'flex-start', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 7 },
  reportCompareText: { fontSize: 12, fontWeight: '800' },
  reportDivider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  reportMetrics: { flexDirection: 'row', gap: 10 },
  reportMetric: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  reportMetricBody: { flex: 1, gap: 3 },
  reportMetricLabel: { color: colors.muted, fontSize: 12 },
  reportMetricValue: { fontSize: 15, fontWeight: '800' },
  reportCategory: { gap: 6, marginTop: 13 },
  reportCategoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportOtherIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#fff0c9', alignItems: 'center', justifyContent: 'center' },
  reportCategoryName: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '700' },
  reportCategoryAmount: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  reportCategoryPercent: { color: colors.muted, fontSize: 12, minWidth: 32, textAlign: 'right' },
  reportCategoryTrack: { height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: '#e4e9f2', marginLeft: 41 },
  reportCategoryFill: { height: 7, borderRadius: 4, backgroundColor: '#f46b75' },
  reportLegend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reportLegendDot: { width: 8, height: 8, borderRadius: 3, marginLeft: 5 },
  reportLegendText: { color: colors.muted, fontSize: 11 },
  reportChart: { height: 141, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderColor: colors.border,
    paddingTop: 12 },
  reportChartGroup: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minWidth: 0 },
  reportChartBars: { height: 109, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  reportChartColumn: { height: 109, alignItems: 'center', justifyContent: 'flex-end' },
  reportChartValue: { fontSize: 9, fontWeight: '700', color: colors.ink, height: 18 },
  reportChartBar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  reportChartMonth: { height: 20, marginTop: 4, color: colors.muted, fontSize: 11, fontWeight: '700' },
  reportChartCaption: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  reportAsset: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white,
    borderRadius: 20, padding: 18 },
  reportAssetIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.light,
    alignItems: 'center', justifyContent: 'center' },
  reportAssetBody: { flex: 1, gap: 3 },
  reportAssetLabel: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  reportAssetAmount: { color: colors.green, fontSize: 22, fontWeight: '900' },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  categoryReportName: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  metrics: { flexDirection: 'row', gap: 9 },
  metric: { flex: 1, gap: 5, padding: 13, borderRadius: 16, backgroundColor: colors.light },
  metricIncome: { backgroundColor: '#e7f8f0' },
  metricExpense: { backgroundColor: '#fff0ee' },
  metricValue: { fontSize: 18, color: colors.ink, fontWeight: '800' },
  quickLinks: { flexDirection: 'row', gap: 8 },
  quickLink: { flex: 1, minHeight: 83, borderRadius: 16, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center', gap: 7 },
  quickLabel: { fontSize: 12, fontWeight: '700', color: colors.ink },
  dataRow: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 10, paddingBottom: 4 },
  symbol: { width: 35, height: 35, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.light },
  rowBody: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  hint: { fontSize: 12, lineHeight: 17, color: colors.muted },
  amount: { fontSize: 14, fontWeight: '800', color: colors.ink, textAlign: 'right', flexShrink: 1 },
  track: { height: 7, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.light },
  bar: { height: '100%', borderRadius: 10, backgroundColor: '#4d8a68' },
});
