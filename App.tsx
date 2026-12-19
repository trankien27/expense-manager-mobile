import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator, AppState, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Application from 'expo-application';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { focusManager, QueryClient, QueryClientProvider, useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, cached, clearSession, enrollRefreshToken, logout, prepareOfflineData } from './src/api';
import { formatMoney, message, roleLabel, shiftMonth, today } from './src/domain';
import type { Account, Category, Fund, Invitation, Member, Monthly, Profile, Recurring, Summary, Transaction, TransactionPage } from './src/domain';
import { InviteForm, memberRoles, NewFundForm, RenameFundForm, ResourceForm, TransactionForm } from './src/forms';
import type { ReceiptPrefill, Resource } from './src/forms';
import { withPendingOverlay } from './src/local-data';
import { CatPawRefreshScrollView, FadeSlide, LaunchScreen, LiquidBackdrop, MotionPressable, TabPane } from './src/motion';
import { AccountsView, CategoryManager, FundSettings, HistoryCard, MonthControl, Overview, Report, SessionScreen } from './src/screens';
import {
  deleteTransactionLocal, discardFailedMutation, getPendingMutations, onFundSynced,
  retryFailedMutations, subscribePending, triggerSync,
} from './src/sync';
import { Action, Card, colors, Empty, ErrorNote, Field, glassDarkSurface, glassPillSurface, glassSurface, Icon, IconButton, Options, SectionTitle, Sheet, Toast } from './src/ui';
import { loadFundBudget, loadSavedReminder } from './src/extras';
import {
  BudgetOverviewCard, BudgetSheet, DailyReminderBanner, ExpenseCalendarCard, ExportReportCard,
  filterTransactions, HistorySearchBar, ReminderSettingsCard,
} from './src/features';
import type { AmountBand, HistoryViewMode } from './src/features';
import { BottomTabBar, loadSavedTabBarStyle } from './src/tab-bar';
import { loadSavedTheme, useTheme } from './src/theme';
import { openWidgetPermissionSettings, requestPinHomeWidget, syncHomeWidget } from './src/widget-bridge';
import { ReceiptTemplateManagerSheet } from './src/receipt-config';
import {
  consumePendingWidgetAction,
  isReceiptOcrSupported,
  loadReceiptTemplates,
  pickReceiptImage,
  scanReceiptImage,
  subscribeWidgetAction,
} from './src/receipt-ocr';
import { checkForUpdates } from './src/updates';
import type { UpdateCheck } from './src/updates';
import { downloadAndInstall, getInstallState, openInstaller, openInstallPermissionSettings, subscribeInstall } from './src/update-installer';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000 } } });
type Tab = 'overview' | 'accounts' | 'history' | 'report' | 'settings';
type ModalState =
  | { type: 'manageFunds' } | { type: 'createFund'; returnTo?: 'manageFunds' } | { type: 'renameFund'; fund: Fund; returnTo?: 'manageFunds' }
  | { type: 'accept'; returnTo?: 'manageFunds' } | { type: 'invite' }
  | { type: 'confirmLogout' }
  | { type: 'entry'; transaction?: Transaction; template?: Recurring; prefill?: ReceiptPrefill }
  | { type: 'receiptTemplates' }
  | { type: 'categories' }
  | { type: 'resource'; item: Resource; returnTo?: 'categories' }
  | { type: 'transaction'; row: Transaction }
  | { type: 'budget' }
  | { type: 'member'; row: Member }
  | { type: 'revokeInvite'; row: Invitation };

const lastFundKey = (userId: string) => `chi_tieu_last_fund_${userId.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

async function loadLastFundId(userId: string): Promise<string> {
  const key = lastFundKey(userId);
  try {
    if (Platform.OS === 'web') {
      return (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null) ?? '';
    }
    return (await SecureStore.getItemAsync(key)) ?? '';
  } catch {
    return '';
  }
}

async function saveLastFundId(userId: string, id: string): Promise<void> {
  const key = lastFundKey(userId);
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, id);
      return;
    }
    await SecureStore.setItemAsync(key, id);
  } catch { /* Non-fatal preference save failure. */ }
}

function syncLocalCacheForFund(client: QueryClient, fundId: string) {
  const root = `/funds/${fundId}`;
  const summaryData = cached<Summary>(root + '/summary');
  if (summaryData) client.setQueryData([root, 'summary'], summaryData);
  const recentData = cached<TransactionPage>(root + '/transactions');
  if (recentData) client.setQueryData([root, 'recent'], recentData);

  for (const query of client.getQueryCache().findAll({ queryKey: [root, 'monthly'] })) {
    const month = query.queryKey[2];
    if (typeof month !== 'string') continue;
    const monthlyData = cached<Monthly>(`${root}/reports/monthly?month=${month}`);
    if (monthlyData) client.setQueryData(query.queryKey, monthlyData);
  }

  for (const query of client.getQueryCache().findAll({ queryKey: [root, 'history'] })) {
    const [, , month, kind, accountFilter, categoryFilter, includeChildren] = query.queryKey as [string, string, string, string, string, string, boolean];
    const params = new URLSearchParams({ month });
    if (kind) params.set('kind', kind);
    if (accountFilter) params.set('accountId', accountFilter);
    if (categoryFilter) {
      params.set('categoryId', categoryFilter);
      if (includeChildren) params.set('includeChildren', 'true');
    }
    const firstPath = `${root}/transactions?${params}`;
    const firstPage = cached<TransactionPage>(firstPath);
    client.setQueryData<{ pages: TransactionPage[]; pageParams: string[] }>(query.queryKey, existing => {
      if (!existing) return firstPage ? { pages: [firstPage], pageParams: [''] } : existing;
      const pages = existing.pages.map((page, index) => {
        if (index === 0) return firstPage ?? withPendingOverlay(firstPath, page);
        const cursor = existing.pageParams[index];
        const paged = new URLSearchParams(params);
        if (cursor) paged.set('cursor', cursor);
        return withPendingOverlay(`${root}/transactions?${paged}`, page);
      });
      return { ...existing, pages };
    });
  }
}

export default function App() {
  const { palette } = useTheme();
  const [localReady, setLocalReady] = useState(false);
  useEffect(() => {
    void loadSavedTheme();
    void loadSavedTabBarStyle();
    void loadSavedReminder();
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      const active = state === 'active';
      focusManager.setFocused(active);
      if (active) void triggerSync();
    });
    const unsubscribeSync = onFundSynced(fundId => {
      void queryClient.invalidateQueries({ queryKey: [`/funds/${fundId}`] });
    });
    const onOnline = () => { void triggerSync(); };
    const interval = setInterval(() => {
      if (AppState.currentState === 'active' && getPendingMutations().some(item => item.status === 'pending')) {
        void triggerSync();
      }
    }, 30_000);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }
    return () => {
      clearInterval(interval);
      sub.remove();
      unsubscribeSync();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
    };
  }, []);
  useEffect(() => {
    void prepareOfflineData().catch(() => {}).finally(() => {
      setLocalReady(true);
      void triggerSync();
    });
  }, []);
  return <SafeAreaProvider><QueryClientProvider client={queryClient}>
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.paper }]}>
      <StatusBar style="dark" />
      {localReady ? <Session /> : <LaunchScreen label="Đang mở dữ liệu đã lưu…" delayMs={160} />}
    </SafeAreaView>
  </QueryClientProvider></SafeAreaProvider>;
}

function Session() {
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ['profile'],
    initialData: () => cached<Profile>('/auth/me'), initialDataUpdatedAt: 0,
    queryFn: async () => {
      try {
        const current = await api<Profile>('/auth/me');
        try { await enrollRefreshToken(); } catch { /* Offline startup may use cached profile before refresh enrollment. */ }
        return current;
      }
      catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await clearSession();
          return null;
        }
        throw error;
      }
    },
  });
  function setProfile(value: Profile | null) {
    client.removeQueries({ predicate: query => query.queryKey[0] !== 'profile' });
    client.setQueryData(['profile'], value);
  }
  if (profile.isPending) return <LaunchScreen label="Đang kiểm tra phiên…" delayMs={160} />;
  if (profile.isError) return <View style={styles.center}><ErrorNote error={message(profile.error)} />
    <Action label="Thử lại" onPress={() => void profile.refetch()} /></View>;
  if (!profile.data) return <SessionScreen onLogin={setProfile} />;
  return <Workspace profile={profile.data} onLogout={async () => {
    try { await logout(); }
    catch (error) { if (!(error instanceof ApiError && error.status === 401)) throw error; }
    await clearSession();
    setProfile(null);
  }} />;
}

function Workspace({ profile, onLogout }: { profile: Profile; onLogout: () => Promise<void> }) {
  const { palette, surface, darkSurface, pillSurface } = useTheme();
  const client = useQueryClient();
  const funds = useQuery({ queryKey: ['funds'], queryFn: () => api<Fund[]>('/funds'),
    initialData: () => cached<Fund[]>('/funds'), initialDataUpdatedAt: 0 });
  const update = useQuery({ queryKey: ['app-update'], queryFn: checkForUpdates,
    enabled: Platform.OS === 'android', staleTime: 60 * 60 * 1000 });
  const [fundId, setFundId] = useState('');
  const [savedFundId, setSavedFundId] = useState<string | null>(null);
  const [fundMenuOpen, setFundMenuOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [panel, setPanel] = useState<ModalState | null>(null);
  const [error, setError] = useState('');
  const [refreshingFunds, setRefreshingFunds] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const pendingAll = useSyncExternalStore(subscribePending, getPendingMutations, getPendingMutations);
  const fundRows = funds.data ?? [];
  const resolvedFundId = fundId && fundRows.some(row => row.id === fundId)
    ? fundId
    : savedFundId && fundRows.some(row => row.id === savedFundId)
      ? savedFundId
      : (savedFundId !== null ? (fundRows[0]?.id ?? '') : '');
  const fund = fundRows.find(row => row.id === resolvedFundId) ?? null;
  useEffect(() => {
    let active = true;
    void loadLastFundId(profile.id).then(id => {
      if (active) setSavedFundId(id);
    });
    return () => { active = false; };
  }, [profile.id]);
  useEffect(() => {
    if (resolvedFundId && resolvedFundId !== savedFundId) {
      void saveLastFundId(profile.id, resolvedFundId);
    }
  }, [profile.id, resolvedFundId, savedFundId]);
  useEffect(() => {
    if (!syncNotice) return;
    const timer = setTimeout(() => setSyncNotice(''), 2200);
    return () => clearTimeout(timer);
  }, [syncNotice]);
  async function syncNow() {
    setError('');
    try {
      if (pendingAll.some(item => item.status === 'failed')) {
        await retryFailedMutations();
      }
      await triggerSync();
      const tasks: Promise<unknown>[] = [client.invalidateQueries({ queryKey: ['funds'] })];
      if (fund) tasks.push(client.invalidateQueries({ queryKey: [`/funds/${fund.id}`] }));
      await Promise.all(tasks);
      setSyncNotice('Đã đồng bộ dữ liệu mới nhất');
    } catch (cause) {
      setError(message(cause));
    }
  }
  function select(id: string, next: Tab = 'overview') {
    setFundId(id);
    setSavedFundId(id);
    void saveLastFundId(profile.id, id);
    setTab(next);
    setFundMenuOpen(false);
    setPanel(null);
  }
  const initial = profile.displayName.trim().charAt(0).toUpperCase() || 'U';
  const header = <View style={styles.header}>
    {!fund ? (
      <View style={[styles.userPill, pillSurface]}>
        <View style={[styles.miniAvatar, { backgroundColor: palette.accent }]}><Text style={styles.miniAvatarText}>{initial}</Text></View>
        <Text numberOfLines={1} style={[styles.userPillText, { color: palette.ink }]}>{profile.displayName}</Text>
      </View>
    ) : tab === 'history' ? (
      <View style={styles.headerLeft}>
        <IconButton label="Quay lại" name="arrow-back" onPress={() => setTab('overview')} />
        <Text numberOfLines={1} style={[styles.headerTitle, { color: palette.ink }]}>Lịch sử</Text>
      </View>
    ) : tab === 'overview' ? (
      <MotionPressable style={[styles.fundPill, pillSurface]} accessibilityRole="button" accessibilityLabel="Chọn quỹ"
        onPress={() => setFundMenuOpen(open => !open)} scaleTo={0.96}>
        <View style={[styles.miniAvatar, { backgroundColor: palette.accent }]}><Text style={styles.miniAvatarText}>{initial}</Text></View>
        <Text numberOfLines={1} style={[styles.fundPillText, { color: palette.ink }]}>{fund.name}</Text>
        <Icon name={fundMenuOpen ? 'chevron-up' : 'chevron-down'} size={14} color={palette.ink} />
      </MotionPressable>
    ) : (
      <Text numberOfLines={1} style={[styles.headerTitle, { color: palette.ink }]}>
        {tab === 'accounts' ? 'Tài khoản' : tab === 'report' ? 'Báo cáo' : 'Khác'}
      </Text>
    )}
    <View style={styles.headerRight}>
      {fund && tab === 'overview' && (
        <IconButton label="Lịch sử" name="time-outline" onPress={() => setTab('history')} />
      )}
      {fund && tab !== 'overview' && (
        <MotionPressable style={[styles.fundPillCompact, pillSurface]} accessibilityRole="button" accessibilityLabel="Chọn quỹ"
          onPress={() => setFundMenuOpen(open => !open)} scaleTo={0.96}>
          <Text numberOfLines={1} style={[styles.fundPillText, { color: palette.ink }]}>{fund.name}</Text>
          <Icon name={fundMenuOpen ? 'chevron-up' : 'chevron-down'} size={13} color={palette.ink} />
        </MotionPressable>
      )}
      {fund && tab === 'settings' && (
        <IconButton label="Đăng xuất" name="log-out-outline" onPress={() => {
          if (pendingAll.length > 0) {
            setPanel({ type: 'confirmLogout' });
            return;
          }
          void onLogout().catch(cause => setError(message(cause)));
        }} />
      )}
    </View>
  </View>;

  return <View style={[styles.rootWrap, { backgroundColor: palette.paper }]}>
    <LiquidBackdrop />
    <View style={styles.shell}>
      {header}
      <ErrorNote error={error || (funds.error ? message(funds.error) : '')} />
      {funds.isPending || (savedFundId === null && fundRows.length > 0) ? <Loading label="Đang tải quỹ…" /> : fund ?
        <FundWorkspace key={fund.id} fund={fund} fundCount={fundRows.length} profile={profile} tab={tab} changeTab={next => { setFundMenuOpen(false); setTab(next); }}
          panel={panel} setPanel={setPanel}
          update={update.data} updatePending={update.isFetching} updateError={update.error ? message(update.error) : ''}
          checkUpdate={() => void update.refetch()} /> :
        <CatPawRefreshScrollView contentContainerStyle={styles.fundSelectBody}
          refreshing={refreshingFunds} onRefresh={() => {
            setRefreshingFunds(true);
            void funds.refetch().finally(() => setRefreshingFunds(false));
          }}>
          <FadeSlide offset={10}>
            <View style={styles.fundSelectIntro}>
              <Text accessibilityRole="header" style={styles.pageTitle}>Chọn quỹ để vào</Text>
              <Text style={styles.subtitle}>Chọn một quỹ bên dưới để xem số dư, báo cáo và ghi chép thu chi.</Text>
            </View>
          </FadeSlide>
          {funds.data && funds.data.length > 0 ? <View style={styles.fundCards}>
            {funds.data.map((row, index) => {
              const primary = index === 0;
              return <FadeSlide key={row.id} delay={index * 55} offset={14}>
                <MotionPressable accessibilityRole="button" accessibilityLabel={`Vào quỹ ${row.name}`}
                  onPress={() => select(row.id)} scaleTo={0.97}
                  style={[styles.fundCard, primary && styles.fundCardPrimary]}>
                  <View style={[styles.fundCardIcon, primary && styles.fundCardIconPrimary]}>
                    <Icon name="wallet-outline" size={24} color={primary ? colors.white : colors.ink} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.fundCardName, primary && { color: colors.white }]} numberOfLines={1}>{row.name}</Text>
                    <View style={[styles.fundRoleBadge, primary && styles.fundRoleBadgePrimary]}>
                      <Text style={[styles.fundRoleText, primary && { color: colors.white }]}>{roleLabel[row.role]}</Text>
                    </View>
                  </View>
                  {row.role === 'owner' && (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Đổi tên quỹ ${row.name}`}
                      hitSlop={8} onPress={event => { event.stopPropagation(); setPanel({ type: 'renameFund', fund: row }); }}
                      style={({ pressed }) => [styles.fundEditBtn, primary && styles.fundEditBtnPrimary, pressed && { opacity: 0.68 }]}>
                      <Icon name="create-outline" size={18} color={primary ? colors.white : colors.ink} />
                    </Pressable>
                  )}
                  <Icon name="chevron-forward" size={18} color={primary ? 'rgba(255,255,255,0.7)' : colors.muted} />
                </MotionPressable>
              </FadeSlide>;
            })}
          </View> : <FadeSlide delay={55}><Card><Empty title="Chưa có quỹ" detail="Tạo quỹ riêng hoặc tham gia quỹ của người thân." /></Card></FadeSlide>}
          <FadeSlide delay={Math.min((funds.data?.length ?? 1) * 55 + 50, 220)}>
            <View style={styles.fundSelectActions}>
              <Action label="Tạo quỹ mới" icon="add" tone={funds.data?.length ? 'light' : 'primary'} onPress={() => setPanel({ type: 'createFund' })} />
              <Action label="Nhập liên kết mời" icon="link-outline" tone="light" onPress={() => setPanel({ type: 'accept' })} />
            </View>
          </FadeSlide>
        </CatPawRefreshScrollView>}
      {fund && fundMenuOpen && <View style={styles.fundDropdownBackdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng chọn quỹ" style={StyleSheet.absoluteFill} onPress={() => setFundMenuOpen(false)} />
        <FadeSlide offset={-8} duration={140} style={[styles.fundDropdown, surface, tab !== 'overview' && styles.fundDropdownRight]}>
          <ScrollView style={styles.fundDropdownList} showsVerticalScrollIndicator={false}>
            {fundRows.map(row => {
              const active = row.id === fund.id;
              return <MotionPressable key={row.id} accessibilityRole="button" accessibilityState={{ selected: active }}
                onPress={() => select(row.id, tab)} scaleTo={0.98}
                style={[styles.fundDropdownItem, active && { backgroundColor: palette.light }]}>
                <View style={[styles.fundDropdownIcon, { backgroundColor: palette.light }, active && { backgroundColor: palette.accent }]}>
                  <Icon name="wallet-outline" size={16} color={active ? colors.white : palette.ink} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={[styles.fundDropdownName, { color: palette.ink }, active && { fontWeight: '700' }]}>{row.name}</Text>
                  <Text style={[styles.fundDropdownRole, { color: palette.muted }]}>{roleLabel[row.role]}</Text>
                </View>
                {active && <Icon name="checkmark" size={17} color={palette.accent} />}
              </MotionPressable>;
            })}
          </ScrollView>
          <View style={[styles.fundDropdownDivider, { backgroundColor: palette.hairline }]} />
          <MotionPressable accessibilityRole="button" accessibilityLabel="Quản lý quỹ"
            onPress={() => { setFundMenuOpen(false); setPanel({ type: 'manageFunds' }); }} scaleTo={0.98}
            style={styles.fundDropdownManage}>
            <Icon name="settings-outline" size={17} color={palette.accent} />
            <Text style={[styles.fundDropdownManageText, { color: palette.ink }]}>Quản lý quỹ</Text>
            <Icon name="chevron-forward" size={15} color={palette.muted} />
          </MotionPressable>
        </FadeSlide>
      </View>}
      {panel?.type === 'manageFunds' && <Sheet title="Quản lý quỹ" close={() => setPanel(null)}>
        <View style={styles.fundCards}>
          {fundRows.map(row => {
            const active = row.id === fund?.id;
            return <MotionPressable key={row.id} accessibilityRole="button" accessibilityLabel={`Chọn quỹ ${row.name}`}
              onPress={() => select(row.id)} scaleTo={0.98}
              style={[styles.fundCard, surface, active && darkSurface]}>
              <View style={[styles.fundCardIcon, { backgroundColor: palette.light }, active && styles.fundCardIconPrimary]}>
                <Icon name="wallet-outline" size={22} color={active ? colors.white : palette.accent} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.fundCardName, { color: palette.ink }, active && { color: colors.white }]} numberOfLines={1}>{row.name}</Text>
                <View style={styles.fundMetaRow}>
                  <View style={[styles.fundRoleBadge, { backgroundColor: palette.light }, active && styles.fundRoleBadgePrimary]}>
                    <Text style={[styles.fundRoleText, { color: palette.muted }, active && { color: colors.white }]}>{roleLabel[row.role]}</Text>
                  </View>
                  {active && <Text style={styles.fundActiveTag}>Đang chọn</Text>}
                </View>
              </View>
              {row.role === 'owner' && (
                <Pressable accessibilityRole="button" accessibilityLabel={`Đổi tên quỹ ${row.name}`}
                  hitSlop={8} onPress={event => { event.stopPropagation(); setPanel({ type: 'renameFund', fund: row, returnTo: 'manageFunds' }); }}
                  style={({ pressed }) => [styles.fundEditBtn, { backgroundColor: palette.light }, active && styles.fundEditBtnPrimary, pressed && { opacity: 0.68 }]}>
                  <Icon name="create-outline" size={18} color={active ? colors.white : palette.accent} />
                </Pressable>
              )}
              <Icon name="chevron-forward" size={18} color={active ? 'rgba(255,255,255,0.7)' : palette.muted} />
            </MotionPressable>;
          })}
        </View>
        <Action label="Tạo quỹ mới" icon="add" onPress={() => setPanel({ type: 'createFund', returnTo: 'manageFunds' })} />
        <Action label="Nhập liên kết mời" icon="link-outline" tone="light" onPress={() => setPanel({ type: 'accept', returnTo: 'manageFunds' })} />
      </Sheet>}
      {panel?.type === 'createFund' && <NewFundForm close={() => setPanel(panel.returnTo === 'manageFunds' ? { type: 'manageFunds' } : null)} saved={row => {
        client.setQueryData<Fund[]>(['funds'], existing => [...(existing ?? []), row]);
        select(row.id, 'settings');
        void client.invalidateQueries({ queryKey: ['funds'] });
      }} />}
      {panel?.type === 'renameFund' && <RenameFundForm fund={panel.fund} close={() => setPanel(panel.returnTo === 'manageFunds' ? { type: 'manageFunds' } : null)} saved={row => {
        client.setQueryData<Fund[]>(['funds'], existing =>
          existing?.map(item => item.id === row.id ? { ...item, name: row.name } : item) ?? [row]);
        setPanel(panel.returnTo === 'manageFunds' ? { type: 'manageFunds' } : null);
        setSyncNotice('Đã đổi tên quỹ');
        void client.invalidateQueries({ queryKey: ['funds'] });
      }} />}
      {panel?.type === 'accept' && <AcceptInvitation close={() => setPanel(panel.returnTo === 'manageFunds' ? { type: 'manageFunds' } : null)} accepted={row => {
        void client.invalidateQueries({ queryKey: ['funds'] }).then(() => select(row));
      }} />}
      {panel?.type === 'confirmLogout' && <Sheet title="Còn giao dịch chưa đồng bộ" close={() => setPanel(null)}>
        <Text style={styles.subtitle}>
          Hiện còn {pendingAll.length} giao dịch lưu trên máy chưa đẩy lên hệ thống. Nếu đăng xuất ngay, các giao dịch này sẽ bị xóa khỏi thiết bị.
        </Text>
        <Action label="Đồng bộ ngay" icon="refresh-outline" onPress={() => { setPanel(null); void syncNow(); }} />
        <Action label="Vẫn đăng xuất" tone="danger" icon="log-out-outline" onPress={() => {
          setPanel(null);
          void onLogout().catch(cause => setError(message(cause)));
        }} />
        <Action label="Hủy" tone="light" onPress={() => setPanel(null)} />
      </Sheet>}
      <Toast message={syncNotice} />
    </View>
  </View>;
}

function FundWorkspace({ fund, fundCount, profile, tab, changeTab, panel, setPanel, update, updatePending, updateError, checkUpdate }: {
  fund: Fund; fundCount: number; profile: Profile; tab: Tab; changeTab: (next: Tab) => void; panel: ModalState | null; setPanel: (next: ModalState | null) => void;
  update?: UpdateCheck; updatePending: boolean; updateError: string; checkUpdate: () => void;
}) {
  const { palette } = useTheme();
  const client = useQueryClient();
  const root = `/funds/${fund.id}`;
  const [month, setMonth] = useState(today().slice(0, 7));
  const [kind, setKind] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [categoryIncludeChildren, setCategoryIncludeChildren] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [amountBand, setAmountBand] = useState<AmountBand>('all');
  const [historyViewMode, setHistoryViewMode] = useState<HistoryViewMode>('list');
  const [selectedDay, setSelectedDay] = useState('');
  const [toast, setToast] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [visited, setVisited] = useState<Record<Tab, boolean>>({
    overview: true, accounts: false, report: false, history: false, settings: false,
  });
  useEffect(() => {
    void loadFundBudget(fund.id);
  }, [fund.id]);
  useEffect(() => {
    setSelectedDay('');
  }, [month]);
  useEffect(() => {
    setVisited(prev => (prev[tab] ? prev : { ...prev, [tab]: true }));
  }, [tab]);
  const owner = fund.role === 'owner';
  const canRecord = fund.role !== 'viewer';
  function notify(text: string) {
    setToast(text);
  }
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(timer);
  }, [toast]);
  const accounts = useQuery({ queryKey: [root, 'accounts'], queryFn: () => api<Account[]>(root + '/accounts'),
    initialData: () => cached<Account[]>(root + '/accounts'), initialDataUpdatedAt: 0 });
  const categories = useQuery({ queryKey: [root, 'categories'], queryFn: () => api<Category[]>(root + '/categories'),
    initialData: () => cached<Category[]>(root + '/categories'), initialDataUpdatedAt: 0 });
  const summary = useQuery({ queryKey: [root, 'summary'], queryFn: () => api<Summary>(root + '/summary'),
    initialData: () => cached<Summary>(root + '/summary'), initialDataUpdatedAt: 0,
    enabled: tab === 'overview' || tab === 'accounts' || tab === 'report' });
  const monthly = useQuery({ queryKey: [root, 'monthly', month],
    queryFn: () => api<Monthly>(root + '/reports/monthly?month=' + month),
    initialData: () => cached<Monthly>(root + '/reports/monthly?month=' + month), initialDataUpdatedAt: 0,
    enabled: tab === 'overview' || tab === 'report' });
  const trendMonths = Array.from({ length: 5 }, (_, index) => shiftMonth(month, index - 5));
  const previousMonths = useQueries({ queries: trendMonths.map(trendMonth => ({
    queryKey: [root, 'monthly', trendMonth],
    queryFn: () => api<Monthly>(root + '/reports/monthly?month=' + trendMonth),
    initialData: () => cached<Monthly>(root + '/reports/monthly?month=' + trendMonth),
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60 * 1000,
    enabled: tab === 'report',
  })) });
  const recent = useQuery({ queryKey: [root, 'recent'],
    queryFn: () => api<TransactionPage>(root + '/transactions'),
    initialData: () => cached<TransactionPage>(root + '/transactions'), initialDataUpdatedAt: 0,
    enabled: tab === 'overview' || panel?.type === 'entry' });
  const recurring = useQuery({ queryKey: [root, 'recurring'],
    queryFn: () => api<Recurring[]>(root + '/reports/recurring'),
    initialData: () => cached<Recurring[]>(root + '/reports/recurring'), initialDataUpdatedAt: 0,
    enabled: tab === 'report' });
  const history = useInfiniteQuery({
    queryKey: [root, 'history', month, kind, accountFilter, categoryFilter, categoryIncludeChildren], initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ month });
      if (kind) query.set('kind', kind);
      if (accountFilter) query.set('accountId', accountFilter);
      if (categoryFilter) {
        query.set('categoryId', categoryFilter);
        if (categoryIncludeChildren) query.set('includeChildren', 'true');
      }
      if (pageParam) query.set('cursor', pageParam);
      return api<TransactionPage>(`${root}/transactions?${query}`);
    },
    getNextPageParam: page => page.nextCursor ?? undefined, enabled: tab === 'history',
    initialData: () => {
      const query = new URLSearchParams({ month });
      if (kind) query.set('kind', kind);
      if (accountFilter) query.set('accountId', accountFilter);
      if (categoryFilter) {
        query.set('categoryId', categoryFilter);
        if (categoryIncludeChildren) query.set('includeChildren', 'true');
      }
      const page = cached<TransactionPage>(`${root}/transactions?${query}`);
      return page ? { pages: [page], pageParams: [''] } : undefined;
    }, initialDataUpdatedAt: 0,
  });
  const members = useQuery({ queryKey: [root, 'members'], queryFn: () => api<Member[]>(root + '/members'),
    initialData: () => cached<Member[]>(root + '/members'), initialDataUpdatedAt: 0, enabled: tab === 'settings' && owner });
  const invitations = useQuery({ queryKey: [root, 'invitations'],
    queryFn: () => api<Invitation[]>(root + '/invitations'),
    initialData: () => cached<Invitation[]>(root + '/invitations'), initialDataUpdatedAt: 0,
    enabled: tab === 'settings' && owner });
  const accountRows = accounts.data ?? [];
  const categoryRows = categories.data ?? [];
  const activeAccount = accountRows.some(row => !row.archivedAt);
  useEffect(() => {
    syncHomeWidget({
      fundName: fund.name,
      month,
      summary: summary.data,
      monthly: monthly.data,
      categories: categoryRows,
      palette,
    });
  }, [categoryRows, fund.name, month, monthly.data, palette, summary.data]);

  const scanningReceiptRef = useRef(false);
  const runReceiptScanRef = useRef<() => Promise<void>>(async () => {});
  runReceiptScanRef.current = async () => {
    if (!canRecord || !activeAccount) {
      notify('Quỹ hiện tại chưa có nguồn tiền hoạt động để ghi giao dịch.');
      return;
    }
    if (!isReceiptOcrSupported()) {
      notify('Tính năng quét biên lai offline hỗ trợ trên app Android.');
      return;
    }
    if (scanningReceiptRef.current) return;
    scanningReceiptRef.current = true;
    try {
      const picked = await pickReceiptImage();
      if (!picked) return;
      const { templates, activeId } = await loadReceiptTemplates();
      const activeTemplate = templates.find(t => t.id === activeId) ?? templates[0] ?? null;
      const res = await scanReceiptImage(picked.uri, activeTemplate);
      const sourceLabel = res.usedTemplate && res.templateName
        ? `Đã quét theo mẫu ${res.templateName}`
        : 'Đã tự động quét biên lai';
      setPanel({
        type: 'entry',
        prefill: {
          amount: res.amount,
          note: res.note,
          kind: 'expense',
          sourceLabel,
        },
      });
      if (!res.amount && !res.note) {
        notify('Chưa đọc rõ số tiền — vào Khác → Quét biên lai để khoanh vùng chuẩn hơn.');
      }
    } catch (cause) {
      notify(message(cause));
    } finally {
      scanningReceiptRef.current = false;
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const checkPending = () => {
      void consumePendingWidgetAction().then(action => {
        if (action === 'scan_receipt') void runReceiptScanRef.current();
      });
    };
    checkPending();
    const unsubEvent = subscribeWidgetAction(action => {
      if (action === 'scan_receipt') {
        void consumePendingWidgetAction();
        void runReceiptScanRef.current();
      }
    });
    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') checkPending();
    });
    return () => {
      unsubEvent();
      appSub.remove();
    };
  }, []);
  const pendingAll = useSyncExternalStore(subscribePending, getPendingMutations, getPendingMutations);
  const fundPending = pendingAll.filter(item => item.fundId === fund.id);
  const syncingCount = fundPending.filter(item => item.status === 'syncing').length;
  const waitingCount = fundPending.filter(item => item.status === 'pending').length;
  const failedCount = fundPending.filter(item => item.status === 'failed').length;
  useEffect(() => {
    syncLocalCacheForFund(client, fund.id);
  }, [client, fund.id, pendingAll]);
  const close = () => setPanel(null);
  const invalidate = () => client.invalidateQueries({ queryKey: [root] });
  const saved = (feedback?: string) => { close(); void invalidate(); if (feedback) notify(feedback); };
  const savedLocal = (feedback?: string) => { close(); syncLocalCacheForFund(client, fund.id); if (feedback) notify(feedback); };
  const error = accounts.error || categories.error || ((tab === 'overview' || tab === 'accounts' || tab === 'report') && summary.error) || (tab === 'overview' && recent.error) ||
    ((tab === 'overview' || tab === 'report') && monthly.error) || (tab === 'report' && recurring.error) ||
    (tab === 'history' && history.error) || (tab === 'settings' && owner && (members.error || invitations.error));
  const basePending = accounts.isPending || categories.isPending;
  const overviewPending = basePending || summary.isPending || monthly.isPending || recent.isPending;
  const accountsPending = basePending || summary.isPending;
  const reportPending = basePending || summary.isPending || monthly.isPending || recurring.isPending;
  const historyPending = basePending || history.isPending;
  const settingsPending = basePending || (owner && (members.isPending || invitations.isPending));
  const refresh = async () => {
    setRefreshing(true);
    try {
      await triggerSync();
      await Promise.all([invalidate(), client.invalidateQueries({ queryKey: ['funds'] })]);
    }
    finally { setRefreshing(false); }
  };

  const sharedStatus = <>
    <ErrorNote error={error ? message(error) : ''} />
    {(failedCount > 0 || syncingCount > 0 || waitingCount > 0) && (
      <View style={[styles.syncBanner, failedCount > 0 && styles.syncBannerError]}>
        {syncingCount > 0 && failedCount === 0
          ? <ActivityIndicator size="small" color={colors.green} />
          : <Icon name={failedCount > 0 ? 'alert-circle-outline' : 'cloud-upload-outline'} size={18}
              color={failedCount > 0 ? colors.danger : colors.green} />}
        <Text style={[styles.syncBannerText, failedCount > 0 && { color: colors.danger }]}>
          {failedCount > 0
            ? `${failedCount} giao dịch đồng bộ lỗi`
            : syncingCount > 0
              ? `Đang đồng bộ ${syncingCount + waitingCount} giao dịch…`
              : `${waitingCount} giao dịch lưu máy · Chờ đồng bộ`}
        </Text>
        {failedCount > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => void retryFailedMutations()} style={styles.syncBannerAction}>
            <Text style={[styles.syncBannerActionText, { color: colors.danger }]}>Thử lại</Text>
          </Pressable>
        ) : syncingCount === 0 ? (
          <Pressable accessibilityRole="button" onPress={() => void triggerSync()} style={styles.syncBannerAction}>
            <Text style={styles.syncBannerActionText}>Đồng bộ</Text>
          </Pressable>
        ) : null}
      </View>
    )}
    {error && <Action tone="light" label="Tải lại dữ liệu" onPress={() => void refresh()} />}
  </>;

  const loadedHistoryRows = history.data?.pages.flatMap(page => page.items) ?? [];
  const filteredHistoryRows = filterTransactions(loadedHistoryRows, {
    query: searchQuery, amountBand, selectedDay, accounts: accountRows, categories: categoryRows,
  });

  async function fetchAllMonthTransactions(): Promise<Transaction[]> {
    const collected: Transaction[] = [];
    let cursor = '';
    try {
      for (let pageIndex = 0; pageIndex < 20; pageIndex++) {
        const query = new URLSearchParams({ month });
        if (cursor) query.set('cursor', cursor);
        const page = await api<TransactionPage>(`${root}/transactions?${query}`);
        collected.push(...page.items);
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      return collected;
    } catch {
      const fallback = cached<TransactionPage>(`${root}/transactions?${new URLSearchParams({ month })}`);
      return fallback?.items ?? loadedHistoryRows;
    }
  }

  return <>
    <TabPane active={tab === 'overview'} mounted={tab === 'overview' || visited.overview}>
      <CatPawRefreshScrollView contentContainerStyle={styles.content} refreshing={refreshing} onRefresh={() => void refresh()}>
        {sharedStatus}
        {overviewPending ? <Loading label="Đang tải dữ liệu…" /> : <View style={styles.tabStage}>
          <DailyReminderBanner
            recent={recent.data?.items ?? []}
            onRecord={canRecord && activeAccount ? () => setPanel({ type: 'entry' }) : undefined} />
          <Overview summary={summary.data} monthly={monthly.data} recent={recent.data?.items.slice(0, 4) ?? []}
            accounts={accountRows} categories={categoryRows} goHistory={() => changeTab('history')}
            selectTransaction={canRecord ? row => setPanel({ type: 'transaction', row }) : undefined}
            addAccount={owner ? () => setPanel({ type: 'resource', item: { type: 'account' } }) : undefined}
            goAccounts={() => changeTab('accounts')} />
          <BudgetOverviewCard fundId={fund.id} monthly={monthly.data} categories={categoryRows}
            onEdit={() => setPanel({ type: 'budget' })} />
        </View>}
      </CatPawRefreshScrollView>
    </TabPane>
    <TabPane active={tab === 'accounts'} mounted={tab === 'accounts' || visited.accounts}>
      <CatPawRefreshScrollView contentContainerStyle={styles.content} refreshing={refreshing} onRefresh={() => void refresh()}>
        {sharedStatus}
        {accountsPending ? <Loading label="Đang tải dữ liệu…" /> : <View style={styles.tabStage}>
          <AccountsView summary={summary.data} fund={fund}
            addAccount={owner ? () => setPanel({ type: 'resource', item: { type: 'account' } }) : undefined}
            editAccount={owner ? row => setPanel({ type: 'resource', item: { type: 'account', row } }) : undefined}
            accounts={accountRows} />
        </View>}
      </CatPawRefreshScrollView>
    </TabPane>
    <TabPane active={tab === 'history'} mounted={tab === 'history' || visited.history}>
      <CatPawRefreshScrollView contentContainerStyle={styles.content} refreshing={refreshing} onRefresh={() => void refresh()}>
        <MonthControl month={month} change={setMonth} />
        {sharedStatus}
        {historyPending ? <Loading label="Đang tải dữ liệu…" /> : <View style={styles.tabStage}>
          <HistorySearchBar
            query={searchQuery} onQueryChange={setSearchQuery}
            amountBand={amountBand} onAmountBandChange={setAmountBand}
            viewMode={historyViewMode} onViewModeChange={setHistoryViewMode}
            selectedDay={selectedDay} onClearDay={() => setSelectedDay('')}
            matchedRows={filteredHistoryRows} totalLoaded={loadedHistoryRows.length} />
          <Options label="Loại giao dịch" value={kind} onChange={value => { setKind(value); if (value === 'transfer') { setCategoryFilter(''); setCategoryIncludeChildren(false); } }} options={[
            { value: '', label: 'Tất cả' }, { value: 'expense', label: 'Chi' }, { value: 'income', label: 'Thu' }, { value: 'transfer', label: 'Chuyển' },
          ]} />
          {accountRows.length > 1 && <Options label="Nguồn tiền" value={accountFilter} onChange={setAccountFilter} options={[
            { value: '', label: 'Tất cả nguồn' }, ...accountRows.filter(row => !row.archivedAt).map(row => ({ value: row.id, label: row.name })),
          ]} />}
          {Boolean(categoryFilter) && <View style={styles.activeFilter}>
            <Text style={styles.activeFilterText}>
              Danh mục: {categoryRows.find(row => row.id === categoryFilter)?.name ?? 'Đang lọc'}{categoryIncludeChildren ? ' (gồm mục con)' : ''}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Bỏ lọc danh mục" onPress={() => { setCategoryFilter(''); setCategoryIncludeChildren(false); }} style={styles.clearFilter}>
              <Icon name="close-circle" size={18} color={colors.green} />
            </Pressable>
          </View>}
          {historyViewMode === 'calendar' && (
            <ExpenseCalendarCard month={month} rows={loadedHistoryRows}
              selectedDay={selectedDay} onSelectDay={setSelectedDay} />
          )}
          <HistoryCard title={selectedDay ? `Giao dịch ngày ${selectedDay.split('-').reverse().join('/')}` : 'Lịch sử'}
            grouped rows={filteredHistoryRows}
            accounts={accountRows} categories={categoryRows}
            select={canRecord ? row => setPanel({ type: 'transaction', row }) : undefined}
            end={history.hasNextPage && <Action label="Tải thêm" tone="light" loading={history.isFetchingNextPage}
              onPress={() => void history.fetchNextPage()} />} />
        </View>}
      </CatPawRefreshScrollView>
    </TabPane>
    <TabPane active={tab === 'report'} mounted={tab === 'report' || visited.report}>
      <CatPawRefreshScrollView contentContainerStyle={styles.content} refreshing={refreshing} onRefresh={() => void refresh()}>
        {sharedStatus}
        {reportPending ? <Loading label="Đang tải dữ liệu…" /> : <View style={styles.tabStage}>
          <Report monthly={monthly.data} summary={summary.data} categories={categoryRows} recurring={recurring.data ?? []}
            trend={[...trendMonths.map((trendMonth, index) => ({ month: trendMonth, data: previousMonths[index].data })),
              { month, data: monthly.data }]}
            monthControl={<MonthControl month={month} change={setMonth} />}
            goAccounts={() => changeTab('accounts')}
            selectMonth={setMonth}
            selectCategory={(id, includeChildren) => {
              if (!id) return;
              setKind('expense');
              setAccountFilter('');
              setCategoryFilter(id);
              setCategoryIncludeChildren(Boolean(includeChildren));
              changeTab('history');
            }}
            reuse={canRecord && activeAccount ? template => setPanel({ type: 'entry', template }) : undefined} />
          <ExportReportCard
            fundName={fund.name} month={month} monthly={monthly.data} totalBalance={summary.data?.totalBalance}
            fetchMonthRows={fetchAllMonthTransactions} accounts={accountRows} categories={categoryRows}
            onOpenCalendar={() => { setHistoryViewMode('calendar'); changeTab('history'); }}
            notify={notify} />
        </View>}
      </CatPawRefreshScrollView>
    </TabPane>
    <TabPane active={tab === 'settings'} mounted={tab === 'settings' || visited.settings}>
      <CatPawRefreshScrollView contentContainerStyle={styles.content} refreshing={refreshing} onRefresh={() => void refresh()}>
        {sharedStatus}
        {settingsPending ? <Loading label="Đang tải dữ liệu…" /> : <View style={styles.tabStage}>
          <Card><View style={styles.profileRow}><View style={styles.avatar}><Text style={styles.avatarText}>{profile.displayName.trim().charAt(0).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}><Text style={styles.profileName}>{profile.displayName}</Text><Text style={styles.subtitle}>@{profile.username} · {roleLabel[fund.role]}</Text></View></View>
            <Text style={styles.subtitle}>Quỹ đang xem: {fund.name}</Text></Card>
          {Platform.OS === 'android' && <UpdateCard result={update} pending={updatePending} error={updateError} check={checkUpdate} />}
          <Card><SectionTitle>Thường dùng</SectionTitle><View style={styles.quickLinks}>
            <MotionPressable accessibilityRole="button" onPress={() => { setHistoryViewMode('list'); changeTab('history'); }} style={styles.quickLink} scaleTo={0.95}><Icon name="time-outline" size={24} /><Text style={styles.quickLabel}>Lịch sử</Text></MotionPressable>
            <MotionPressable accessibilityRole="button" onPress={() => { setHistoryViewMode('calendar'); changeTab('history'); }} style={styles.quickLink} scaleTo={0.95}><Icon name="calendar-outline" size={24} /><Text style={styles.quickLabel}>Lịch chi</Text></MotionPressable>
            <MotionPressable accessibilityRole="button" onPress={() => setPanel({ type: 'budget' })} style={styles.quickLink} scaleTo={0.95}><Icon name="speedometer-outline" size={24} /><Text style={styles.quickLabel}>Hạn mức</Text></MotionPressable>
            <MotionPressable accessibilityRole="button" onPress={() => changeTab('report')} style={styles.quickLink} scaleTo={0.95}><Icon name="pie-chart-outline" size={24} /><Text style={styles.quickLabel}>Báo cáo</Text></MotionPressable>
          </View></Card>
          <ReminderSettingsCard notify={notify} />
          {Platform.OS === 'android' && <Card>
            <View style={styles.updateTitle}>
              <View style={[styles.updateIcon, { backgroundColor: palette.light }]}>
                <Icon name="albums-outline" size={20} color={palette.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <SectionTitle>Widget màn hình chính</SectionTitle>
                <Text style={styles.subtitle}>Xem tổng tiền đang có, đã tiêu tháng này và biểu đồ danh mục ngay ngoài màn hình.</Text>
              </View>
            </View>
            <Action label="Ghim Widget ra màn hình chính" icon="add-circle-outline" tone="primary" onPress={() => {
              syncHomeWidget({ fundName: fund.name, month, summary: summary.data, monthly: monthly.data, categories: categoryRows, palette });
              void requestPinHomeWidget().then(result => {
                if (result === 'pinned') {
                  notify('Đã gửi yêu cầu ghim! Nếu máy Xiaomi chưa hiện hộp thoại, bấm "Cấp quyền ghim" bên dưới hoặc giữ màn hình chính → Tiện ích.');
                } else {
                  notify('Giữ màn hình chính → Tiện ích (Widget) → chọn "Chi tiêu · Tổng quan"');
                }
              });
            }} />
            <Action label="Cấp quyền ghim (Xiaomi / Android)" icon="shield-checkmark-outline" tone="light" onPress={() => {
              void openWidgetPermissionSettings();
            }} />
          </Card>}
          {Platform.OS === 'android' && canRecord && <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.updateIcon, { backgroundColor: palette.light }]}>
                <Icon name="scan-outline" size={20} color={palette.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <SectionTitle>Quét biên lai chuyển khoản</SectionTitle>
                <Text style={styles.subtitle}>Khoanh sẵn vùng Số tiền & Nội dung 1 lần. Từ lần sau bấm trên Widget sẽ tự điền thẳng vào màn Ghi tiền.</Text>
              </View>
            </View>
            <Action label="Quét ảnh biên lai ngay" icon="camera-outline" tone="primary" onPress={() => {
              void runReceiptScanRef.current();
            }} />
            <Action label="Cấu hình khung khoanh vùng" icon="crop-outline" tone="light" onPress={() => {
              setPanel({ type: 'receiptTemplates' });
            }} />
          </Card>}
          <FundSettings fund={fund} fundCount={fundCount} accounts={accountRows} categories={categoryRows}
            members={members.data ?? []} invitations={invitations.data ?? []}
            editAccount={row => setPanel({ type: 'resource', item: { type: 'account', row } })}
            manageCategories={() => setPanel({ type: 'categories' })}
            manageFunds={() => setPanel({ type: 'manageFunds' })}
            invite={() => setPanel({ type: 'invite' })} manageMember={row => setPanel({ type: 'member', row })}
            revokeInvitation={row => setPanel({ type: 'revokeInvite', row })} />
        </View>}
      </CatPawRefreshScrollView>
    </TabPane>
    {canRecord && panel?.type === 'entry' && <TransactionForm fund={fund} accounts={accountRows} categories={categoryRows} recent={recent.data?.items}
      previous={panel.transaction} template={panel.template} prefill={panel.prefill} close={close}
      saved={() => savedLocal(panel.transaction ? 'Đã cập nhật giao dịch' : 'Đã lưu giao dịch')}
      categoryCreated={row => {
        client.setQueryData<Category[]>([root, 'categories'], existing =>
          existing ? (existing.some(item => item.id === row.id) ? existing : [...existing, row]) : [row]);
        void client.invalidateQueries({ queryKey: [root, 'categories'] });
        notify(`Đã thêm danh mục "${row.name}"`);
      }} />}
    <BottomTabBar tab={tab} entryActive={canRecord && panel?.type === 'entry'}
      changeTab={next => {
        if (panel?.type === 'entry') setPanel(null);
        changeTab(next);
      }}
      canRecord={canRecord && activeAccount}
      hasUpdate={update?.status === 'update'}
      openEntry={() => {
        if (panel?.type !== 'entry' || panel.transaction || panel.template) setPanel({ type: 'entry' });
      }} />
    {owner && panel?.type === 'categories' && <Sheet title="Quản lý danh mục" close={close}>
      <CategoryManager categories={categoryRows}
        editCategory={row => setPanel({ type: 'resource', item: { type: 'category', row }, returnTo: 'categories' })} />
    </Sheet>}
    {owner && panel?.type === 'resource' && <ResourceForm fund={fund} item={panel.item} categories={categoryRows}
      close={() => setPanel(panel.returnTo === 'categories' ? { type: 'categories' } : null)}
      saved={() => {
        const backToCategories = panel.returnTo === 'categories';
        const feedback = panel.item.type === 'account' ? 'Đã lưu nguồn tiền' : 'Đã lưu danh mục';
        setPanel(backToCategories ? { type: 'categories' } : null);
        void invalidate();
        notify(feedback);
      }} />}
    {owner && panel?.type === 'invite' && <InviteForm fund={fund} close={close} saved={() => void invalidate()}
      share={async url => { await Share.share({ message: url }); }} />}
    {panel?.type === 'budget' && <BudgetSheet fundId={fund.id} categories={categoryRows} close={close}
      saved={msg => { setPanel(null); notify(msg); }} />}
    {panel?.type === 'receiptTemplates' && <ReceiptTemplateManagerSheet close={close}
      onSaved={msg => notify(msg)} />}
    {canRecord && panel?.type === 'transaction' && <TransactionActions fund={fund} row={panel.row} saved={msg => savedLocal(msg ?? 'Đã xóa giao dịch')} close={close}
      edit={() => setPanel({ type: 'entry', transaction: panel.row })} />}
    {owner && panel?.type === 'member' && <MemberActions root={root} row={panel.row} close={close} saved={() => saved('Đã cập nhật thành viên')} />}
    {owner && panel?.type === 'revokeInvite' && <ConfirmAction title="Thu hồi lời mời" detail={`Thu hồi lời mời của @${panel.row.username}?`}
      action={() => api(`${root}/invitations/${panel.row.id}`, 'DELETE')} close={close} saved={() => saved('Đã thu hồi lời mời')} />}
    <Toast message={toast} />
  </>;
}

function Loading({ label }: { label: string }) {
  return <View style={styles.loader}><ActivityIndicator color={colors.green} /><Text style={styles.subtitle}>{label}</Text></View>;
}

function UpdateCard({ result, pending, error, check }: {
  result?: UpdateCheck; pending: boolean; error: string; check: () => void;
}) {
  const [openError, setOpenError] = useState('');
  const install = useSyncExternalStore(subscribeInstall, getInstallState, getInstallState);
  const activeInstall = install.version === result?.latestVersion ? install : null;
  const version = result?.installedVersion ?? Application.nativeApplicationVersion ?? '—';
  const detail = result?.status === 'update' ? `Có bản ${result.latestVersion} mới hơn bản đang cài.`
    : result?.status === 'current' ? 'Bạn đang dùng phiên bản mới nhất.'
      : result?.status === 'ahead' ? 'Bản đang cài mới hơn bản phát hành trên GitHub.'
        : result?.status === 'no-release' ? 'Chưa có bản phát hành trên GitHub.'
          : result?.status === 'no-apk' ? `Bản ${result.latestVersion} chưa đính kèm file APK.`
            : result?.status === 'invalid-tag' ? 'Tag bản phát hành cần có dạng v1.0.3.'
              : pending ? 'Đang kiểm tra GitHub Releases…' : 'Nhấn kiểm tra để xem bản phát hành mới nhất.';
  function open(url: string) {
    setOpenError('');
    void Linking.openURL(url).catch(cause => setOpenError(message(cause)));
  }
  return <Card><View style={styles.updateTitle}><View style={styles.updateIcon}><Icon name="cloud-download-outline" size={21} /></View>
    <View style={{ flex: 1 }}><SectionTitle>Cập nhật</SectionTitle><Text style={styles.subtitle}>Bản đang cài: {version}</Text></View>
    {result?.status === 'update' && <View style={styles.newBadge}><Text style={styles.newBadgeText}>Mới</Text></View>}</View>
    <Text style={styles.updateDetail}>{detail}</Text>
    <ErrorNote error={error || openError || activeInstall?.error} />
    {result?.apkUrl && result.status === 'update' && <>
      <Text style={styles.subtitle}>App tải APK rồi mở trình cài đặt Android. Xác nhận Cài đặt và nhấn Mở khi hoàn tất.</Text>
      {activeInstall?.phase === 'downloading' && <View style={styles.updateProgressTrack}>
        <View style={[styles.updateProgressFill, { width: `${activeInstall.percent ?? 3}%` }]} /></View>}
      {activeInstall?.phase === 'downloading' && <Text style={styles.subtitle}>Đang tải {activeInstall.percent === null ? 'APK…' : `${activeInstall.percent}%`}</Text>}
      {activeInstall?.phase === 'opening' && <Text style={styles.subtitle}>Đang mở trình cài đặt…</Text>}
      {activeInstall?.phase === 'ready'
        ? <Action label="Mở cài đặt APK" icon="open-outline" onPress={() => void openInstaller()} />
        : <Action label="Cập nhật" icon="download-outline" loading={activeInstall?.phase === 'downloading' || activeInstall?.phase === 'opening'}
          onPress={() => void downloadAndInstall(result)} />}
      {activeInstall?.phase === 'ready' && activeInstall.error && <Action label="Cho phép cài APK" tone="light" icon="settings-outline"
        onPress={() => void openInstallPermissionSettings().catch(cause => setOpenError(message(cause)))} />}
    </>}
    {result?.status === 'no-apk' && result.releaseUrl && <Action label="Xem bản phát hành" tone="light" icon="open-outline" onPress={() => open(result.releaseUrl!)} />}
    <Action label={pending ? 'Đang kiểm tra…' : 'Kiểm tra lại'} tone="light" icon="refresh-outline" loading={pending} onPress={check} />
  </Card>;
}

function AcceptInvitation({ close, accepted }: { close: () => void; accepted: (fundId: string) => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function accept() {
    const token = value.trim().split('#').at(-1) ?? '';
    if (!/^[a-f0-9]{64}$/i.test(token)) { setError('Dán đầy đủ liên kết hoặc mã mời.'); return; }
    setBusy(true);
    setError('');
    try { accepted((await api<{ fundId: string }>('/invitations/accept', 'POST', { token: token.toUpperCase() })).fundId); }
    catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title="Tham gia quỹ" close={close} busy={busy}>
    <Field label="Liên kết hoặc mã mời" value={value} onChangeText={setValue} autoCapitalize="none" autoCorrect={false} />
    <ErrorNote error={error} /><Action label="Chấp nhận lời mời" disabled={!value.trim()} loading={busy} onPress={() => void accept()} />
  </Sheet>;
}

function TransactionActions({ fund, row, close, saved, edit }: {
  fund: Fund; row: Transaction; close: () => void; saved: (feedback?: string) => void; edit: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (confirm) return <ConfirmAction title="Xóa giao dịch" detail={`Xóa giao dịch ${formatMoney(row.amount)} khỏi số dư và báo cáo?`}
    action={() => deleteTransactionLocal(fund.id, row)} close={close} saved={() => saved('Đã xóa giao dịch')} />;
  return <Sheet title="Giao dịch" close={close} busy={busy}>
    <Card>
      <SectionTitle>{formatMoney(row.amount)}</SectionTitle>
      {row.note ? <Text style={styles.subtitle}>{row.note}</Text> : null}
      {row.syncStatus === 'pending' && <Text style={[styles.subtitle, { color: colors.green }]}>Đã lưu trên máy · Đang chờ đồng bộ</Text>}
    </Card>
    {row.syncStatus === 'failed' && <>
      <ErrorNote error={row.syncError ?? 'Không thể đồng bộ giao dịch này với máy chủ.'} />
      <Action label="Thử đồng bộ lại" icon="refresh-outline" loading={busy} onPress={() => {
        setBusy(true);
        void retryFailedMutations(row.id).finally(() => { setBusy(false); saved('Đang đồng bộ lại…'); });
      }} />
      <Action label="Bỏ thao tác lỗi" icon="close-circle-outline" tone="light" disabled={busy} onPress={() => {
        setBusy(true);
        void discardFailedMutation(row.id).finally(() => { setBusy(false); saved('Đã bỏ thao tác lỗi'); });
      }} />
    </>}
    <Action label="Sửa giao dịch" icon="create-outline" disabled={busy} onPress={edit} />
    <Action label="Xóa giao dịch" icon="trash-outline" tone="danger" disabled={busy} onPress={() => setConfirm(true)} />
  </Sheet>;
}

function MemberActions({ root, row, close, saved }: { root: string; row: Member; close: () => void; saved: () => void }) {
  const [role, setRole] = useState<string>(row.role);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `${root}/members/${row.userId}`;
  async function save() {
    setBusy(true);
    try { await api(path, 'PATCH', { role }); saved(); }
    catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  if (confirm) return <ConfirmAction title="Thu hồi quyền" detail={`Thu hồi quyền của ${row.displayName}?`}
    action={() => api(path, 'DELETE')} close={close} saved={saved} />;
  return <Sheet title={row.displayName} close={close} busy={busy}>
    <Options label="Quyền thành viên" value={role} onChange={setRole} options={memberRoles} />
    <ErrorNote error={error} />
    <Action label="Lưu quyền" disabled={role === row.role} loading={busy} onPress={() => void save()} />
    <Action label="Thu hồi quyền" tone="danger" disabled={busy} onPress={() => setConfirm(true)} />
  </Sheet>;
}

function ConfirmAction({ title, detail, action, close, saved }: {
  title: string; detail: string; action: () => Promise<unknown>; close: () => void; saved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    setBusy(true);
    try { await action(); saved(); }
    catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title={title} close={close} busy={busy}>
    <Text style={styles.subtitle}>{detail}</Text><ErrorNote error={error} />
    <Action label={title} tone="danger" loading={busy} onPress={() => void confirm()} />
    <Action label="Hủy" tone="light" disabled={busy} onPress={close} />
  </Sheet>;
}

const styles = StyleSheet.create({
  rootWrap: { flex: 1, backgroundColor: colors.paper },
  safe: { flex: 1, backgroundColor: colors.paper },
  safeLaunch: { backgroundColor: colors.ink },
  tabStage: { gap: 14 },
  shell: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', zIndex: 1 },
  header: { paddingTop: 10, paddingBottom: 8, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  headerTitle: { flexShrink: 1, color: colors.ink, fontSize: 22, fontWeight: '700', letterSpacing: -0.6 },
  userPill: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingLeft: 6, paddingRight: 14,
    borderRadius: 999, maxWidth: '75%', ...glassPillSurface },
  userPillText: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  fundPill: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingLeft: 6, paddingRight: 14,
    borderRadius: 999, maxWidth: '72%', ...glassPillSurface },
  fundPillCompact: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14,
    borderRadius: 999, maxWidth: 180, ...glassPillSurface },
  fundPillText: { fontSize: 13, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  miniAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  miniAvatarText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 13 },
  content: { padding: 16, paddingTop: 8, paddingBottom: 108, gap: 14 },
  pageTitle: { fontSize: 26, fontWeight: '700', letterSpacing: -0.8, color: colors.ink },
  center: { flex: 1, width: '100%', maxWidth: 490, alignSelf: 'center', justifyContent: 'center', gap: 12, padding: 18 },
  loader: { padding: 18, gap: 8, alignItems: 'center' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  avatarText: { color: colors.white, fontSize: 24, fontWeight: '700' },
  profileName: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  quickLinks: { flexDirection: 'row', gap: 8 },
  quickLink: { flex: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 18, backgroundColor: colors.light },
  quickLabel: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  updateTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  updateIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  updateDetail: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  updateProgressTrack: { height: 7, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.light },
  updateProgressFill: { height: 7, backgroundColor: colors.green },
  newBadge: { backgroundColor: colors.green, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  newBadgeText: { color: colors.white, fontSize: 11, fontWeight: '600' },
  activeFilter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'flex-start',
    gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, ...glassPillSurface },
  activeFilterText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  clearFilter: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  syncBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 16, ...glassSurface },
  syncBannerError: { backgroundColor: 'rgba(9, 9, 11, 0.08)', borderColor: 'rgba(9, 9, 11, 0.2)' },
  syncBannerText: { flex: 1, fontSize: 13, fontWeight: '500', color: colors.ink },
  syncBannerAction: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.green },
  syncBannerActionText: { fontSize: 12, fontWeight: '600', color: colors.white },
  fundSelectBody: { padding: 16, paddingTop: 18, paddingBottom: 36, gap: 16 },
  fundSelectIntro: { gap: 4 },
  fundCards: { gap: 12 },
  fundCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, minHeight: 82, borderRadius: 24, ...glassSurface },
  fundCardPrimary: { ...glassDarkSurface },
  fundCardIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  fundCardIconPrimary: { backgroundColor: 'rgba(255, 255, 255, 0.14)' },
  fundCardName: { fontSize: 18, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  fundRoleBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.light },
  fundRoleBadgePrimary: { backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  fundRoleText: { fontSize: 11, fontWeight: '600', color: colors.muted },
  fundMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fundActiveTag: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.78)' },
  fundDropdownBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40 },
  fundDropdown: { position: 'absolute', top: 62, left: 16, width: 268, maxWidth: '82%', borderRadius: 20, padding: 6, ...glassSurface },
  fundDropdownRight: { left: undefined, right: 16 },
  fundDropdownList: { maxHeight: 240 },
  fundDropdownItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 14 },
  fundDropdownItemActive: { backgroundColor: colors.light },
  fundDropdownIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  fundDropdownIconActive: { backgroundColor: colors.green },
  fundDropdownName: { fontSize: 14, fontWeight: '600', color: colors.ink },
  fundDropdownRole: { fontSize: 11, color: colors.muted },
  fundDropdownDivider: { height: 1, backgroundColor: colors.hairline, marginVertical: 4, marginHorizontal: 8 },
  fundDropdownManage: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 14 },
  fundDropdownManageText: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.ink },
  fundEditBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  fundEditBtnPrimary: { backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  fundSelectActions: { gap: 10, paddingTop: 4 },
});
