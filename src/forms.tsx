import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { api } from './api';
import { CategoryIcon, categoryPresets } from './category-icons';
import { accountLabel, formatMoney, kindLabel, message, parseAmount, today } from './domain';
import type { Account, Category, Fund, Invitation, Kind, Recurring, Transaction } from './domain';
import { Action, colors, DateField, ErrorNote, Field, Icon, Options, Sheet } from './ui';

const kinds = Object.entries(kindLabel).map(([value, label]) => ({ value, label }));
const categoriesByKind = kinds.filter(option => option.value !== 'transfer');
const accountKinds = Object.entries(accountLabel).map(([value, label]) => ({ value, label }));

export function TransactionForm({ fund, accounts, categories, previous, template, close, saved }: {
  fund: Fund; accounts: Account[]; categories: Category[]; previous?: Transaction; template?: Recurring;
  close: () => void; saved: () => void;
}) {
  const active = accounts.filter(row => !row.archivedAt);
  const prefilled = categories.find(row => !row.archivedAt && row.id === template?.categoryId)?.id;
  const [kind, setKind] = useState<Kind>(previous?.kind ?? 'expense');
  const [amount, setAmount] = useState(previous?.amount ?? template?.lastAmount ?? '');
  const [note, setNote] = useState(previous?.note ?? template?.note ?? '');
  const [account, setAccount] = useState(previous?.accountId ?? (active.length === 1 ? active[0].id : ''));
  const [target, setTarget] = useState(previous?.targetAccountId ?? '');
  const [category, setCategory] = useState(previous?.categoryId ?? prefilled ?? '');
  const [date, setDate] = useState(previous?.occurredOn ?? today());
  const [suggested, setSuggested] = useState<string | null>(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(Boolean(previous || template));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const manualCategory = useRef(Boolean(previous || prefilled));
  const request = useRef<{ payload: string; id: string } | null>(null);
  const root = `/funds/${fund.id}`;
  const vnd = parseAmount(amount);
  const sourceChoices = (existing?: string | null) => accounts.filter(row => !row.archivedAt || row.id === existing)
    .map(row => ({ value: row.id, label: row.name }));
  const availableCategories = categories.filter(row => row.kind === kind && (!row.archivedAt || row.id === previous?.categoryId));
  const suggestion = availableCategories.find(row => row.id === suggested);

  useEffect(() => {
    if (kind === 'transfer' || note.trim().length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      void api<{ suggestedCategoryId: string | null; autoFill: boolean }>(root + '/transaction-suggestions', 'POST', { kind, note })
        .then(result => {
          if (!current) return;
          setSuggested(result.suggestedCategoryId);
          if (!manualCategory.current && result.autoFill && result.suggestedCategoryId) {
            setCategory(result.suggestedCategoryId);
            setAutoFilled(true);
          }
        }).catch(() => { if (current) setSuggested(null); });
    }, 320);
    return () => { current = false; clearTimeout(timer); };
  }, [kind, note, root]);

  function changeKind(value: string) {
    if (value === kind) return;
    setKind(value as Kind);
    setCategory('');
    setSuggested(null);
    setAutoFilled(false);
    manualCategory.current = false;
  }

  function chooseCategory(value: string) {
    manualCategory.current = true;
    setAutoFilled(false);
    if (availableCategories.findIndex(row => row.id === value) >= 6) setShowAllCategories(true);
    setCategory(value);
  }

  async function save() {
    setError('');
    if (!vnd || !account || (kind === 'transfer' && (!target || target === account))) {
      setError('Nhập số tiền và chọn nguồn tiền phù hợp.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Ngày giao dịch có dạng YYYY-MM-DD.');
      return;
    }
    const payload = {
      kind, amount: vnd, accountId: account, targetAccountId: kind === 'transfer' ? target : null,
      categoryId: kind === 'transfer' ? null : category || null, occurredOn: date, note,
    };
    const serialized = JSON.stringify(payload);
    if (!request.current || request.current.payload !== serialized) {
      request.current = { payload: serialized, id: Crypto.randomUUID() };
    }
    setBusy(true);
    try {
      if (previous) await api(`${root}/transactions/${previous.id}`, 'PATCH', payload, previous.version);
      else await api(root + '/transactions', 'POST', { ...payload, requestId: request.current.id });
      saved();
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  return <Sheet title={previous ? 'Sửa giao dịch' : 'Ghi chép nhanh'} close={close} busy={busy}>
    <View style={formStyles.kindSwitch}>{kinds.map(item => <Pressable key={item.value} accessibilityRole="button"
      accessibilityState={{ selected: item.value === kind }} onPress={() => changeKind(item.value)}
      style={[formStyles.kindOption, item.value === kind && formStyles.kindSelected]}>
      <Text style={[formStyles.kindText, item.value === kind && formStyles.kindTextSelected]}>{item.label}</Text>
    </Pressable>)}</View>
    <View style={formStyles.amountCard}><Text style={formStyles.amountLabel}>Số tiền</Text>
      <View style={formStyles.amountLine}><TextInput accessibilityLabel="Số tiền" value={amount} onChangeText={setAmount}
        placeholder="0" placeholderTextColor={colors.muted} maxLength={24} selectTextOnFocus
        style={[formStyles.amountInput, { width: Math.min(220, Math.max(50, amount.length * 21)) }]} />
        <Text style={formStyles.amountUnit}>₫</Text></View>
      <Text style={formStyles.amountHint}>{vnd ? formatMoney(vnd) : 'Có thể nhập nhanh 35k hoặc 35.000'}</Text>
    </View>
    {kind !== 'transfer' && <View style={formStyles.categoryCard}><View style={formStyles.sectionHead}>
      <Text style={formStyles.sectionTitle}>Danh mục</Text>
      {availableCategories.length > 6 && <Pressable accessibilityRole="button" onPress={() => setShowAllCategories(!showAllCategories)}>
        <Text style={formStyles.showAll}>{showAllCategories ? 'Thu gọn' : 'Tất cả ›'}</Text></Pressable>}
      </View>
      <View style={formStyles.categoryGrid}>
        {[{ id: '', name: 'Chưa chọn' }, ...availableCategories.slice(0, showAllCategories ? undefined : 6)].map(row =>
          <Pressable key={row.id || 'none'} accessibilityRole="button" accessibilityState={{ selected: category === row.id }}
            onPress={() => chooseCategory(row.id)} style={[formStyles.categoryItem, category === row.id && formStyles.categorySelected]}>
            {row.id ? <CategoryIcon name={row.name} kind={kind === 'income' ? 'income' : 'expense'} size={38} />
              : <View style={formStyles.categoryIcon}><Icon name="add" size={23} /></View>}
            <Text numberOfLines={2} style={formStyles.categoryName}>{row.name}</Text>
          </Pressable>)}</View>
      {suggestion && <Pressable accessibilityRole="button" onPress={() => chooseCategory(suggestion.id)} style={formStyles.suggestion}>
        <Icon name="sparkles-outline" size={16} /><Text style={formStyles.suggestionText}>
          {autoFilled ? `Đã điền theo lịch sử · ${suggestion.name}` : `Gợi ý theo lịch sử · ${suggestion.name}`}</Text>
      </Pressable>}
    </View>}
    <Options label={kind === 'transfer' ? 'Nguồn chuyển' : 'Nguồn tiền'} value={account}
      options={sourceChoices(previous?.accountId)} onChange={value => {
        setAccount(value); if (value === target) setTarget('');
      }} />
    {kind === 'transfer'
      ? <><Options label="Nguồn nhận" value={target} onChange={setTarget}
          options={sourceChoices(previous?.targetAccountId).filter(row => row.value !== account)} />
        {active.length < 2 && !previous && <Text style={{ color: colors.muted }}>Chuyển tiền cần hai nguồn tiền trong cùng quỹ.</Text>}</>
      : null}
    <DateField label="Ngày giao dịch" value={date} onChange={setDate} />
    <Field label="Diễn giải" value={note} onChangeText={value => {
      setNote(value); setSuggested(null); setAutoFilled(false);
      if (!manualCategory.current) setCategory('');
    }} placeholder="Ví dụ Cà phê sáng" maxLength={250} />
    <ErrorNote error={error} />
    <Action label={previous ? 'Lưu thay đổi' : 'Lưu giao dịch'} icon="checkmark" loading={busy} onPress={() => void save()} />
  </Sheet>;
}

const formStyles = StyleSheet.create({
  kindSwitch: { flexDirection: 'row', gap: 7, padding: 5, borderRadius: 17, backgroundColor: colors.light },
  kindOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 43, borderRadius: 13 },
  kindSelected: { backgroundColor: colors.white },
  kindText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  kindTextSelected: { color: colors.green },
  amountCard: { backgroundColor: colors.white, borderRadius: 21, alignItems: 'center', padding: 18, gap: 7 },
  amountLabel: { color: colors.muted, fontSize: 14 },
  amountLine: { width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  amountInput: { color: colors.ink, fontSize: 34, fontWeight: '800', textAlign: 'right', padding: 0 },
  amountUnit: { color: colors.green, fontSize: 26, fontWeight: '800' },
  amountHint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  categoryCard: { backgroundColor: colors.white, borderRadius: 21, padding: 16, gap: 14 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  showAll: { color: colors.green, fontSize: 14, fontWeight: '700' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  categoryItem: { width: '31%', minHeight: 85, borderWidth: 1, borderColor: colors.border, borderRadius: 15,
    alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 },
  categorySelected: { borderColor: colors.green, backgroundColor: colors.light },
  categoryIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  categoryName: { color: colors.ink, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  suggestionText: { color: colors.green, fontSize: 12, flex: 1 },
  presetSection: { backgroundColor: colors.white, borderRadius: 19, padding: 15, gap: 12 },
  presetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  presetTile: { width: '31%', minHeight: 83, borderWidth: 1, borderColor: colors.border, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', padding: 5, gap: 6 },
  presetTileSelected: { borderColor: colors.green, backgroundColor: colors.light },
  presetLabel: { fontSize: 12, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  categoryPreview: { flexDirection: 'row', alignItems: 'center', gap: 9 },
});

export type Resource =
  | { type: 'account'; row?: Account }
  | { type: 'category'; row?: Category };

export function ResourceForm({ fund, item, categories = [], close, saved }: {
  fund: Fund; item: Resource; categories?: Category[]; close: () => void; saved: () => void;
}) {
  const row = item.row;
  const account = item.type === 'account' ? item.row : undefined;
  const [name, setName] = useState(row?.name ?? '');
  const [kind, setKind] = useState<string>(row?.kind ?? (item.type === 'account' ? 'cash' : 'expense'));
  const [opening, setOpening] = useState(account?.openingBalance ?? '0');
  const [openingOn, setOpeningOn] = useState(account?.openingOn ?? today());
  const [archived, setArchived] = useState(Boolean(row?.archivedAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAllPresets, setShowAllPresets] = useState(false);
  const subject = item.type === 'account' ? 'nguồn tiền' : 'danh mục';
  const presets = item.type === 'category' && !row
    ? categoryPresets.filter(preset => preset.kind === kind && !categories.some(existing =>
      existing.kind === kind && existing.name.trim().toLocaleLowerCase('vi') === preset.name.toLocaleLowerCase('vi')))
    : [];
  async function save() {
    const openingBalance = parseAmount(opening, true);
    if (!name.trim() || (item.type === 'account' && (!openingBalance || !/^\d{4}-\d{2}-\d{2}$/.test(openingOn)))) {
      setError('Kiểm tra tên, số dư và ngày mở nguồn tiền.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const resource = item.type === 'account' ? 'accounts' : 'categories';
      const base = `/funds/${fund.id}/${resource}`;
      const payload = item.type === 'account' ? { name, kind, openingBalance, openingOn, archived } : { name, kind, archived };
      await api(row ? `${base}/${row.id}` : base, row ? 'PATCH' : 'POST', payload);
      saved();
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title={`${row ? 'Sửa' : 'Thêm'} ${subject}`} close={close} busy={busy}>
    {item.type === 'category' && !row && <Options label="Loại" value={kind} onChange={value => { setKind(value); setShowAllPresets(false); }} options={categoriesByKind} />}
    {item.type === 'category' && !row && presets.length > 0 && <View style={formStyles.presetSection}>
      <View style={formStyles.presetHeader}><Text style={formStyles.sectionTitle}>Chọn nhanh danh mục</Text>
        {presets.length > 6 && <Pressable accessibilityRole="button" onPress={() => setShowAllPresets(!showAllPresets)}>
          <Text style={formStyles.showAll}>{showAllPresets ? 'Thu gọn' : 'Tất cả ›'}</Text></Pressable>}</View>
      <View style={formStyles.presetGrid}>{presets.slice(0, showAllPresets ? undefined : 6).map(preset =>
        <Pressable key={preset.name} accessibilityRole="button" accessibilityLabel={`Chọn ${preset.name}`}
          accessibilityState={{ selected: name === preset.name }} onPress={() => setName(preset.name)}
          style={[formStyles.presetTile, name === preset.name && formStyles.presetTileSelected]}>
          <CategoryIcon name={preset.name} kind={preset.kind} size={38} />
          <Text numberOfLines={2} style={formStyles.presetLabel}>{preset.name}</Text>
        </Pressable>)}</View>
    </View>}
    <Field label="Tên" value={name} onChangeText={setName} maxLength={100} />
    {item.type === 'category' && Boolean(name.trim()) && <View style={formStyles.categoryPreview}>
      <CategoryIcon name={name} kind={kind === 'income' ? 'income' : 'expense'} size={34} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>Biểu tượng của danh mục này</Text></View>}
    {item.type === 'account' && !row && <Options label="Loại" value={kind} onChange={setKind} options={accountKinds} />}
    {item.type === 'account' && <View style={{ gap: 14 }}>
      <Field label="Số dư ban đầu" value={opening} onChangeText={setOpening} maxLength={24} selectTextOnFocus />
      <DateField label="Ngày mở nguồn" value={openingOn} onChange={setOpeningOn} />
    </View>}
    {row && <Options label="Trạng thái" value={archived ? 'inactive' : 'active'} onChange={value => setArchived(value === 'inactive')}
      options={[{ value: 'active', label: 'Đang dùng' }, { value: 'inactive', label: 'Ngừng dùng' }]} />}
    <ErrorNote error={error} />
    <Action label="Lưu" loading={busy} icon="checkmark" onPress={() => void save()} />
  </Sheet>;
}

export function NewFundForm({ close, saved }: { close: () => void; saved: (fund: Fund) => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true);
    setError('');
    try { saved(await api<Fund>('/funds', 'POST', { name })); }
    catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title="Tạo quỹ" close={close} busy={busy}>
    <Field label="Tên quỹ" value={name} onChangeText={setName} maxLength={100} placeholder="Ví dụ Quỹ gia đình" />
    <ErrorNote error={error} />
    <Action label="Tạo quỹ" loading={busy} disabled={!name.trim()} onPress={() => void save()} />
  </Sheet>;
}

export function InviteForm({ fund, close, saved, share }: {
  fund: Fund; close: () => void; saved: () => void; share: (url: string) => Promise<void>;
}) {
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('viewer');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function invite() {
    setBusy(true);
    setError('');
    try {
      const result = await api<Invitation>(`/funds/${fund.id}/invitations`, 'POST', { username, role });
      setUrl(result.url ?? '');
      saved();
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title="Mời thành viên" close={close} busy={busy}>
    {url ? <><Text selectable style={{ color: colors.ink }}>{url}</Text>
      <Action label="Chia sẻ liên kết" icon="share-social-outline" onPress={() => void share(url).catch(cause => setError(message(cause)))} /></>
      : <><Field label="Tên đăng nhập" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} maxLength={50} />
        <Options label="Quyền" value={role} onChange={setRole} options={memberRoles} />
        <Action label="Tạo liên kết mời" disabled={!username.trim()} loading={busy} onPress={() => void invite()} /></>}
    <ErrorNote error={error} />
  </Sheet>;
}

export const memberRoles = [{ value: 'viewer', label: 'Chỉ xem' }, { value: 'editor', label: 'Được sửa' }];
