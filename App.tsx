import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator, AppState, Linking, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Application from 'expo-application';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { focusManager, QueryClient, QueryClientProvider, useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, cached, clearSession, enrollRefreshToken, logout, prepareOfflineData } from './src/api';
import { formatMoney, message, roleLabel, shiftMonth, today } from './src/domain';
import type { Account, Category, Fund, Invitation, Member, Monthly, Profile, Recurring, Summary, Transaction, TransactionPage } from './src/domain';
import { InviteForm, memberRoles, NewFundForm, ResourceForm, TransactionForm } from './src/forms';
import type { Resource } from './src/forms';
import { withPendingOverlay } from './src/local-data';
import { AccountsView, FundSettings, HistoryCard, MonthControl, Overview, Report, SessionScreen } from './src/screens';
import {
  deleteTransactionLocal, discardFailedMutation, getPendingMutations, onFundSynced,
  retryFailedMutations, subscribePending, triggerSync,
} from './src/sync';
import { Action, Card, cardShadow, colors, Empty, ErrorNote, Field, Icon, IconButton, Options, SectionTitle, Sheet, Toast } from './src/ui';
import type { IconName } from './src/ui';
import { checkForUpdates } from './src/updates';
import type { UpdateCheck } from './src/updates';
import { downloadAndInstall, getInstallState, openInstaller, openInstallPermissionSettings, subscribeInstall } from './src/update-installer';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000 } } });
const tabs: ReadonlyArray<{ id: Tab | 'entry'; label: string; icon: IconName }> = [
  { id: 'overview', label: 'Tổng quan', icon: 'home-outline' },
  { id: 'accounts', label: 'Tài khoản', icon: 'wallet-outline' },
  { id: 'entry', label: 'Ghi chép', icon: 'add' },
  { id: 'report', label: 'Báo cáo', icon: 'pie-chart-outline' },
  { id: 'settings', label: 'Khác', icon: 'grid-outline' },
];
type Tab = 'overview' | 'accounts' | 'history' | 'report' | 'settings';
type ModalState =
  | { type: 'funds' } | { type: 'createFund' } | { type: 'accept' } | { type: 'invite' }
  | { type: 'entry'; transaction?: Transaction; template?: Recurring }
  | { type: 'resource'; item: Resource }
  | { type: 'transaction'; row: Transaction }
  | { type: 'member'; row: Member }
  | { type: 'revokeInvite'; row: Invitation };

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
    const [, , month, kind, accountFilter, categoryFilter] = query.queryKey as [string, string, string, string, string, string];
    const params = new URLSearchParams({ month });
    if (kind) params.set('kind', kind);
    if (accountFilter) params.set('accountId', accountFilter);
    if (categoryFilter) params.set('categoryId', categoryFilter);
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
  const [localReady, setLocalReady] = useState(false);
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
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
    }
    return () => {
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
    <SafeAreaView style={styles.safe}><StatusBar style="dark" />{localReady ? <Session /> : <Loading label="Đang mở dữ liệu đã lưu…" />}</SafeAreaView>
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
  if (profile.isPending) return <Loading label="Đang kiểm tra phiên…" />;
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
  const client = useQueryClient();
  const funds = useQuery({ queryKey: ['funds'], queryFn: () => api<Fund[]>('/funds'),
    initialData: () => cached<Fund[]>('/funds'), initialDataUpdatedAt: 0 });
  const update = useQuery({ queryKey: ['app-update'], queryFn: checkForUpdates,
    enabled: Platform.OS === 'android', staleTime: 60 * 60 * 1000 });
  const [fundId, setFundId] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [panel, setPanel] = useState<ModalState | null>(null);
  const [error, setError] = useState('');
  const fund = funds.data?.find(row => row.id === fundId) ?? null;
  function select(id: string, next: Tab = 'overview') {
    setFundId(id);
    setTab(next);
    setPanel(null);
  }
  const featured = !fund || tab === 'overview' || tab === 'accounts' || tab === 'report';
  const header = <View style={[styles.header, featured && styles.headerFeatured]}>
    {fund && tab === 'history' && <IconButton label="Quay lại" name="arrow-back" onPress={() => setTab('overview')} />}
    {(!fund || tab === 'overview') && <View style={styles.greeting}><Text style={styles.greetingSmall}>Xin chào,</Text>
      <Text numberOfLines={1} style={styles.greetingName}>{profile.displayName}</Text></View>}
    {fund && (tab === 'accounts' || tab === 'report') && <Text numberOfLines={1} style={styles.featuredTitle}>{tab === 'report' ? 'Báo cáo' : 'Tài khoản của tôi'}</Text>}
    {fund ? <Pressable style={[styles.fundPicker, featured && styles.fundPickerFeatured]} accessibilityRole="button" accessibilityLabel="Chọn quỹ"
      onPress={() => setPanel({ type: 'funds' })}>
      <View style={[styles.brandIcon, featured && styles.brandIconFeatured]}><Icon name="wallet-outline" size={16} color={featured ? colors.white : colors.green} /></View>
      <View style={styles.headingText}><Text numberOfLines={1} style={[styles.fundName, featured && styles.textOnBlue]}>{fund.name}</Text></View>
      <Icon name="chevron-down" size={13} color={featured ? colors.white : colors.green} />
    </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel="Đăng xuất"
      onPress={() => void onLogout().catch(cause => setError(message(cause)))}
      style={({ pressed }) => [styles.logoutOnBlue, pressed && { opacity: 0.7 }]}>
      <Icon name="log-out-outline" size={20} color={colors.white} />
    </Pressable>}
    {fund && tab === 'settings' && <IconButton label="Đăng xuất" name="log-out-outline" onPress={() => void onLogout().catch(cause => setError(message(cause)))} />}
  </View>;

  return <View style={styles.shell}>
    {header}
    <ErrorNote error={error || (funds.error ? message(funds.error) : '')} />
    {funds.isPending ? <Loading label="Đang tải quỹ…" /> : fund ?
      <FundWorkspace key={fund.id} fund={fund} profile={profile} tab={tab} changeTab={setTab} panel={panel} setPanel={setPanel}
        update={update.data} updatePending={update.isFetching} updateError={update.error ? message(update.error) : ''}
        checkUpdate={() => void update.refetch()} /> :
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.fundSelectBody}
        refreshControl={<RefreshControl refreshing={funds.isRefetching} onRefresh={() => void funds.refetch()} tintColor={colors.green} />}>
        <View style={styles.fundSelectIntro}>
          <Text accessibilityRole="header" style={styles.pageTitle}>Chọn quỹ để vào</Text>
          <Text style={styles.subtitle}>Chọn một quỹ bên dưới để xem số dư, báo cáo và ghi chép thu chi.</Text>
        </View>
        {funds.data && funds.data.length > 0 ? <View style={styles.fundCards}>
          {funds.data.map(row => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={`Vào quỹ ${row.name}`}
            onPress={() => select(row.id)}
            style={({ pressed }) => [styles.fundCard, pressed && { opacity: 0.78 }]}>
            <View style={styles.fundCardIcon}><Icon name="wallet-outline" size={24} color={colors.green} /></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.fundCardName} numberOfLines={1}>{row.name}</Text>
              <View style={styles.fundRoleBadge}><Text style={styles.fundRoleText}>{roleLabel[row.role]}</Text></View>
            </View>
            <Icon name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>)}
        </View> : <Card><Empty title="Chưa có quỹ" detail="Tạo quỹ riêng hoặc tham gia quỹ của người thân." /></Card>}
        <View style={styles.fundSelectActions}>
          <Action label="Tạo quỹ mới" icon="add" tone={funds.data?.length ? 'light' : 'primary'} onPress={() => setPanel({ type: 'createFund' })} />
          <Action label="Nhập liên kết mời" icon="link-outline" tone="light" onPress={() => setPanel({ type: 'accept' })} />
        </View>
      </ScrollView>}
    {panel?.type === 'funds' && <Sheet title="Quỹ của bạn" close={() => setPanel(null)}>
      {funds.data?.map(row => <Action key={row.id} label={`${row.name} · ${roleLabel[row.role]}`} icon="wallet-outline"
        tone={row.id === fund?.id ? 'primary' : 'light'} onPress={() => select(row.id)} />)}
      <Action label="Tạo quỹ" icon="add" tone="light" onPress={() => setPanel({ type: 'createFund' })} />
      <Action label="Nhập liên kết mời" icon="link-outline" tone="light" onPress={() => setPanel({ type: 'accept' })} />
    </Sheet>}
    {panel?.type === 'createFund' && <NewFundForm close={() => setPanel(null)} saved={row => {
      client.setQueryData<Fund[]>(['funds'], existing => [...(existing ?? []), row]);
      select(row.id, 'settings');
      void client.invalidateQueries({ queryKey: ['funds'] });
    }} />}
    {panel?.type === 'accept' && <AcceptInvitation close={() => setPanel(null)} accepted={row => {
      void client.invalidateQueries({ queryKey: ['funds'] }).then(() => select(row));
    }} />}
  </View>;
}

function FundWorkspace({ fund, profile, tab, changeTab, panel, setPanel, update, updatePending, updateError, checkUpdate }: {
  fund: Fund; profile: Profile; tab: Tab; changeTab: (next: Tab) => void; panel: ModalState | null; setPanel: (next: ModalState | null) => void;
  update?: UpdateCheck; updatePending: boolean; updateError: string; checkUpdate: () => void;
}) {
  const client = useQueryClient();
  const root = `/funds/${fund.id}`;
  const [month, setMonth] = useState(today().slice(0, 7));
  const [kind, setKind] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [toast, setToast] = useState('');
  const [refreshing, setRefreshing] = useState(false);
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
    queryKey: [root, 'history', month, kind, accountFilter, categoryFilter], initialPageParam: '',
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ month });
      if (kind) query.set('kind', kind);
      if (accountFilter) query.set('accountId', accountFilter);
      if (categoryFilter) query.set('categoryId', categoryFilter);
      if (pageParam) query.set('cursor', pageParam);
      return api<TransactionPage>(`${root}/transactions?${query}`);
    },
    getNextPageParam: page => page.nextCursor ?? undefined, enabled: tab === 'history',
    initialData: () => {
      const query = new URLSearchParams({ month });
      if (kind) query.set('kind', kind);
      if (accountFilter) query.set('accountId', accountFilter);
      if (categoryFilter) query.set('categoryId', categoryFilter);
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
  const pending = accounts.isPending || categories.isPending ||
    (tab === 'overview' && (summary.isPending || monthly.isPending || recent.isPending)) ||
    (tab === 'accounts' && summary.isPending) ||
    (tab === 'report' && (summary.isPending || monthly.isPending || recurring.isPending)) || (tab === 'history' && history.isPending) ||
    (tab === 'settings' && owner && (members.isPending || invitations.isPending));
  const refresh = async () => {
    setRefreshing(true);
    try {
      await triggerSync();
      await Promise.all([invalidate(), client.invalidateQueries({ queryKey: ['funds'] })]);
    }
    finally { setRefreshing(false); }
  };

  return <>
    <ScrollView key={tab} style={{ flex: 1 }} contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.green} />}>
      {tab !== 'overview' && tab !== 'accounts' && tab !== 'report' && <Text accessibilityRole="header" style={styles.pageTitle}>{tab === 'history' ? 'Lịch sử ghi chép' : 'Khác'}</Text>}
      {tab === 'history' && <MonthControl month={month} change={setMonth} />}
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
      {pending ? <Loading label="Đang tải dữ liệu…" /> : <>
        {tab === 'overview' && <Overview summary={summary.data} monthly={monthly.data} recent={recent.data?.items.slice(0, 4) ?? []}
          accounts={accountRows} categories={categoryRows} goHistory={() => changeTab('history')}
          selectTransaction={canRecord ? row => setPanel({ type: 'transaction', row }) : undefined}
          addAccount={owner ? () => setPanel({ type: 'resource', item: { type: 'account' } }) : undefined}
          goAccounts={() => changeTab('accounts')} />}
        {tab === 'accounts' && <AccountsView summary={summary.data} fund={fund}
          addAccount={owner ? () => setPanel({ type: 'resource', item: { type: 'account' } }) : undefined}
          editAccount={owner ? row => setPanel({ type: 'resource', item: { type: 'account', row } }) : undefined}
          accounts={accountRows} />}
        {tab === 'history' && <>
          <Options label="Loại giao dịch" value={kind} onChange={value => { setKind(value); if (value === 'transfer') setCategoryFilter(''); }} options={[
            { value: '', label: 'Tất cả' }, { value: 'expense', label: 'Chi' }, { value: 'income', label: 'Thu' }, { value: 'transfer', label: 'Chuyển' },
          ]} />
          {accountRows.length > 1 && <Options label="Nguồn tiền" value={accountFilter} onChange={setAccountFilter} options={[
            { value: '', label: 'Tất cả nguồn' }, ...accountRows.filter(row => !row.archivedAt).map(row => ({ value: row.id, label: row.name })),
          ]} />}
          {Boolean(categoryFilter) && <View style={styles.activeFilter}>
            <Text style={styles.activeFilterText}>
              Danh mục: {categoryRows.find(row => row.id === categoryFilter)?.name ?? 'Đang lọc'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Bỏ lọc danh mục" onPress={() => setCategoryFilter('')} style={styles.clearFilter}>
              <Icon name="close-circle" size={18} color={colors.green} />
            </Pressable>
          </View>}
          <HistoryCard title="Lịch sử" grouped rows={history.data?.pages.flatMap(page => page.items) ?? []}
            accounts={accountRows} categories={categoryRows}
            select={canRecord ? row => setPanel({ type: 'transaction', row }) : undefined}
            end={history.hasNextPage && <Action label="Tải thêm" tone="light" loading={history.isFetchingNextPage}
              onPress={() => void history.fetchNextPage()} />} />
        </>}
        {tab === 'report' && <Report monthly={monthly.data} summary={summary.data} recurring={recurring.data ?? []}
          trend={[...trendMonths.map((trendMonth, index) => ({ month: trendMonth, data: previousMonths[index].data })),
            { month, data: monthly.data }]}
          monthControl={<MonthControl month={month} change={setMonth} />}
          goAccounts={() => changeTab('accounts')}
          selectMonth={setMonth}
          selectCategory={id => {
            if (!id) return;
            setKind('expense');
            setAccountFilter('');
            setCategoryFilter(id);
            changeTab('history');
          }}
          reuse={canRecord && activeAccount ? template => setPanel({ type: 'entry', template }) : undefined} />}
        {tab === 'settings' && <><Card><View style={styles.profileRow}><View style={styles.avatar}><Text style={styles.avatarText}>{profile.displayName.trim().charAt(0).toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.profileName}>{profile.displayName}</Text><Text style={styles.subtitle}>@{profile.username} · {roleLabel[fund.role]}</Text></View></View>
          <Text style={styles.subtitle}>Quỹ đang xem: {fund.name}</Text></Card>
          {Platform.OS === 'android' && <UpdateCard result={update} pending={updatePending} error={updateError} check={checkUpdate} />}
          <Card><SectionTitle>Thường dùng</SectionTitle><View style={styles.quickLinks}>
            <Pressable accessibilityRole="button" onPress={() => changeTab('history')} style={styles.quickLink}><Icon name="time-outline" size={25} /><Text style={styles.quickLabel}>Lịch sử</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => changeTab('accounts')} style={styles.quickLink}><Icon name="wallet-outline" size={25} /><Text style={styles.quickLabel}>Tài khoản</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => changeTab('report')} style={styles.quickLink}><Icon name="pie-chart-outline" size={25} /><Text style={styles.quickLabel}>Báo cáo</Text></Pressable>
          </View></Card>
          <FundSettings fund={fund} accounts={accountRows} categories={categoryRows}
          members={members.data ?? []} invitations={invitations.data ?? []}
          editAccount={row => setPanel({ type: 'resource', item: { type: 'account', row } })}
          editCategory={row => setPanel({ type: 'resource', item: { type: 'category', row } })}
          invite={() => setPanel({ type: 'invite' })} manageMember={row => setPanel({ type: 'member', row })}
          revokeInvitation={row => setPanel({ type: 'revokeInvite', row })} /></>}
      </>}
    </ScrollView>
    <View style={styles.nav}>
      {tabs.map(item => <Pressable key={item.id} accessibilityRole={item.id === 'entry' ? 'button' : 'tab'} accessibilityLabel={item.label}
        accessibilityState={{ selected: item.id === tab, disabled: item.id === 'entry' && (!canRecord || !activeAccount) }}
        disabled={item.id === 'entry' && (!canRecord || !activeAccount)}
        onPress={() => item.id === 'entry' ? setPanel({ type: 'entry' }) : changeTab(item.id)}
        style={[styles.navItem, item.id === 'entry' && styles.navRecord, item.id === tab && styles.navActive]}>
        <View style={item.id === 'entry' ? styles.navRecordIcon : undefined}><Icon name={item.icon} size={item.id === 'entry' ? 25 : 21} color={item.id === 'entry' ? colors.green : colors.white} /></View>
        {item.id === 'settings' && update?.status === 'update' && <View style={styles.updateDot} />}
        <Text style={styles.navLabel}>{item.label}</Text>
      </Pressable>)}
    </View>
    {canRecord && panel?.type === 'entry' && <TransactionForm fund={fund} accounts={accountRows} categories={categoryRows} recent={recent.data?.items}
      previous={panel.transaction} template={panel.template} close={close}
      saved={() => savedLocal(panel.transaction ? 'Đã cập nhật giao dịch' : 'Đã lưu giao dịch')}
      categoryCreated={row => {
        client.setQueryData<Category[]>([root, 'categories'], existing =>
          existing ? (existing.some(item => item.id === row.id) ? existing : [...existing, row]) : [row]);
        void client.invalidateQueries({ queryKey: [root, 'categories'] });
        notify(`Đã thêm danh mục "${row.name}"`);
      }} />}
    {owner && panel?.type === 'resource' && <ResourceForm fund={fund} item={panel.item} categories={categoryRows} close={close}
      saved={() => saved(panel.item.type === 'account' ? 'Đã lưu nguồn tiền' : 'Đã lưu danh mục')} />}
    {owner && panel?.type === 'invite' && <InviteForm fund={fund} close={close} saved={() => void invalidate()}
      share={async url => { await Share.share({ message: url }); }} />}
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
  safe: { flex: 1, backgroundColor: colors.paper },
  shell: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { paddingVertical: 8, paddingHorizontal: 16, backgroundColor: colors.paper,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerFeatured: { backgroundColor: colors.deep, paddingTop: 8, paddingBottom: 8 },
  greeting: { flex: 1, minWidth: 0 },
  greetingSmall: { color: '#dce8ff', fontSize: 11 },
  greetingName: { color: colors.white, fontSize: 17, fontWeight: '700' },
  featuredTitle: { flex: 1, minWidth: 0, color: colors.white, fontSize: 18, fontWeight: '700' },
  fundPicker: { flexShrink: 1, maxWidth: '54%', flexDirection: 'row', gap: 5, alignItems: 'center',
    minHeight: 48, paddingHorizontal: 8, backgroundColor: colors.light, borderRadius: 12 },
  fundPickerFeatured: { backgroundColor: '#ffffff20' },
  brandIcon: { width: 27, height: 27, borderRadius: 9, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  brandIconFeatured: { backgroundColor: '#ffffff29' },
  headingText: { flexShrink: 1 },
  fundName: { fontSize: 12, fontWeight: '500', color: colors.ink },
  textOnBlue: { color: colors.white },
  subOnBlue: { color: '#dce8ff' },
  subtitle: { color: colors.muted, fontSize: 13 },
  content: { padding: 16, paddingTop: 16, paddingBottom: 32, gap: 16 },
  pageTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.7, color: colors.ink },
  center: { flex: 1, width: '100%', maxWidth: 490, alignSelf: 'center', justifyContent: 'center', gap: 12, padding: 18 },
  loader: { padding: 18, gap: 8, alignItems: 'center' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  avatarText: { color: colors.white, fontSize: 24, fontWeight: '700' },
  profileName: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  quickLinks: { flexDirection: 'row', gap: 8 },
  quickLink: { flex: 1, minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 15, backgroundColor: colors.light },
  quickLabel: { color: colors.ink, fontSize: 12, fontWeight: '500' },
  updateTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  updateIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  updateDetail: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  updateProgressTrack: { height: 7, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.light },
  updateProgressFill: { height: 7, backgroundColor: colors.green },
  newBadge: { backgroundColor: '#e5f7f0', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  newBadgeText: { color: '#147a51', fontSize: 11, fontWeight: '500' },
  nav: { flexDirection: 'row', backgroundColor: colors.green, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 4,
    paddingTop: 8, paddingBottom: 8, borderRadius: 28, gap: 4, ...cardShadow },
  activeFilter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'flex-start',
    gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.light, borderWidth: 1, borderColor: colors.green },
  activeFilterText: { fontSize: 13, fontWeight: '500', color: colors.deep },
  clearFilter: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  syncBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 12, backgroundColor: colors.light, borderWidth: 1, borderColor: colors.border },
  syncBannerError: { backgroundColor: '#fff1f2', borderColor: '#f6c2c7' },
  syncBannerText: { flex: 1, fontSize: 13, fontWeight: '500', color: colors.deep },
  syncBannerAction: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.white },
  syncBannerActionText: { fontSize: 12, fontWeight: '600', color: colors.green },
  logoutOnBlue: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff20' },
  fundSelectBody: { padding: 16, paddingTop: 24, paddingBottom: 32, gap: 16 },
  fundSelectIntro: { gap: 4 },
  fundCards: { gap: 12 },
  fundCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 76, borderRadius: 16,
    backgroundColor: colors.white, ...cardShadow },
  fundCardIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  fundCardName: { fontSize: 17, fontWeight: '700', color: colors.ink },
  fundRoleBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.light },
  fundRoleText: { fontSize: 12, fontWeight: '500', color: colors.deep },
  fundSelectActions: { gap: 10, paddingTop: 4 },
  navItem: { flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 24, gap: 4 },
  navRecord: { gap: 0 },
  navRecordIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  updateDot: { position: 'absolute', top: 6, right: 18, width: 7, height: 7, borderRadius: 4, backgroundColor: '#ffca53' },
  navActive: { backgroundColor: '#ffffff20' },
  navLabel: { fontSize: 11, fontWeight: '500', color: colors.white },
});
