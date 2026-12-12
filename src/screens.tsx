import { useState } from 'react';
import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from './api';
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
      await api('/auth/login', 'POST', { username, password });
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

export function Report({ monthly, summary, monthControl, recurring, reuse }: {
  monthly?: Monthly; summary?: Summary; monthControl: ReactNode; recurring: Recurring[]; reuse?: (row: Recurring) => void;
}) {
  if (!monthly) return null;
  const largest = Math.max(1, ...monthly.expenseByCategory.map(row => Number(row.amount)));
  return <>
    {summary && <View style={styles.reportHero}><Text style={styles.reportHeroLabel}>Tài chính hiện tại</Text>
      <Text selectable style={styles.reportHeroAmount}>{formatMoney(summary.totalBalance)}</Text>
      <View style={styles.reportHeroMetrics}><View style={styles.reportHeroMetric}><Text style={styles.reportHeroHint}>Tổng thu</Text><Text style={styles.reportHeroValue}>{formatMoney(summary.totalIncome)}</Text></View>
        <View style={styles.reportHeroMetric}><Text style={styles.reportHeroHint}>Tổng chi</Text><Text style={styles.reportHeroValue}>{formatMoney(summary.totalExpense)}</Text></View></View></View>}
    <Card><SectionTitle>Tình hình thu chi</SectionTitle>{monthControl}
      <View style={styles.metrics}><Metric title="Tiền thu" value={monthly.totalIncome} tone="income" />
        <Metric title="Tiền chi" value={monthly.totalExpense} tone="expense" /></View>
      <View style={styles.split}><Text style={styles.hint}>Chênh lệch</Text><Text style={styles.amount}>{formatMoney(monthly.net)}</Text></View></Card>
    <Card><SectionTitle>Cơ cấu chi tiêu</SectionTitle>
      {monthly.expenseByCategory.length ? monthly.expenseByCategory.map(row => <View key={row.categoryId ?? 'none'} style={{ gap: 6 }}>
        <View style={styles.split}><View style={styles.categoryReportName}><CategoryIcon name={row.name} size={31} />
          <Text style={styles.rowTitle}>{row.name}</Text></View><Text style={styles.amount}>{formatMoney(row.amount)}</Text></View>
        <View style={styles.track}><View style={[styles.bar, { width: `${Number(row.amount) / largest * 100}%` }]} /></View>
      </View>) : <Empty title="Chưa có khoản chi trong tháng" icon="bar-chart-outline" />}
    </Card>
    <Card><SectionTitle>So với tháng trước</SectionTitle>
      <View style={styles.split}><Text style={styles.hint}>{monthLabel(monthly.comparison.previousMonth)}{monthly.comparison.partialMonth ? ' · cùng kỳ' : ''}</Text>
        <Text style={styles.amount}>{formatMoney(monthly.comparison.difference)}</Text></View>
      {monthly.comparison.changes.map(row => <View key={row.categoryId ?? 'none'} style={styles.split}>
        <Text style={styles.rowTitle}>{row.name}</Text><Text style={styles.amount}>{formatMoney(row.difference)}</Text>
      </View>)}
    </Card>
    <Card><SectionTitle>Khoản chi lặp lại</SectionTitle>
      {recurring.length === 0 ? <Empty title="Chưa có khoản chi lặp lại" icon="repeat-outline" /> :
        recurring.map(row => <View key={`${row.categoryId}-${row.note}`} style={styles.split}>
          <View style={styles.rowBody}><Text style={styles.rowTitle}>{row.note}</Text>
            <Text style={styles.hint}>{row.months} tháng · {formatMoney(row.lastAmount)} lần gần nhất</Text></View>
          {reuse && <Action label="Ghi lại" tone="light" onPress={() => reuse(row)} />}
        </View>)}
    </Card>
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
