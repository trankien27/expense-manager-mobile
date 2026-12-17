import { useState } from 'react';
import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, login } from './api';
import { CategoryIcon } from './category-icons';
import { accountLabel, dayHeading, formatMoney, kindLabel, message, monthLabel, roleLabel, shortDate, shiftMonth, today } from './domain';
import type { Account, Category, Fund, Invitation, Member, Monthly, Profile, Recurring, Summary, Transaction } from './domain';
import { radius, space } from './design';
import { AnimatedBar, AnimatedProgress, FadeSlide, MotionPressable } from './motion';
import { Action, Card, colors, Empty, ErrorNote, Field, glassDarkSurface, glassPillSurface, glassSurface, Icon, IconButton, SectionTitle } from './ui';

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
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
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

export function Overview({ summary, monthly, recent, accounts, categories, goHistory, goAccounts, addAccount, selectTransaction }: {
  summary?: Summary; monthly?: Monthly; recent: Transaction[]; accounts: Account[]; categories: Category[];
  goHistory: () => void; goAccounts: () => void; addAccount?: () => void; selectTransaction?: (row: Transaction) => void;
}) {
  const [hideBalance, setHideBalance] = useState(false);
  const activeWallets = summary?.accounts.filter(row => !row.archivedAt).slice(0, 2) ?? [];
  return <>
    {summary && <FadeSlide offset={10}><View style={styles.heroDark}>
      <View style={styles.split}>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem tài khoản" onPress={goAccounts}
          style={({ pressed }) => [styles.balanceTitleBtn, pressed && styles.pressed]}>
          <Text style={styles.heroLabel}>Số dư khả dụng</Text>
          <Icon name="chevron-forward" size={16} color="rgba(255,255,255,0.65)" />
        </Pressable>
        <MotionPressable accessibilityRole="button" accessibilityLabel={hideBalance ? 'Hiện số dư' : 'Ẩn số dư'}
          onPress={() => setHideBalance(value => !value)} scaleTo={0.92} style={styles.eyeButtonDark}>
          <Icon name={hideBalance ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.white} />
        </MotionPressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Xem chi tiết tài khoản" onPress={goAccounts}
        style={({ pressed }) => [pressed && styles.pressed]}>
        <Text selectable={!hideBalance} style={styles.heroAmount}>
          {hideBalance ? '•••••••• ₫' : formatMoney(summary.totalBalance)}
        </Text>
      </Pressable>
      {monthly && <View style={styles.heroMetrics}>
        <View style={styles.heroMetricBox}>
          <View style={styles.heroMetricHead}>
            <Icon name="arrow-down-outline" size={14} color="rgba(255,255,255,0.75)" />
            <Text style={styles.heroMetricLabel}>Thu tháng</Text>
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.heroMetricValue}>+{formatMoney(monthly.totalIncome)}</Text>
        </View>
        <View style={styles.heroMetricBox}>
          <View style={styles.heroMetricHead}>
            <Icon name="arrow-up-outline" size={14} color="rgba(255,255,255,0.75)" />
            <Text style={styles.heroMetricLabel}>Chi tháng</Text>
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.heroMetricValue}>−{formatMoney(monthly.totalExpense)}</Text>
        </View>
      </View>}
      <View style={styles.heroFooter}>
        <Text style={styles.heroFootText}>{summary.accounts.length} nguồn tiền</Text>
        <Text style={styles.heroFootText}>Cập nhật {shortDate(summary.asOf)}</Text>
      </View>
    </View></FadeSlide>}
    {activeWallets.length > 0 && <FadeSlide delay={55} offset={12}>
      <View style={styles.walletStrip}>
        {activeWallets.map(row => (
          <MotionPressable key={row.id} accessibilityRole="button" accessibilityLabel={row.name}
            onPress={goAccounts} scaleTo={0.97} style={styles.walletTile}>
            <View style={styles.split}>
              <View style={styles.walletTileIcon}>
                <Icon name={row.kind === 'cash' ? 'cash-outline' : 'card-outline'} size={18} color={colors.ink} />
              </View>
              <Text style={styles.walletKind}>{accountLabel[row.kind]}</Text>
            </View>
            <View style={{ gap: 2 }}>
              <Text numberOfLines={1} style={styles.walletTileName}>{row.name}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.walletTileAmount}>
                {hideBalance ? '•••••• ₫' : formatMoney(row.balance)}
              </Text>
            </View>
          </MotionPressable>
        ))}
        {activeWallets.length === 1 && addAccount && (
          <MotionPressable accessibilityRole="button" accessibilityLabel="Thêm nguồn tiền"
            onPress={addAccount} scaleTo={0.97} style={[styles.walletTile, styles.walletTileAdd]}>
            <Icon name="add-circle-outline" size={24} color={colors.ink} />
            <Text style={styles.walletTileName}>Thêm nguồn tiền</Text>
          </MotionPressable>
        )}
      </View>
    </FadeSlide>}
    <FadeSlide delay={110} offset={12}>
      <HistoryCard title="Giao dịch gần đây" rows={recent} accounts={accounts} categories={categories}
        select={selectTransaction}
        end={<Action label="Xem lịch sử" tone="light" icon="arrow-forward" onPress={goHistory} />} />
    </FadeSlide>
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
    return item && editAccount ? <MotionPressable key={row.id} accessibilityRole="button" onPress={() => editAccount(item)}
      scaleTo={0.985} style={styles.accountRow}>{body}</MotionPressable>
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

export function HistoryCard({ title, rows, accounts, categories, select, grouped = false, end }: {
  title: string; rows: Transaction[]; accounts: Account[]; categories: Category[];
  select?: (transaction: Transaction) => void; grouped?: boolean; end?: ReactNode;
}) {
  const accountName = (id: string | null) => accounts.find(row => row.id === id)?.name ?? 'Nguồn tiền';
  const renderRow = (row: Transaction) => {
    const direction = row.kind === 'income' ? '+' : row.kind === 'expense' ? '−' : '';
    const category = categories.find(item => item.id === row.categoryId);
    const content = <>
      {category && row.kind !== 'transfer' ? <CategoryIcon name={category.name} kind={category.kind} size={39} />
        : <View style={styles.symbol}><Icon name={row.kind === 'transfer' ? 'swap-horizontal-outline' : row.kind === 'income' ? 'arrow-down-outline' : 'arrow-up-outline'} size={18} color={colors.ink} /></View>}
      <View style={styles.rowBody}><Text style={styles.rowTitle}>{row.note || category?.name || kindLabel[row.kind]}</Text>
        <Text style={styles.hint}>{row.kind === 'transfer'
          ? `${accountName(row.accountId)} → ${accountName(row.targetAccountId)}`
          : `${category?.name ?? 'Không phân loại'} · ${accountName(row.accountId)}`}</Text>
        {!grouped && <Text style={styles.hint}>{shortDate(row.occurredOn)}</Text>}
        {row.syncStatus && <View style={styles.syncTag}>
          <Icon name={row.syncStatus === 'failed' ? 'alert-circle-outline' : 'cloud-upload-outline'} size={12}
            color={colors.ink} />
          <Text style={styles.syncTagText}>
            {row.syncStatus === 'failed' ? 'Đồng bộ lỗi' : 'Chờ đồng bộ'}
          </Text>
        </View>}
      </View>
      <View style={row.kind === 'income' ? styles.incomeAmountPill : undefined}>
        <Text style={[styles.amount, row.kind === 'transfer' && { color: colors.muted }]}>{direction}{formatMoney(row.amount)}</Text>
      </View>
      {select && <Icon name="chevron-forward" size={14} color={colors.muted} />}
    </>;
    return select ? <MotionPressable key={row.id} accessibilityRole="button" onPress={() => select(row)}
      scaleTo={0.985} style={styles.dataRow}>{content}</MotionPressable>
      : <View key={row.id} style={styles.dataRow}>{content}</View>;
  };

  const groups: { day: string; items: Transaction[]; expense: bigint; income: bigint }[] = [];
  if (grouped) {
    for (const row of rows) {
      let group = groups.at(-1);
      if (!group || group.day !== row.occurredOn) {
        group = { day: row.occurredOn, items: [], expense: 0n, income: 0n };
        groups.push(group);
      }
      group.items.push(row);
      if (row.kind === 'expense') group.expense += BigInt(row.amount);
      else if (row.kind === 'income') group.income += BigInt(row.amount);
    }
  }

  return <Card><SectionTitle>{title}</SectionTitle>
    {rows.length === 0 ? <Empty title="Chưa có giao dịch" icon="receipt-outline" />
      : grouped ? groups.map(group => <View key={group.day} style={styles.dayGroup}>
        <View style={styles.dayHeader}>
          <Text style={styles.dayTitle}>{dayHeading(group.day)}</Text>
          <View style={styles.dayTotals}>
            {group.income > 0n && <Text style={[styles.dayTotal, { color: colors.income }]}>+{formatMoney(group.income.toString())}</Text>}
            {group.expense > 0n && <Text style={[styles.dayTotal, { color: colors.danger }]}>−{formatMoney(group.expense.toString())}</Text>}
          </View>
        </View>
        {group.items.map(renderRow)}
      </View>) : rows.map(renderRow)}
    {end}
  </Card>;
}

type TrendMonth = { month: string; data?: Monthly };

function shortMoney(amount: string) {
  const value = Number(amount);
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',')}tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function Report({ monthly, summary, monthControl, trend, recurring, goAccounts, reuse, selectCategory, selectMonth }: {
  monthly?: Monthly; summary?: Summary; monthControl: ReactNode; trend: TrendMonth[];
  recurring: Recurring[]; goAccounts: () => void; reuse?: (row: Recurring) => void;
  selectCategory?: (categoryId: string | null) => void; selectMonth?: (month: string) => void;
}) {
  if (!monthly) return null;
  const expense = Number(monthly.totalExpense);
  const previous = Number(monthly.comparison.previousExpense);
  const percentChange = previous > 0 ? Math.round((expense - previous) / previous * 100) : null;
  const comparison = previous === 0
    ? 'Tháng trước chưa có chi tiêu'
    : `${percentChange! > 0 ? '↑' : percentChange! < 0 ? '↓' : '='} ${Math.abs(percentChange!)}% so với ${monthly.comparison.partialMonth ? 'cùng kỳ tháng trước' : 'tháng trước'}`;
  const sorted = [...monthly.expenseByCategory].sort((a, b) => Number(b.amount) - Number(a.amount));
  const categories = sorted.length > 4
    ? [...sorted.slice(0, 4), { categoryId: 'other', name: 'Danh mục khác', amount: String(sorted.slice(4).reduce((sum, row) => sum + Number(row.amount), 0)) }]
    : sorted;
  const maxTrend = Math.max(1, ...trend.flatMap(row => row.data
    ? [Number(row.data.totalIncome), Number(row.data.totalExpense)] : []));
  return <>
    <View style={styles.reportMonth}>{monthControl}</View>
    <FadeSlide offset={10}><View style={styles.heroDark}>
      <Text style={styles.heroEyebrow}>ĐÃ CHI THÁNG NÀY</Text>
      <Text selectable adjustsFontSizeToFit numberOfLines={1} style={styles.heroAmount}>{formatMoney(monthly.totalExpense)}</Text>
      <View style={styles.reportCompareDark}>
        <Text style={styles.reportCompareDarkText}>{comparison}</Text>
      </View>
      <View style={styles.heroMetrics}>
        <View style={styles.heroMetricBox}>
          <Text style={styles.heroMetricLabel}>Tổng thu</Text>
          <Text style={styles.heroMetricValue} numberOfLines={1} adjustsFontSizeToFit>+{formatMoney(monthly.totalIncome)}</Text>
        </View>
        <View style={styles.heroMetricBox}>
          <Text style={styles.heroMetricLabel}>Chênh lệch</Text>
          <Text style={styles.heroMetricValue} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(monthly.net)}</Text>
        </View>
      </View>
    </View></FadeSlide>
    <FadeSlide delay={60} offset={12}><Card><SectionTitle>Chi theo danh mục</SectionTitle>
      {categories.length ? categories.map(row => {
        const percentage = expense > 0 ? Math.round(Number(row.amount) / expense * 100) : 0;
        const drillable = Boolean(selectCategory && row.categoryId && row.categoryId !== 'other');
        const body = <>
          <View style={styles.reportCategoryHeader}>
            {row.categoryId === 'other' ? <View style={styles.reportOtherIcon}><Icon name="ellipsis-horizontal" size={18} color={colors.ink} /></View>
              : <CategoryIcon name={row.name} size={34} />}
            <Text style={styles.reportCategoryName} numberOfLines={1}>{row.name}</Text>
            <Text style={styles.reportCategoryAmount}>{formatMoney(row.amount)}</Text>
            <Text style={styles.reportCategoryPercent}>{percentage}%</Text>
            {drillable && <Icon name="chevron-forward" size={14} color={colors.muted} />}
          </View>
          <View style={styles.reportCategoryTrack}><AnimatedProgress percent={percentage} style={styles.reportCategoryFill} /></View>
        </>;
        return drillable
          ? <MotionPressable key={row.categoryId ?? 'none'} accessibilityRole="button" accessibilityLabel={`Xem giao dịch ${row.name}`}
            onPress={() => selectCategory!(row.categoryId)} scaleTo={0.985} style={styles.reportCategory}>{body}</MotionPressable>
          : <View key={row.categoryId ?? 'none'} style={styles.reportCategory}>{body}</View>;
      }) : <Empty title="Chưa có khoản chi trong tháng" detail="Ghi khoản chi đầu tiên để xem danh mục sử dụng tiền." icon="bar-chart-outline" />}
    </Card></FadeSlide>
    <FadeSlide delay={110} offset={12}><Card><View style={styles.split}><SectionTitle>Xu hướng thu chi</SectionTitle>
      <View style={styles.reportLegend}><View style={[styles.reportLegendDot, { backgroundColor: colors.ink }]} /><Text style={styles.reportLegendText}>Thu</Text>
        <View style={[styles.reportLegendDot, { backgroundColor: '#a1a1aa' }]} /><Text style={styles.reportLegendText}>Chi</Text></View></View>
      {trend.some(row => row.data) ? <View style={styles.reportChart}>
        {trend.map(row => {
          const income = Number(row.data?.totalIncome ?? 0);
          const outgo = Number(row.data?.totalExpense ?? 0);
          const active = row.month === monthly.month;
          const incHeight = income > 0 ? Math.max(4, income / maxTrend * 83) : row.data ? 0 : 3;
          const outHeight = outgo > 0 ? Math.max(4, outgo / maxTrend * 83) : row.data ? 0 : 3;
          return <MotionPressable key={row.month} accessibilityRole="button" disabled={!selectMonth}
            onPress={() => selectMonth?.(row.month)} scaleTo={0.94}
            style={[styles.reportChartGroup, active && styles.reportChartGroupActive]}
            accessibilityLabel={row.data
              ? `${monthLabel(row.month)}: thu ${formatMoney(String(income))}, chi ${formatMoney(String(outgo))}`
              : `${monthLabel(row.month)}: chưa tải dữ liệu`}>
            <View style={styles.reportChartBars}>
              <View style={styles.reportChartColumn}><Text style={styles.reportChartValue}>{income > 0 ? shortMoney(String(income)) : ''}</Text>
                <AnimatedBar height={incHeight} style={[styles.reportChartBar, { backgroundColor: row.data ? colors.ink : colors.border }]} /></View>
              <View style={styles.reportChartColumn}><Text style={styles.reportChartValue}>{outgo > 0 ? shortMoney(String(outgo)) : ''}</Text>
                <AnimatedBar height={outHeight} style={[styles.reportChartBar, { backgroundColor: row.data ? '#a1a1aa' : colors.border }]} /></View>
            </View>
            <Text style={[styles.reportChartMonth, active && styles.reportChartMonthActive]}>T{Number(row.month.slice(5))}</Text>
          </MotionPressable>;
        })}
      </View> : <Text style={styles.hint}>Chưa có dữ liệu xu hướng.</Text>}
      <Text style={styles.reportChartCaption}>{trend.some(row => !row.data) ? 'Một số tháng chưa tải được' :
        `${monthLabel(monthly.month)} · Thu ${shortMoney(monthly.totalIncome)} · Chi ${shortMoney(monthly.totalExpense)}`}</Text>
    </Card></FadeSlide>
    {summary && <MotionPressable accessibilityRole="button" accessibilityLabel="Xem tài sản hiện có" onPress={goAccounts}
      scaleTo={0.98} style={styles.reportAsset}>
      <View style={styles.reportAssetIcon}><Icon name="wallet-outline" size={25} /></View>
      <View style={styles.reportAssetBody}><Text style={styles.reportAssetLabel}>Tài sản hiện có</Text>
        <Text selectable style={styles.reportAssetAmount} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(summary.totalBalance)}</Text></View>
      <Icon name="chevron-forward" color={colors.muted} />
    </MotionPressable>}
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
  return <MotionPressable accessibilityRole="button" onPress={onPress} scaleTo={0.985} style={styles.dataRow}>
    {leading}
    <View style={styles.rowBody}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.hint}>{detail}</Text></View>
    <Icon name="chevron-forward" size={16} />
  </MotionPressable>;
}

export const styles = StyleSheet.create({
  session: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 16, paddingTop: 32, gap: 16 },
  masthead: { borderRadius: 28, padding: 24, gap: 12, alignItems: 'flex-start', ...glassDarkSurface },
  logo: { width: 56, height: 56, borderRadius: 16 },
  brandTitle: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: colors.white, letterSpacing: -1.2 },
  brandSub: { fontSize: 14, color: 'rgba(255,255,255,0.72)' },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  monthLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  heroDark: { padding: 20, borderRadius: 28, gap: 12, ...glassDarkSurface },
  heroEyebrow: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  heroLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 13, fontWeight: '500' },
  heroAmount: { fontSize: 32, color: colors.white, fontWeight: '700', letterSpacing: -1.2 },
  heroMetrics: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  heroMetricBox: { flex: 1, padding: 12, borderRadius: 18, gap: 4, backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  heroMetricHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroMetricLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 11, fontWeight: '500' },
  heroMetricValue: { color: colors.white, fontSize: 15, fontWeight: '700' },
  heroFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.14)' },
  heroFootText: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: '500' },
  eyeButtonDark: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  walletStrip: { flexDirection: 'row', gap: 12 },
  walletTile: { flex: 1, padding: 14, borderRadius: 22, gap: 10, minHeight: 108, justifyContent: 'space-between', ...glassSurface },
  walletTileAdd: { alignItems: 'center', justifyContent: 'center', gap: 6, borderStyle: 'dashed', borderColor: 'rgba(9,9,11,0.22)' },
  walletTileIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  walletKind: { fontSize: 11, fontWeight: '600', color: colors.muted },
  walletTileName: { fontSize: 12, fontWeight: '500', color: colors.muted },
  walletTileAmount: { fontSize: 16, fontWeight: '700', color: colors.ink },
  balanceTitleBtn: { flexDirection: 'row', alignItems: 'center', gap: space.xxs, minHeight: 36 },
  accountHero: { padding: 20, borderRadius: 28, gap: space.xs, ...glassDarkSurface },
  accountHeroLabel: { color: 'rgba(255,255,255,0.72)', fontSize: 14 },
  accountHeroAmount: { color: colors.white, fontSize: 32, fontWeight: '700', letterSpacing: -1 },
  accountHeroHint: { color: 'rgba(255,255,255,0.65)', fontSize: 13 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  accountSymbol: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  accountName: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  linkText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  smallAdd: { backgroundColor: colors.ink, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  reportMonth: { alignSelf: 'center', width: '100%', maxWidth: 280, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 4, ...glassPillSurface },
  reportCompareDark: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(255,255,255,0.14)' },
  reportCompareDarkText: { fontSize: 11, fontWeight: '600', color: colors.white },
  reportCategory: { gap: 6, marginTop: 13 },
  reportCategoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportOtherIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  reportCategoryName: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '600' },
  reportCategoryAmount: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  reportCategoryPercent: { color: colors.muted, fontSize: 12, minWidth: 32, textAlign: 'right' },
  reportCategoryTrack: { height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(9,9,11,0.08)', marginLeft: 41 },
  reportCategoryFill: { height: 7, borderRadius: 4, backgroundColor: colors.ink },
  reportLegend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reportLegendDot: { width: 8, height: 8, borderRadius: 3, marginLeft: 5 },
  reportLegendText: { color: colors.muted, fontSize: 11 },
  reportChart: { height: 141, flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 1, borderColor: colors.hairline,
    paddingTop: 12 },
  reportChartGroup: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minWidth: 0, borderRadius: 12, paddingVertical: 3 },
  reportChartGroupActive: { backgroundColor: colors.light },
  reportChartBars: { height: 109, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  reportChartColumn: { height: 109, alignItems: 'center', justifyContent: 'flex-end' },
  reportChartValue: { fontSize: 11, fontWeight: '600', color: colors.ink, minHeight: 18 },
  reportChartBar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  reportChartMonth: { height: 20, marginTop: 4, color: colors.muted, fontSize: 11, fontWeight: '500' },
  reportChartMonthActive: { color: colors.ink, fontWeight: '700' },
  reportChartCaption: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  reportAsset: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: 24, padding: space.md, ...glassSurface },
  reportAssetIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  reportAssetBody: { flex: 1, gap: 3 },
  reportAssetLabel: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  reportAssetAmount: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  incomeAmountPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.light },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  categoryReportName: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  metrics: { flexDirection: 'row', gap: 9 },
  metric: { flex: 1, gap: 5, padding: 13, borderRadius: 16, backgroundColor: colors.light },
  metricIncome: { backgroundColor: '#e7f8f0' },
  metricExpense: { backgroundColor: '#fff0ee' },
  metricValue: { fontSize: 16, color: colors.ink, fontWeight: '700' },
  quickLinks: { flexDirection: 'row', gap: 8 },
  quickLink: { flex: 1, minHeight: 83, borderRadius: 16, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center', gap: 7 },
  quickLabel: { fontSize: 12, fontWeight: '500', color: colors.ink },
  dataRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingVertical: 8 },
  symbol: { width: 35, height: 35, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.light },
  rowBody: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 14, fontWeight: '500', color: colors.ink, flexShrink: 1 },
  syncTag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  syncTagText: { fontSize: 11, fontWeight: '500', color: colors.green },
  hint: { fontSize: 12, lineHeight: 17, color: colors.muted },
  amount: { fontSize: 14, fontWeight: '500', color: colors.ink, textAlign: 'right', flexShrink: 1 },
  dayGroup: { gap: 2 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.xs, paddingBottom: space.xxs },
  dayTitle: { fontSize: 12, fontWeight: '700', color: colors.muted, letterSpacing: 0.2 },
  dayTotals: { flexDirection: 'row', gap: space.xs },
  dayTotal: { fontSize: 12, fontWeight: '500' },
  pressed: { opacity: 0.72 },
  track: { height: 7, borderRadius: 10, overflow: 'hidden', backgroundColor: colors.light },
  bar: { height: '100%', borderRadius: 10, backgroundColor: '#4d8a68' },
});
