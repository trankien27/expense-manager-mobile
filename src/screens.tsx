import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, login } from './api';
import { CategoryIcon } from './category-icons';
import { accountLabel, categoryFullName, dayHeading, formatMoney, kindLabel, message, monthLabel, roleLabel, shortDate, shiftMonth, today } from './domain';
import type { Account, Category, Fund, Invitation, Member, Monthly, Profile, Recurring, Summary, Transaction } from './domain';
import { radius, space } from './design';
import { AnimatedBar, AnimatedProgress, FadeSlide, LiquidBackdrop, MotionPressable, useReduceMotion } from './motion';
import { Action, Card, colors, Empty, ErrorNote, Field, glassDarkSurface, glassPillSurface, glassSurface, Icon, IconButton, SectionTitle } from './ui';
import { setTabBarStyleId, TabBarPreview, tabBarStyles, useTabBarStyle } from './tab-bar';
import { setThemeId, themeOrder, themes, useTheme } from './theme';

const LOGIN_CAT_ASSETS = {
  idle: require('../assets/login-cat/idle.jpg'),
  lookLeft: require('../assets/login-cat/look-left.jpg'),
  lookDown: require('../assets/login-cat/look-down.jpg'),
  lookRight: require('../assets/login-cat/look-right.jpg'),
} as const;

const LOGIN_CAT_PAW_LEFT = require('../assets/login-cat/paw-left.png');
const LOGIN_CAT_PAW_RIGHT = require('../assets/login-cat/paw-right.png');

type LoginCatPose = keyof typeof LOGIN_CAT_ASSETS;
const LOGIN_CAT_POSES: LoginCatPose[] = ['idle', 'lookLeft', 'lookDown', 'lookRight'];

function InteractiveLoginCat({ gazeRatio, tracking, coverEyes }: {
  gazeRatio: number; tracking: boolean; coverEyes: boolean;
}) {
  const { palette } = useTheme();
  const reduced = useReduceMotion();
  const [tiltAnim] = useState(() => new Animated.Value(0));
  const [pawAnim] = useState(() => new Animated.Value(0));

  const pose: LoginCatPose = !tracking || coverEyes
    ? 'idle'
    : gazeRatio < 0.34
      ? 'lookLeft'
      : gazeRatio < 0.68
        ? 'lookDown'
        : 'lookRight';

  useEffect(() => {
    const targetTilt = tracking && !coverEyes ? (gazeRatio - 0.5) * 2 : 0;
    const targetPaw = coverEyes ? 1 : 0;
    if (reduced) {
      tiltAnim.setValue(targetTilt);
      pawAnim.setValue(targetPaw);
      return;
    }
    Animated.parallel([
      Animated.spring(tiltAnim, { toValue: targetTilt, tension: 180, friction: 20, useNativeDriver: true }),
      Animated.spring(pawAnim, { toValue: targetPaw, tension: 195, friction: 19, useNativeDriver: true }),
    ]).start();
  }, [coverEyes, gazeRatio, pawAnim, reduced, tiltAnim, tracking]);

  const rotate = tiltAnim.interpolate({ inputRange: [-1, 1], outputRange: ['-3deg', '3deg'] });
  const translateX = tiltAnim.interpolate({ inputRange: [-1, 1], outputRange: [-3, 3] });
  const leftPawY = pawAnim.interpolate({ inputRange: [0, 1], outputRange: [108, 0] });
  const leftPawX = pawAnim.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] });
  const leftPawRot = pawAnim.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '11deg'] });
  const rightPawY = pawAnim.interpolate({ inputRange: [0, 1], outputRange: [108, 0] });
  const rightPawX = pawAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  const rightPawRot = pawAnim.interpolate({ inputRange: [0, 1], outputRange: ['14deg', '-11deg'] });
  const pawOpacity = pawAnim.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 1, 1] });

  return <View style={[styles.catCircle, { borderColor: palette.accent }]}
    accessible accessibilityLabel="Mèo linh vật đăng nhập">
    <Animated.View style={[styles.catSpriteWrap, { transform: [{ translateX }, { rotate }] }]}>
      {LOGIN_CAT_POSES.map(key => (
        <Image
          key={key}
          source={LOGIN_CAT_ASSETS[key]}
          resizeMode="cover"
          style={[styles.catSprite, { opacity: pose === key ? 1 : 0 }]}
        />
      ))}
    </Animated.View>
    <Animated.Image
      pointerEvents="none"
      source={LOGIN_CAT_PAW_LEFT}
      resizeMode="contain"
      style={[styles.catPawImg, styles.catPawImgLeft, {
        opacity: pawOpacity,
        transform: [{ translateX: leftPawX }, { translateY: leftPawY }, { rotate: leftPawRot }],
      }]}
    />
    <Animated.Image
      pointerEvents="none"
      source={LOGIN_CAT_PAW_RIGHT}
      resizeMode="contain"
      style={[styles.catPawImg, styles.catPawImgRight, {
        opacity: pawOpacity,
        transform: [{ translateX: rightPawX }, { translateY: rightPawY }, { rotate: rightPawRot }],
      }]}
    />
  </View>;
}

export function SessionScreen({ onLogin }: { onLogin: (profile: Profile) => void }) {
  const { palette } = useTheme();
  const [register, setRegister] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'none' | 'displayName' | 'username' | 'password'>('none');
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

  const coverEyes = focusedField === 'password' && !showPassword;
  const tracking = focusedField === 'username' || focusedField === 'displayName' || (focusedField === 'password' && showPassword);
  const activeText = focusedField === 'displayName' ? displayName : focusedField === 'password' ? password : username;
  const gazeRatio = Math.min(1, activeText.length / 18);

  return <View style={[styles.sessionRoot, { backgroundColor: palette.paper }]}>
    <LiquidBackdrop />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.session}>
        <FadeSlide offset={14}>
          <Card>
            <View style={styles.loginAvatarArea}>
              <InteractiveLoginCat gazeRatio={gazeRatio} tracking={tracking} coverEyes={coverEyes} />
              <Text style={[styles.loginBrandTitle, { color: palette.ink }]} accessibilityRole="header">Chi tiêu gia đình</Text>
              <Text style={[styles.loginBrandSub, { color: palette.muted }]}>
                {coverEyes ? 'Suỵt! Mèo đang che mắt rồi' : focusedField === 'password' && showPassword ? 'Mèo thấy mật khẩu rồi nha!' : 'Ghi thu chi và theo dõi quỹ chung'}
              </Text>
            </View>

            <View style={[styles.authTabs, { backgroundColor: palette.light }]}>
              <MotionPressable accessibilityRole="tab" accessibilityState={{ selected: !register }}
                disabled={busy} onPress={() => { setRegister(false); setError(''); }} scaleTo={0.97}
                style={[styles.authTab, !register && { backgroundColor: palette.accent }]}>
                <Text style={[styles.authTabText, { color: !register ? colors.white : palette.muted }]}>Đăng nhập</Text>
              </MotionPressable>
              <MotionPressable accessibilityRole="tab" accessibilityState={{ selected: register }}
                disabled={busy} onPress={() => { setRegister(true); setError(''); }} scaleTo={0.97}
                style={[styles.authTab, register && { backgroundColor: palette.accent }]}>
                <Text style={[styles.authTabText, { color: register ? colors.white : palette.muted }]}>Đăng ký</Text>
              </MotionPressable>
            </View>

            {register && (
              <Field label="Tên hiển thị" value={displayName} onChangeText={setDisplayName} maxLength={100}
                placeholder="Ví dụ Nguyễn Văn A"
                onFocus={() => setFocusedField('displayName')}
                onBlur={() => setFocusedField(current => current === 'displayName' ? 'none' : current)} />
            )}
            <Field label="Tên đăng nhập" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
              autoComplete="username" maxLength={50} placeholder="Nhập tên đăng nhập"
              onFocus={() => setFocusedField('username')}
              onBlur={() => setFocusedField(current => current === 'username' ? 'none' : current)} />
            <View style={styles.passwordFieldWrap}>
              <Text style={[styles.passwordLabel, { color: palette.ink }]}>Mật khẩu</Text>
              <View style={[
                styles.passwordInputRow,
                { borderColor: focusedField === 'password' ? palette.accent : palette.border },
                focusedField === 'password' && { borderWidth: 2 },
              ]}>
                <TextInput
                  accessibilityLabel="Mật khẩu"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  maxLength={128}
                  placeholder="Nhập mật khẩu"
                  placeholderTextColor={palette.muted}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(current => current === 'password' ? 'none' : current)}
                  onSubmitEditing={() => { if (!busy && username && password) void submit(); }}
                  style={[styles.passwordInput, { color: palette.ink }]}
                />
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onPress={() => setShowPassword(value => !value)}
                  scaleTo={0.9}
                  style={styles.passwordEyeBtn}
                >
                  <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={palette.muted} />
                </MotionPressable>
              </View>
            </View>
            <ErrorNote error={error} />
            <Action label={register ? 'Tạo tài khoản' : 'Đăng nhập'} loading={busy} icon="arrow-forward"
              disabled={!username || !password || (register && !displayName.trim())} onPress={() => void submit()} />
          </Card>
        </FadeSlide>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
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
  const { palette, surface, darkSurface } = useTheme();
  const [hideBalance, setHideBalance] = useState(true);
  const activeWallets = summary?.accounts.filter(row => !row.archivedAt).slice(0, 2) ?? [];
  return <>
    {summary && <FadeSlide offset={10}><View style={[styles.heroDark, darkSurface]}>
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
            onPress={goAccounts} scaleTo={0.97} style={[styles.walletTile, surface]}>
            <View style={styles.split}>
              <View style={[styles.walletTileIcon, { backgroundColor: palette.light }]}>
                <Icon name={row.kind === 'cash' ? 'cash-outline' : 'card-outline'} size={18} color={palette.accent} />
              </View>
              <Text style={[styles.walletKind, { color: palette.muted }]}>{accountLabel[row.kind]}</Text>
            </View>
            <View style={{ gap: 2 }}>
              <Text numberOfLines={1} style={[styles.walletTileName, { color: palette.muted }]}>{row.name}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.walletTileAmount, { color: palette.ink }]}>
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
  const { palette, darkSurface } = useTheme();
  const active = summary?.accounts.filter(row => !row.archivedAt) ?? [];
  const archived = summary?.accounts.filter(row => row.archivedAt) ?? [];
  const accountRow = (row: Summary['accounts'][number]) => {
    const item = accounts.find(account => account.id === row.id);
    const body = <><View style={[styles.accountSymbol, { backgroundColor: palette.light }]}><Icon name={row.kind === 'cash' ? 'cash-outline' : 'card-outline'} size={23} /></View>
      <View style={styles.rowBody}><Text style={[styles.accountName, { color: palette.ink }]}>{row.name}</Text>
        <Text style={[styles.hint, { color: palette.muted }]}>{accountLabel[row.kind]} · {row.archivedAt ? 'Ngừng dùng' : 'Đang dùng'}</Text></View>
      <View style={{ alignItems: 'flex-end', gap: 3 }}><Text style={[styles.amount, { color: palette.ink }]}>{formatMoney(row.balance)}</Text>
        {item && editAccount && <Text style={[styles.linkText, { color: palette.muted }]}>Chi tiết</Text>}</View></>;
    return item && editAccount ? <MotionPressable key={row.id} accessibilityRole="button" onPress={() => editAccount(item)}
      scaleTo={0.985} style={[styles.accountRow, { borderColor: palette.hairline }]}>{body}</MotionPressable>
      : <View key={row.id} style={[styles.accountRow, { borderColor: palette.hairline }]}>{body}</View>;
  };
  return <>
    {summary && <View style={[styles.accountHero, darkSurface]}><Text style={styles.accountHeroLabel}>Tổng tài sản trong quỹ</Text>
      <Text selectable style={styles.accountHeroAmount}>{formatMoney(summary.totalBalance)}</Text>
      <Text style={styles.accountHeroHint}>{fund.name} · {summary.accounts.length} nguồn tiền</Text></View>}
    <Card><View style={styles.split}><SectionTitle>Tài khoản đang dùng</SectionTitle>
      {addAccount && <Pressable accessibilityRole="button" onPress={addAccount} style={[styles.smallAdd, { backgroundColor: palette.accent }]}><Icon name="add" size={20} color={colors.white} /></Pressable>}</View>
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
          : `${categoryFullName(category, categories)} · ${accountName(row.accountId)}`}</Text>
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
type CategoryLevel = 'parent' | 'child';

const chartPalette = ['#F46B92', '#8B7AE8', '#44B38A', '#F5A64B', '#5CA4E8', '#E06BB8', '#52B7B7', '#A595A0'];
const levelOptions: readonly { value: CategoryLevel; label: string; detail: string }[] = [
  { value: 'parent', label: 'Nhóm chính', detail: 'Gộp chi tiêu theo nhóm chính' },
  { value: 'child', label: 'Mục chi tiết', detail: 'Thống kê chi tiết từng hạng mục' },
];

type DonutSlice = { key: string; label: string; amount: number; percent: number; color: string };

function ExpenseDonutChart({ slices, total, activeKey, onSelect }: {
  slices: DonutSlice[]; total: number; activeKey: string | null; onSelect: (key: string | null) => void;
}) {
  const size = 168;
  const half = size / 2;
  const innerSize = 110;
  const active = activeKey ? slices.find(item => item.key === activeKey) ?? null : null;

  const wedges: { key: string; startDeg: number; sweepDeg: number; color: string; full?: boolean }[] = [];
  if (total > 0) {
    let cursor = 0;
    slices.forEach((slice, index) => {
      const rawSweep = (slice.amount / total) * 360;
      if (rawSweep <= 0) return;
      if (rawSweep >= 359.8) {
        wedges.push({ key: slice.key, startDeg: 0, sweepDeg: 360, color: slice.color, full: true });
        cursor = 360;
        return;
      }
      const overlap = index < slices.length - 1 ? 0.6 : 0;
      const sweep = Math.min(360 - cursor, rawSweep + overlap);
      if (sweep > 180) {
        wedges.push({ key: `${slice.key}-a`, startDeg: cursor, sweepDeg: 180.4, color: slice.color });
        wedges.push({ key: `${slice.key}-b`, startDeg: cursor + 180, sweepDeg: Math.max(0.5, sweep - 180), color: slice.color });
      } else {
        wedges.push({ key: slice.key, startDeg: cursor, sweepDeg: sweep, color: slice.color });
      }
      cursor += rawSweep;
    });
  }

  return <View style={styles.donutWrap}>
    <Pressable accessibilityRole="button" accessibilityLabel="Bỏ chọn lát biểu đồ"
      onPress={() => onSelect(null)} style={[styles.donutRing, { width: size, height: size, borderRadius: half }]}>
      {wedges.map(wedge => wedge.full ? (
        <View key={wedge.key} pointerEvents="none"
          style={{ position: 'absolute', width: size, height: size, borderRadius: half, backgroundColor: wedge.color }} />
      ) : (
        <View key={wedge.key} pointerEvents="none"
          style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: `${wedge.startDeg}deg` }] }}>
          <View style={{ position: 'absolute', left: half, top: 0, width: half, height: size, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: -half, top: 0, width: size, height: size, transform: [{ rotate: `${wedge.sweepDeg}deg` }] }}>
              <View style={{
                position: 'absolute', left: 0, top: 0, width: half, height: size,
                backgroundColor: wedge.color, borderTopLeftRadius: half, borderBottomLeftRadius: half,
              }} />
            </View>
          </View>
        </View>
      ))}
      <View style={[styles.donutCenter, { width: innerSize, height: innerSize, borderRadius: innerSize / 2 }]}>
        <Text numberOfLines={1} style={styles.donutCenterLabel}>{active ? active.label : 'Tổng chi'}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.donutCenterValue}>
          {shortMoney(String(active ? active.amount : total))}
        </Text>
        <Text style={styles.donutCenterSub}>
          {active ? `${active.percent}%` : `${slices.length} nhóm`}
        </Text>
      </View>
    </Pressable>
    <View style={styles.donutLegend}>
      {slices.map(slice => {
        const selected = activeKey === slice.key;
        return <MotionPressable key={slice.key} accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={() => onSelect(selected ? null : slice.key)} scaleTo={0.96}
          style={[styles.donutLegendPill, selected && styles.donutLegendPillActive]}>
          <View style={[styles.donutLegendDot, { backgroundColor: slice.color }]} />
          <Text numberOfLines={1} style={[styles.donutLegendName, selected && { color: colors.white }]}>{slice.label}</Text>
          <Text style={[styles.donutLegendPct, selected && { color: 'rgba(255,255,255,0.82)' }]}>{slice.percent}%</Text>
        </MotionPressable>;
      })}
    </View>
  </View>;
}

function shortMoney(amount: string) {
  const value = Number(amount);
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',')}tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function Report({ monthly, summary, categories = [], monthControl, trend, recurring, goAccounts, reuse, selectCategory, selectMonth }: {
  monthly?: Monthly; summary?: Summary; categories?: Category[]; monthControl: ReactNode; trend: TrendMonth[];
  recurring: Recurring[]; goAccounts: () => void; reuse?: (row: Recurring) => void;
  selectCategory?: (categoryId: string | null, includeChildren?: boolean) => void; selectMonth?: (month: string) => void;
}) {
  const { palette, surface, darkSurface, pillSurface } = useTheme();
  const [categoryLevel, setCategoryLevel] = useState<CategoryLevel>('parent');
  const [levelMenuOpen, setLevelMenuOpen] = useState(false);
  const [activeSliceKey, setActiveSliceKey] = useState<string | null>(null);
  if (!monthly) return null;
  const expense = Number(monthly.totalExpense);
  const previous = Number(monthly.comparison.previousExpense);
  const percentChange = previous > 0 ? Math.round((expense - previous) / previous * 100) : null;
  const comparison = previous === 0
    ? 'Tháng trước chưa có chi tiêu'
    : `${percentChange! > 0 ? '↑' : percentChange! < 0 ? '↓' : '='} ${Math.abs(percentChange!)}% so với ${monthly.comparison.partialMonth ? 'cùng kỳ tháng trước' : 'tháng trước'}`;

  const categoryById = new Map(categories.map(row => [row.id, row]));
  const hasChildrenSet = new Set(categories.filter(row => row.parentId).map(row => row.parentId!));

  type ReportCategoryItem = {
    key: string; categoryId: string | null; name: string; parentName?: string;
    amount: bigint; includeChildren: boolean;
  };

  const aggregated: ReportCategoryItem[] = (() => {
    if (categoryLevel === 'child') {
      return monthly.expenseByCategory.map(row => {
        const matched = row.categoryId ? categoryById.get(row.categoryId) : undefined;
        const parentId = row.parentId ?? matched?.parentId ?? null;
        const parentName = parentId ? categoryById.get(parentId)?.name : undefined;
        return {
          key: row.categoryId ?? '__none__',
          categoryId: row.categoryId,
          name: row.name,
          parentName,
          amount: BigInt(row.amount),
          includeChildren: false,
        };
      });
    }
    const grouped = new Map<string, ReportCategoryItem>();
    for (const row of monthly.expenseByCategory) {
      const matched = row.categoryId ? categoryById.get(row.categoryId) : undefined;
      const parentId = row.parentId ?? matched?.parentId ?? null;
      const targetId = parentId ?? row.categoryId;
      const key = targetId ?? '__none__';
      const targetName = parentId ? (categoryById.get(parentId)?.name ?? row.name) : row.name;
      const includeChildren = Boolean(targetId && (parentId !== null || hasChildrenSet.has(targetId)));
      const existing = grouped.get(key);
      if (existing) {
        existing.amount += BigInt(row.amount);
        existing.includeChildren = existing.includeChildren || includeChildren;
      } else {
        grouped.set(key, {
          key,
          categoryId: targetId,
          name: targetName,
          amount: BigInt(row.amount),
          includeChildren,
        });
      }
    }
    return Array.from(grouped.values());
  })().sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : a.name.localeCompare(b.name)));

  const chartItems = aggregated.length > 6
    ? [
        ...aggregated.slice(0, 5),
        {
          key: 'other',
          categoryId: 'other',
          name: 'Danh mục khác',
          amount: aggregated.slice(5).reduce((sum, row) => sum + row.amount, 0n),
          includeChildren: false,
        },
      ]
    : aggregated;

  const activePalette = palette.chartPalette;
  const donutSlices: DonutSlice[] = chartItems.map((row, index) => {
    const num = Number(row.amount);
    return {
      key: row.key,
      label: row.name,
      amount: num,
      percent: expense > 0 ? Math.round(num / expense * 100) : 0,
      color: activePalette[index % activePalette.length],
    };
  });
  const colorByKey = new Map(donutSlices.map(slice => [slice.key, slice.color]));
  const currentLevelLabel = levelOptions.find(opt => opt.value === categoryLevel)?.label ?? 'Nhóm chính';

  const maxTrend = Math.max(1, ...trend.flatMap(row => row.data
    ? [Number(row.data.totalIncome), Number(row.data.totalExpense)] : []));
  return <>
    <View style={[styles.reportMonth, pillSurface]}>{monthControl}</View>
    <FadeSlide offset={10}><View style={[styles.heroDark, darkSurface]}>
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
    <FadeSlide delay={60} offset={12}><Card>
      <View style={styles.split}>
        <SectionTitle>Chi theo danh mục</SectionTitle>
        <MotionPressable accessibilityRole="button" accessibilityLabel="Chọn cấp thống kê danh mục"
          onPress={() => setLevelMenuOpen(open => !open)} scaleTo={0.96} style={styles.selectBox}>
          <Text style={styles.selectBoxText}>{currentLevelLabel}</Text>
          <Icon name={levelMenuOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.ink} />
        </MotionPressable>
      </View>
      {levelMenuOpen && <FadeSlide offset={-6} duration={140}>
        <View style={styles.selectMenu}>
          {levelOptions.map(option => {
            const selected = option.value === categoryLevel;
            return <MotionPressable key={option.value} accessibilityRole="button" accessibilityState={{ selected }}
              onPress={() => {
                setCategoryLevel(option.value);
                setActiveSliceKey(null);
                setLevelMenuOpen(false);
              }} scaleTo={0.98} style={[styles.selectMenuItem, selected && styles.selectMenuItemActive]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.selectMenuTitle, selected && { color: colors.ink, fontWeight: '700' }]}>{option.label}</Text>
                <Text style={styles.selectMenuSub}>{option.detail}</Text>
              </View>
              {selected && <Icon name="checkmark" size={18} color={colors.ink} />}
            </MotionPressable>;
          })}
        </View>
      </FadeSlide>}
      {aggregated.length > 0 && (
        <ExpenseDonutChart slices={donutSlices} total={expense} activeKey={activeSliceKey} onSelect={setActiveSliceKey} />
      )}
      {aggregated.length ? aggregated.map((row, index) => {
        const amountStr = row.amount.toString();
        const percentage = expense > 0 ? Math.round(Number(row.amount) / expense * 100) : 0;
        const barColor = colorByKey.get(row.key) ?? chartPalette[index % chartPalette.length];
        const drillable = Boolean(selectCategory && row.categoryId && row.categoryId !== 'other');
        const body = <>
          <View style={styles.reportCategoryHeader}>
            <CategoryIcon name={row.name} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.reportCategoryTitleRow}>
                <View style={[styles.reportCategoryDot, { backgroundColor: barColor }]} />
                <Text style={styles.reportCategoryName} numberOfLines={1}>{row.name}</Text>
              </View>
              {row.parentName && <Text style={styles.reportCategoryParent} numberOfLines={1}>{row.parentName}</Text>}
            </View>
            <Text style={styles.reportCategoryAmount}>{formatMoney(amountStr)}</Text>
            <Text style={styles.reportCategoryPercent}>{percentage}%</Text>
            {drillable && <Icon name="chevron-forward" size={14} color={colors.muted} />}
          </View>
          <View style={styles.reportCategoryTrack}>
            <AnimatedProgress percent={percentage} style={[styles.reportCategoryFill, { backgroundColor: barColor }]} />
          </View>
        </>;
        return drillable
          ? <MotionPressable key={row.key} accessibilityRole="button" accessibilityLabel={`Xem giao dịch ${row.name}`}
            onPress={() => selectCategory!(row.categoryId, row.includeChildren)} scaleTo={0.985} style={styles.reportCategory}>{body}</MotionPressable>
          : <View key={row.key} style={styles.reportCategory}>{body}</View>;
      }) : <Empty title="Chưa có khoản chi trong tháng" detail="Ghi khoản chi đầu tiên để xem danh mục sử dụng tiền." icon="bar-chart-outline" />}
    </Card></FadeSlide>
    <FadeSlide delay={110} offset={12}><Card><View style={styles.split}><SectionTitle>Xu hướng thu chi</SectionTitle>
      <View style={styles.reportLegend}><View style={[styles.reportLegendDot, { backgroundColor: palette.income }]} /><Text style={styles.reportLegendText}>Thu</Text>
        <View style={[styles.reportLegendDot, { backgroundColor: palette.accent }]} /><Text style={styles.reportLegendText}>Chi</Text></View></View>
      {trend.some(row => row.data) ? <View style={[styles.reportChart, { borderColor: palette.hairline }]}>
        {trend.map(row => {
          const income = Number(row.data?.totalIncome ?? 0);
          const outgo = Number(row.data?.totalExpense ?? 0);
          const active = row.month === monthly.month;
          const incHeight = income > 0 ? Math.max(4, income / maxTrend * 83) : row.data ? 0 : 3;
          const outHeight = outgo > 0 ? Math.max(4, outgo / maxTrend * 83) : row.data ? 0 : 3;
          return <MotionPressable key={row.month} accessibilityRole="button" disabled={!selectMonth}
            onPress={() => selectMonth?.(row.month)} scaleTo={0.94}
            style={[styles.reportChartGroup, active && { backgroundColor: palette.light }]}
            accessibilityLabel={row.data
              ? `${monthLabel(row.month)}: thu ${formatMoney(String(income))}, chi ${formatMoney(String(outgo))}`
              : `${monthLabel(row.month)}: chưa tải dữ liệu`}>
            <View style={styles.reportChartBars}>
              <View style={styles.reportChartColumn}><Text style={[styles.reportChartValue, { color: palette.ink }]}>{income > 0 ? shortMoney(String(income)) : ''}</Text>
                <AnimatedBar height={incHeight} style={[styles.reportChartBar, { backgroundColor: row.data ? palette.income : palette.border }]} /></View>
              <View style={styles.reportChartColumn}><Text style={[styles.reportChartValue, { color: palette.ink }]}>{outgo > 0 ? shortMoney(String(outgo)) : ''}</Text>
                <AnimatedBar height={outHeight} style={[styles.reportChartBar, { backgroundColor: row.data ? palette.accent : palette.border }]} /></View>
            </View>
            <Text style={[styles.reportChartMonth, { color: palette.muted }, active && { color: palette.ink, fontWeight: '700' }]}>T{Number(row.month.slice(5))}</Text>
          </MotionPressable>;
        })}
      </View> : <Text style={styles.hint}>Chưa có dữ liệu xu hướng.</Text>}
      <Text style={styles.reportChartCaption}>{trend.some(row => !row.data) ? 'Một số tháng chưa tải được' :
        `${monthLabel(monthly.month)} · Thu ${shortMoney(monthly.totalIncome)} · Chi ${shortMoney(monthly.totalExpense)}`}</Text>
    </Card></FadeSlide>
    {summary && <MotionPressable accessibilityRole="button" accessibilityLabel="Xem tài sản hiện có" onPress={goAccounts}
      scaleTo={0.98} style={[styles.reportAsset, surface]}>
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

export function FundSettings({ fund, fundCount = 1, accounts, categories, members, invitations, editAccount, manageCategories, manageFunds, invite, manageMember, revokeInvitation }: {
  fund: Fund; fundCount?: number; accounts: Account[]; categories: Category[]; members: Member[]; invitations: Invitation[];
  editAccount: (row?: Account) => void; manageCategories: () => void; manageFunds?: () => void; invite: () => void;
  manageMember: (row: Member) => void; revokeInvitation: (row: Invitation) => void;
}) {
  const { id: themeId, palette } = useTheme();
  const tabBarStyleId = useTabBarStyle();
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [appearanceTab, setAppearanceTab] = useState<'theme' | 'tabBar'>('theme');
  const activeTabBar = tabBarStyles.find(item => item.id === tabBarStyleId) ?? tabBarStyles[0];
  const appearanceCard = <Card>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: appearanceOpen }}
      onPress={() => setAppearanceOpen(open => !open)}
      style={({ pressed }) => [styles.appearanceHeader, pressed && styles.pressed]}>
      <View style={[styles.symbol, { backgroundColor: palette.light }]}>
        <Icon name="color-palette-outline" size={19} color={palette.accent} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.appearanceTitle, { color: palette.ink }]}>Tuỳ chỉnh giao diện</Text>
        <Text numberOfLines={1} style={[styles.hint, { color: palette.muted }]}>{palette.label} · {activeTabBar.label}</Text>
      </View>
      <Icon name={appearanceOpen ? 'chevron-up' : 'chevron-down'} size={18} color={palette.muted} />
    </Pressable>
    {appearanceOpen && <View style={styles.appearanceBody}>
      <View style={[styles.appearanceTabs, { backgroundColor: palette.light }]}>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: appearanceTab === 'theme' }}
          onPress={() => setAppearanceTab('theme')}
          style={[styles.appearanceTabBtn, appearanceTab === 'theme' && { backgroundColor: palette.accent }]}>
          <Icon name="color-palette-outline" size={15} color={appearanceTab === 'theme' ? colors.white : palette.muted} />
          <Text style={[styles.appearanceTabText, { color: appearanceTab === 'theme' ? colors.white : palette.muted }]}>
            Chủ đề ({themeOrder.length})
          </Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: appearanceTab === 'tabBar' }}
          onPress={() => setAppearanceTab('tabBar')}
          style={[styles.appearanceTabBtn, appearanceTab === 'tabBar' && { backgroundColor: palette.accent }]}>
          <Icon name="apps-outline" size={15} color={appearanceTab === 'tabBar' ? colors.white : palette.muted} />
          <Text style={[styles.appearanceTabText, { color: appearanceTab === 'tabBar' ? colors.white : palette.muted }]}>
            Tab bar ({tabBarStyles.length})
          </Text>
        </Pressable>
      </View>
      {appearanceTab === 'theme' ? (
        <View style={styles.themeGrid}>
          {themeOrder.map((optionId, index) => {
            const option = themes[optionId];
            const active = themeId === optionId;
            return <MotionPressable key={optionId} accessibilityRole="button" accessibilityState={{ selected: active }}
              onPress={() => setThemeId(optionId)} scaleTo={0.97}
              style={[styles.themeOption, { borderColor: active ? option.accent : palette.border, backgroundColor: option.paper }]}>
              <View style={[styles.themeSwatch, { backgroundColor: option.skyTop }]}>
                <View style={[styles.themeSwatchCloud, { backgroundColor: option.cloudColor }]} />
                <View style={[styles.themeSwatchPill, { backgroundColor: option.accent }]} />
              </View>
              <View style={styles.themeOptionFoot}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.themeOptionTitle, { color: option.ink }]}>{index + 1}. {option.label}</Text>
                  <Text numberOfLines={1} style={[styles.themeOptionSub, { color: option.muted }]}>{option.subtitle}</Text>
                </View>
                {active && <View style={[styles.themeCheck, { backgroundColor: option.accent }]}>
                  <Icon name="checkmark" size={13} color={colors.white} />
                </View>}
              </View>
            </MotionPressable>;
          })}
        </View>
      ) : (
        <View style={styles.tabBarGrid}>
          {tabBarStyles.map((option, index) => {
            const active = tabBarStyleId === option.id;
            return <MotionPressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: active }}
              onPress={() => setTabBarStyleId(option.id)} scaleTo={0.97}
              style={[styles.tabBarOption, { borderColor: active ? palette.accent : palette.border, backgroundColor: active ? palette.light : palette.paper }]}>
              <TabBarPreview styleId={option.id} palette={palette} />
              <View style={styles.themeOptionFoot}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[styles.themeOptionTitle, { color: palette.ink }]}>{index + 1}. {option.label}</Text>
                  <Text numberOfLines={1} style={[styles.themeOptionSub, { color: palette.muted }]}>{option.subtitle}</Text>
                </View>
                {active && <View style={[styles.themeCheck, { backgroundColor: palette.accent }]}>
                  <Icon name="checkmark" size={13} color={colors.white} />
                </View>}
              </View>
            </MotionPressable>;
          })}
        </View>
      )}
    </View>}
  </Card>;
  const manageFundCard = manageFunds ? <Card>
    <SectionTitle>Quỹ</SectionTitle>
    <SettingRow title="Quản lý quỹ"
      leading={<View style={[styles.symbol, { backgroundColor: palette.light }]}><Icon name="folder-open-outline" size={19} color={palette.accent} /></View>}
      onPress={manageFunds}
      detail={`${fund.name} · ${fundCount} quỹ`} />
  </Card> : null;
  if (fund.role !== 'owner') return <>
    {appearanceCard}
    {manageFundCard}
    <Card><SectionTitle>Quỹ đang sử dụng</SectionTitle>
      <Text style={styles.hint}>{fund.name} · {roleLabel[fund.role]}</Text>
    </Card>
  </>;
  const activeCategories = categories.filter(row => !row.archivedAt);
  const rootCount = activeCategories.filter(row => !row.parentId).length;
  const childCount = activeCategories.length - rootCount;
  const categorySummary = childCount > 0
    ? `${rootCount} nhóm chính · ${childCount} mục con`
    : `${activeCategories.length} danh mục đang dùng`;
  return <>
    {appearanceCard}
    {manageFundCard}
    <Card><View style={styles.split}><SectionTitle>Nguồn tiền</SectionTitle>
      <Action label="Thêm nguồn" icon="add" tone="light" onPress={() => editAccount()} /></View>
      {accounts.map(row => <SettingRow key={row.id} title={row.name} onPress={() => editAccount(row)}
        detail={`${row.archivedAt ? 'Ngừng dùng' : accountLabel[row.kind]} · Đầu kỳ ${formatMoney(row.openingBalance)}`} />)}
    </Card>
    <Card>
      <SectionTitle>Danh mục thu chi</SectionTitle>
      <SettingRow title="Quản lý danh mục"
        leading={<View style={styles.symbol}><Icon name="pricetags-outline" size={19} color={colors.ink} /></View>}
        onPress={manageCategories}
        detail={categorySummary} />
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

export function CategoryManager({ categories, editCategory }: {
  categories: Category[]; editCategory: (row?: Category) => void;
}) {
  const [kindFilter, setKindFilter] = useState<'all' | 'expense' | 'income'>('all');
  const filtered = kindFilter === 'all' ? categories : categories.filter(row => row.kind === kindFilter);
  const byId = new Map(filtered.map(row => [row.id, row]));
  const childrenByParent = new Map<string, Category[]>();
  const roots: Category[] = [];
  const orphans: Category[] = [];
  for (const row of filtered) {
    if (row.parentId && byId.has(row.parentId)) {
      const list = childrenByParent.get(row.parentId) ?? [];
      list.push(row);
      childrenByParent.set(row.parentId, list);
    } else if (row.parentId) {
      orphans.push(row);
    } else {
      roots.push(row);
    }
  }
  return <>
    <Action label="Thêm danh mục" icon="add" onPress={() => editCategory()} />
    <View style={styles.filterPills}>
      {([
        { value: 'all', label: 'Tất cả' },
        { value: 'expense', label: 'Chi tiền' },
        { value: 'income', label: 'Thu tiền' },
      ] as const).map(item => {
        const selected = kindFilter === item.value;
        return <MotionPressable key={item.value} accessibilityRole="button" accessibilityState={{ selected }}
          onPress={() => setKindFilter(item.value)} scaleTo={0.95}
          style={[styles.filterPill, selected && styles.filterPillActive]}>
          <Text style={[styles.filterPillText, selected && styles.filterPillTextActive]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
    <Card>
      {filtered.length === 0 ? <Empty title="Chưa có danh mục" icon="pricetags-outline" /> : <>
        {roots.map(parent => {
          const kids = childrenByParent.get(parent.id) ?? [];
          const baseDetail = parent.archivedAt ? 'Ngừng dùng' : kindLabel[parent.kind];
          const detail = kids.length > 0 ? `${baseDetail} · ${kids.length} mục con` : baseDetail;
          return <View key={parent.id}>
            <SettingRow title={parent.name} leading={<CategoryIcon name={parent.name} kind={parent.kind} size={35} />}
              onPress={() => editCategory(parent)} detail={detail} />
            {kids.map(child => (
              <SettingRow key={child.id} title={child.name} indented
                leading={<CategoryIcon name={child.name} kind={child.kind} size={30} />}
                onPress={() => editCategory(child)}
                detail={`${child.archivedAt ? 'Ngừng dùng' : kindLabel[child.kind]} · Nhóm ${parent.name}`} />
            ))}
          </View>;
        })}
        {orphans.map(row => <SettingRow key={row.id} title={row.name} leading={<CategoryIcon name={row.name} kind={row.kind} size={35} />}
          onPress={() => editCategory(row)}
          detail={row.archivedAt ? 'Ngừng dùng' : kindLabel[row.kind]} />)}
      </>}
    </Card>
  </>;
}

function SettingRow({ title, detail, leading, indented, onPress }: {
  title: string; detail: string; leading?: ReactNode; indented?: boolean; onPress: () => void;
}) {
  return <MotionPressable accessibilityRole="button" onPress={onPress} scaleTo={0.985}
    style={[styles.dataRow, indented && styles.dataRowIndented]}>
    {indented && <View style={styles.treeConnector} />}
    {leading}
    <View style={styles.rowBody}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.hint}>{detail}</Text></View>
    <Icon name="chevron-forward" size={16} />
  </MotionPressable>;
}

export const styles = StyleSheet.create({
  sessionRoot: { flex: 1 },
  session: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 440, alignSelf: 'center', padding: 18, paddingTop: 28, gap: 14 },
  loginAvatarArea: { alignItems: 'center', gap: 6, paddingTop: 4, paddingBottom: 4 },
  loginBrandTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  loginBrandSub: { fontSize: 12.5, textAlign: 'center' },
  catCircle: { width: 158, height: 158, borderRadius: 79, borderWidth: 2.5, backgroundColor: '#E6F2FE', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' },
  catSpriteWrap: { width: 214, height: 214, marginTop: 62, position: 'relative' },
  catSprite: { position: 'absolute', top: 0, left: 0, width: 214, height: 214 },
  catPawImg: { position: 'absolute', top: 58, width: 60, height: 86, zIndex: 6 },
  catPawImgLeft: { left: 18 },
  catPawImgRight: { right: 18 },
  authTabs: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, gap: 4 },
  authTab: { flex: 1, minHeight: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  authTabText: { fontSize: 13.5, fontWeight: '700' },
  passwordFieldWrap: { gap: space.xs },
  passwordLabel: { fontWeight: '600', fontSize: 14 },
  passwordInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, minHeight: 48, backgroundColor: '#FFFFFF', paddingLeft: space.md, paddingRight: 6 },
  passwordInput: { flex: 1, fontSize: 15, lineHeight: 22, paddingVertical: space.xs },
  passwordEyeBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  monthLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  heroDark: { padding: 20, borderRadius: 28, gap: 12, ...glassDarkSurface },
  heroEyebrow: { color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  heroLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 13, fontWeight: '500' },
  heroAmount: { fontSize: 32, color: colors.white, fontWeight: '700', letterSpacing: -1.2 },
  heroMetrics: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  heroMetricBox: { flex: 1, padding: 12, borderRadius: 18, gap: 4, backgroundColor: 'rgba(255,255,255,0.20)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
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
  smallAdd: { backgroundColor: colors.green, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  reportMonth: { alignSelf: 'center', width: '100%', maxWidth: 280, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 4, ...glassPillSurface },
  reportCompareDark: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: 'rgba(255,255,255,0.14)' },
  reportCompareDarkText: { fontSize: 11, fontWeight: '600', color: colors.white },
  reportCategory: { gap: 6, marginTop: 13 },
  reportCategoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportCategoryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reportCategoryDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  reportCategoryParent: { color: colors.muted, fontSize: 11, marginTop: 1 },
  reportOtherIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  reportCategoryName: { flexShrink: 1, color: colors.ink, fontSize: 13, fontWeight: '600' },
  reportCategoryAmount: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  reportCategoryPercent: { color: colors.muted, fontSize: 12, minWidth: 32, textAlign: 'right' },
  reportCategoryTrack: { height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.light, marginLeft: 41 },
  reportCategoryFill: { height: 7, borderRadius: 4, backgroundColor: colors.green },
  selectBox: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.light },
  selectBoxText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  selectMenu: { borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, overflow: 'hidden' },
  selectMenuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  selectMenuItemActive: { backgroundColor: colors.light },
  selectMenuTitle: { fontSize: 13, fontWeight: '600', color: colors.ink },
  selectMenuSub: { fontSize: 11, color: colors.muted },
  donutWrap: { alignItems: 'center', gap: 14, paddingVertical: 6 },
  donutRing: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.light },
  donutCenter: { backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, gap: 1 },
  donutCenterLabel: { fontSize: 11, fontWeight: '600', color: colors.muted, textAlign: 'center' },
  donutCenterValue: { fontSize: 18, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 },
  donutCenterSub: { fontSize: 11, fontWeight: '500', color: colors.muted },
  donutLegend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  donutLegendPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 999, backgroundColor: colors.light, maxWidth: '48%' },
  donutLegendPillActive: { backgroundColor: colors.green },
  donutLegendDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  donutLegendName: { fontSize: 11, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  donutLegendPct: { fontSize: 11, fontWeight: '500', color: colors.muted },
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
  dataRowIndented: { paddingLeft: 18, minHeight: 54 },
  treeConnector: { width: 10, height: 14, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderColor: colors.border, borderBottomLeftRadius: 5, marginBottom: 6 },
  filterPills: { flexDirection: 'row', gap: 8 },
  filterPill: { minHeight: 38, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.78)', alignItems: 'center', justifyContent: 'center' },
  filterPillActive: { borderColor: colors.green, backgroundColor: colors.green },
  filterPillText: { fontSize: 13, fontWeight: '500', color: colors.muted },
  filterPillTextActive: { color: colors.white, fontWeight: '600' },
  appearanceHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 46 },
  appearanceTitle: { fontSize: 15, fontWeight: '700' },
  appearanceBody: { gap: 12, paddingTop: 4 },
  appearanceTabs: { flexDirection: 'row', padding: 4, borderRadius: 14, gap: 4 },
  appearanceTabBtn: {
    flex: 1, minHeight: 38, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  appearanceTabText: { fontSize: 13, fontWeight: '700' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeOption: { width: '48%', flexGrow: 1, borderRadius: 16, borderWidth: 1.5, overflow: 'hidden', padding: 7, gap: 7 },
  themeSwatch: { height: 48, borderRadius: 12, overflow: 'hidden', position: 'relative', justifyContent: 'flex-end', padding: 7 },
  themeSwatchCloud: { position: 'absolute', top: -10, right: -10, width: 52, height: 34, borderRadius: 24 },
  themeSwatchPill: { width: 32, height: 9, borderRadius: 999 },
  themeOptionFoot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  themeOptionTitle: { fontSize: 13, fontWeight: '700' },
  themeOptionSub: { fontSize: 11 },
  themeCheck: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabBarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tabBarOption: { width: '48%', flexGrow: 1, borderRadius: 16, borderWidth: 1.5, overflow: 'hidden', padding: 7, gap: 7 },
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
