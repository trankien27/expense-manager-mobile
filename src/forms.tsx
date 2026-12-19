import { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from './api';
import { saveTransactionLocal } from './sync';
import { CategoryIcon, categoryPresets, suggestParentName } from './category-icons';
import { accountLabel, categoryFullName, formatMoney, kindLabel, message, parseAmount, shiftDay, today } from './domain';
import type { Account, Category, Fund, Invitation, Kind, Recurring, Transaction } from './domain';
import { radius, space } from './design';
import { FadeSlide, LiquidBackdrop, motion, MotionPressable, useReduceMotion } from './motion';
import { Action, colors, DateField, ErrorNote, Field, glassDarkSurface, glassPillSurface, glassSurface, Icon, Options, Sheet } from './ui';
import { useTheme } from './theme';

const normalizeSearch = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').trim();

const kinds = Object.entries(kindLabel).map(([value, label]) => ({ value, label }));
const categoriesByKind = kinds.filter(option => option.value !== 'transfer');
const accountKinds = Object.entries(accountLabel).map(([value, label]) => ({ value, label }));

export type ReceiptPrefill = {
  amount?: string;
  note?: string;
  kind?: Kind;
  sourceLabel?: string;
};

export function TransactionForm({ fund, accounts, categories, recent = [], previous, template, prefill, close, saved, categoryCreated }: {
  fund: Fund; accounts: Account[]; categories: Category[]; recent?: Transaction[]; previous?: Transaction; template?: Recurring; prefill?: ReceiptPrefill;
  close: () => void; saved: () => void; categoryCreated?: (row: Category) => void;
}) {
  const { palette, surface, darkSurface, pillSurface } = useTheme();
  const active = accounts.filter(row => !row.archivedAt);
  const owner = fund.role === 'owner';
  const prefilled = categories.find(row => !row.archivedAt && row.id === template?.categoryId)?.id;
  const [kind, setKind] = useState<Kind>(previous?.kind ?? prefill?.kind ?? 'expense');
  const [amount, setAmount] = useState(previous?.amount ?? template?.lastAmount ?? prefill?.amount ?? '');
  const [note, setNote] = useState(previous?.note ?? template?.note ?? prefill?.note ?? '');
  const [account, setAccount] = useState(previous?.accountId ?? active[0]?.id ?? '');
  const [target, setTarget] = useState(previous?.targetAccountId ?? '');
  const [category, setCategory] = useState(previous?.categoryId ?? prefilled ?? '');
  const [date, setDate] = useState(previous?.occurredOn ?? today());
  const [suggested, setSuggested] = useState<string | null>(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(Boolean(previous || template));
  const [categorySearch, setCategorySearch] = useState('');
  const [kindPickerOpen, setKindPickerOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [calculation, setCalculation] = useState<{ left: bigint; operation: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const manualCategory = useRef(Boolean(previous || prefilled));
  const root = `/funds/${fund.id}`;
  const vnd = parseAmount(amount);
  const collapsedLimit = owner ? 7 : 8;
  const sourceChoices = (existing?: string | null) => accounts.filter(row => !row.archivedAt || row.id === existing)
    .map(row => ({ value: row.id, label: row.name }));
  const usage = new Map<string, number>();
  for (const row of recent) if (row.kind === kind && row.categoryId)
    usage.set(row.categoryId, (usage.get(row.categoryId) ?? 0) + 1);
  const availableCategories = categories.filter(row => row.kind === kind && (!row.archivedAt || row.id === previous?.categoryId))
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0));
  const categoryById = new Map(categories.map(row => [row.id, row]));
  const parentNameOf = (row: Category) => row.parentId ? categoryById.get(row.parentId)?.name : undefined;
  const searchKey = normalizeSearch(categorySearch);
  const filteredCategories = searchKey
    ? availableCategories.filter(row => {
      const parentName = parentNameOf(row);
      return normalizeSearch(row.name).includes(searchKey) || Boolean(parentName && normalizeSearch(parentName).includes(searchKey));
    })
    : availableCategories;
  const visibleCategories = showAllCategories ? filteredCategories : availableCategories.slice(0, collapsedLimit);
  const groupedCategories = (() => {
    const groups: { parent: Category; children: Category[] }[] = [];
    const byParent = new Map<string, Category[]>();
    const roots: Category[] = [];
    const filteredIds = new Set(filteredCategories.map(row => row.id));
    for (const row of filteredCategories) {
      if (row.parentId && categoryById.has(row.parentId)) {
        const list = byParent.get(row.parentId) ?? [];
        list.push(row);
        byParent.set(row.parentId, list);
      } else {
        roots.push(row);
      }
    }
    for (const rootCat of roots) {
      groups.push({ parent: rootCat, children: byParent.get(rootCat.id) ?? [] });
      byParent.delete(rootCat.id);
    }
    for (const [parentId, children] of byParent.entries()) {
      const parent = categoryById.get(parentId);
      if (parent && !filteredIds.has(parentId)) {
        groups.push({ parent, children });
      } else {
        for (const child of children) groups.push({ parent: child, children: [] });
      }
    }
    return groups;
  })();
  const selectedCategory = availableCategories.find(row => row.id === category);
  const amountColor = kind === 'income' ? colors.income : kind === 'transfer' ? colors.green : colors.danger;
  const todayDate = today();
  const yesterdayDate = shiftDay(todayDate, -1);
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
    if (availableCategories.findIndex(row => row.id === value) >= collapsedLimit) setShowAllCategories(true);
    setCategory(value);
  }

  function pressKey(key: string) {
    if (key === 'AC') { setAmount(''); setCalculation(null); return; }
    if (key === 'backspace') { setAmount(value => value.slice(0, -1)); return; }
    if (key === 'done') { setKeypadOpen(false); return; }
    if (['+', '−', '×', '÷'].includes(key)) {
      if (vnd) { setCalculation({ left: BigInt(vnd), operation: key }); setAmount(''); }
      return;
    }
    if (key === '=') {
      if (!calculation || vnd === null) return;
      const right = BigInt(vnd);
      const result = calculation.operation === '+' ? calculation.left + right
        : calculation.operation === '−' ? calculation.left - right
        : calculation.operation === '×' ? calculation.left * right
        : right ? calculation.left / right : 0n;
      setAmount((result < 0n ? 0n : result > 999_999_999_999_999n ? 999_999_999_999_999n : result).toString());
      setCalculation(null);
      return;
    }
    if (/^\d+$/.test(key)) setAmount(value => (value.replace(/\D/g, '') + key).replace(/^0+(?=\d)/, '').slice(0, 15));
  }

  async function save() {
    setError('');
    if (!vnd || !account || (kind === 'transfer' && (!target || target === account))) {
      setKeypadOpen(false);
      setError('Nhập số tiền và chọn nguồn tiền phù hợp.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setKeypadOpen(false);
      setError('Ngày giao dịch có dạng YYYY-MM-DD.');
      return;
    }
    const payload = {
      kind, amount: vnd, accountId: account, targetAccountId: kind === 'transfer' ? target : null,
      categoryId: kind === 'transfer' ? null : category || null, occurredOn: date, note,
    };
    setBusy(true);
    try {
      await saveTransactionLocal(fund.id, payload, previous);
      saved();
    } catch (cause) { setKeypadOpen(false); setError(message(cause)); }
    finally { setBusy(false); }
  }

  const reduced = useReduceMotion();
  const [sheetY] = useState(() => new Animated.Value(reduced ? 0 : 42));
  const [sheetOpacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const closingRef = useRef(false);

  useEffect(() => {
    if (reduced) return;
    const anim = Animated.parallel([
      Animated.spring(sheetY, { toValue: 0, tension: 260, friction: 24, useNativeDriver: true }),
      Animated.timing(sheetOpacity, { toValue: 1, duration: 150, easing: motion.ease, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [reduced, sheetOpacity, sheetY]);

  function dismiss() {
    if (busy || closingRef.current) return;
    if (reduced) {
      close();
      return;
    }
    closingRef.current = true;
    Animated.parallel([
      Animated.timing(sheetY, { toValue: 36, duration: 130, easing: motion.ease, useNativeDriver: true }),
      Animated.timing(sheetOpacity, { toValue: 0, duration: 130, easing: motion.ease, useNativeDriver: true }),
    ]).start(() => close());
  }

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (addingCategory) {
        setAddingCategory(false);
        return true;
      }
      if (!busy) dismiss();
      return true;
    });
    return () => sub.remove();
  });

  return <Animated.View style={[formStyles.entryOverlay, { backgroundColor: palette.paper, opacity: sheetOpacity, transform: [{ translateY: sheetY }] }]}>
    {addingCategory && kind !== 'transfer' ? <QuickCategoryForm fund={fund} kind={kind} categories={categories}
      close={() => setAddingCategory(false)} created={row => {
        categoryCreated?.(row);
        manualCategory.current = true;
        setAutoFilled(false);
        setShowAllCategories(true);
        setCategory(row.id);
        setAddingCategory(false);
      }} /> : <View style={[formStyles.entryPage, { backgroundColor: palette.paper }]}>
      <LiquidBackdrop />
      <View style={formStyles.entryHeader}>
        <MotionPressable accessibilityRole="button" accessibilityLabel="Đóng" disabled={busy} onPress={dismiss} scaleTo={0.92} style={[formStyles.headerPillBtn, pillSurface]}>
          <Icon name="close" size={21} color={palette.ink} /></MotionPressable>
        <MotionPressable accessibilityRole="button" accessibilityLabel="Chọn loại giao dịch" onPress={() => setKindPickerOpen(!kindPickerOpen)}
          scaleTo={0.96} style={[formStyles.kindDropdown, pillSurface]}><Text style={[formStyles.kindDropdownText, { color: palette.ink }]}>{kindLabel[kind]}</Text>
          <Icon name={kindPickerOpen ? 'chevron-up' : 'chevron-down'} size={15} color={palette.ink} /></MotionPressable>
        <MotionPressable accessibilityRole="button" accessibilityLabel={previous ? 'Lưu thay đổi' : 'Lưu giao dịch'}
          disabled={busy} onPress={() => void save()} scaleTo={0.92} style={[formStyles.headerSaveBtn, darkSurface]}>
          <Icon name="checkmark" size={22} color={colors.white} /></MotionPressable>
      </View>
      {kindPickerOpen && <FadeSlide offset={-6} duration={150}><View style={[formStyles.kindMenu, surface]}>{kinds.map(item => <MotionPressable key={item.value}
        accessibilityRole="button" accessibilityState={{ selected: item.value === kind }}
        onPress={() => { changeKind(item.value); setKindPickerOpen(false); }} style={formStyles.kindMenuItem}>
        <Text style={[formStyles.kindMenuText, { color: palette.ink }, item.value === kind && { color: palette.accent }]}>{item.label}</Text>
        {item.value === kind && <Icon name="checkmark" size={18} />}</MotionPressable>)}</View></FadeSlide>}
      <KeyboardAvoidingView style={formStyles.entryBody} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={formStyles.entryScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {prefill && <View style={formStyles.prefillBanner}>
            <Icon name="sparkles-outline" size={16} color="#047857" />
            <Text style={formStyles.prefillBannerText}>
              {prefill.sourceLabel || 'Đã nhận diện từ biên lai'} · Chọn danh mục rồi bấm ✓ để lưu
            </Text>
          </View>}
          <MotionPressable accessibilityRole="button" accessibilityLabel="Nhập số tiền" onPress={() => setKeypadOpen(true)}
            scaleTo={0.985} style={[formStyles.amountCard, surface]}>
            <Text style={formStyles.amountLabel}>Số tiền · {kindLabel[kind]}</Text>
            <Text style={[formStyles.amountDisplay, { color: amountColor }]}>{vnd ? formatMoney(vnd) : '0 ₫'}</Text>
            {calculation && <Text style={formStyles.amountHint}>{formatMoney(calculation.left.toString())} {calculation.operation} …</Text>}
          </MotionPressable>
          {kind !== 'transfer' && <View style={[formStyles.categoryCard, surface]}>
            <View style={formStyles.categoryTop}><View style={formStyles.categoryPreview}>
              {selectedCategory ? <CategoryIcon name={selectedCategory.name}
                kind={kind === 'income' ? 'income' : 'expense'} size={35} />
                : <View style={formStyles.categoryIcon}><Icon name="add" size={23} color={colors.muted} /></View>}
              <Text style={formStyles.categoryPrompt} numberOfLines={1}>
                {selectedCategory ? categoryFullName(selectedCategory, categories) : 'Chọn hạng mục'}</Text></View>
              <Pressable accessibilityRole="button" onPress={() => { setShowAllCategories(!showAllCategories); setCategorySearch(''); }} style={formStyles.textButton}>
                <Text style={formStyles.showAll}>{showAllCategories ? 'Thu gọn' : 'Tất cả  ›'}</Text></Pressable></View>
            <View style={formStyles.categoryDivider} />
            <Text style={formStyles.frequentTitle}>{showAllCategories ? `Tất cả danh mục (${availableCategories.length})` : 'Mục hay dùng  ⌃'}</Text>
            {showAllCategories && availableCategories.length > 8 && <View style={formStyles.searchBox}>
              <Icon name="search-outline" size={18} color={colors.muted} />
              <TextInput accessibilityLabel="Tìm danh mục" value={categorySearch} onChangeText={setCategorySearch}
                onFocus={() => setKeypadOpen(false)} placeholder="Tìm nhanh danh mục…"
                placeholderTextColor={colors.muted} style={formStyles.searchInput} />
              {Boolean(categorySearch) && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm"
                onPress={() => setCategorySearch('')} style={formStyles.clearSearch}>
                <Icon name="close-circle" size={18} color={colors.muted} /></Pressable>}
            </View>}
            {showAllCategories ? <View style={formStyles.categoryGroupList}>
              {groupedCategories.map(({ parent, children }) => {
                const parentSelectable = availableCategories.some(item => item.id === parent.id);
                const parentSelected = category === parent.id;
                return <View key={parent.id} style={formStyles.categoryGroup}>
                  <MotionPressable accessibilityRole="button" accessibilityState={{ selected: parentSelected }}
                    disabled={!parentSelectable} onPress={() => chooseCategory(parent.id)} scaleTo={0.98}
                    style={[formStyles.categoryParentRow, parentSelected && formStyles.categoryParentRowSelected]}>
                    <CategoryIcon name={parent.name} kind={kind === 'income' ? 'income' : 'expense'} size={30} />
                    <Text numberOfLines={1} style={[formStyles.categoryParentName, parentSelected && { color: colors.white }]}>{parent.name}</Text>
                    {children.length > 0 && <Text style={[formStyles.categoryParentCount, parentSelected && { color: 'rgba(255,255,255,0.72)' }]}>
                      {children.length} mục con
                    </Text>}
                    {parentSelected && <Icon name="checkmark" size={16} color={colors.white} />}
                  </MotionPressable>
                  {children.length > 0 && <View style={formStyles.categoryChildGrid}>
                    {children.map(child => {
                      const childSelected = category === child.id;
                      return <MotionPressable key={child.id} accessibilityRole="button" accessibilityState={{ selected: childSelected }}
                        onPress={() => chooseCategory(child.id)} scaleTo={0.95}
                        style={[formStyles.categoryChildChip, childSelected && formStyles.categoryChildChipSelected]}>
                        <Text numberOfLines={1} style={[formStyles.categoryChildText, childSelected && formStyles.categoryChildTextSelected]}>
                          {child.name}
                        </Text>
                      </MotionPressable>;
                    })}
                  </View>}
                </View>;
              })}
              {owner && <MotionPressable accessibilityRole="button" accessibilityLabel="Thêm danh mục mới"
                onPress={() => { setKeypadOpen(false); setAddingCategory(true); }} scaleTo={0.97} style={formStyles.categoryAddBar}>
                <Icon name="add-circle-outline" size={18} color={colors.ink} />
                <Text style={formStyles.categoryAddBarText}>Thêm danh mục mới</Text>
              </MotionPressable>}
            </View> : <View style={formStyles.categoryGrid}>
              {visibleCategories.map(row => {
                const parentLabel = parentNameOf(row);
                return <MotionPressable key={row.id} accessibilityRole="button" accessibilityState={{ selected: category === row.id }}
                  onPress={() => chooseCategory(row.id)} scaleTo={0.93} style={formStyles.categoryItem}>
                  <View style={[formStyles.categoryIconWrap, category === row.id && formStyles.categorySelected]}>
                    <CategoryIcon name={row.name} kind={kind === 'income' ? 'income' : 'expense'} size={35} />
                    {(usage.get(row.id) ?? 0) > 0 && <View style={formStyles.favoriteStar}><Icon name="star" size={13} color={colors.green} /></View>}
                  </View>
                  <Text numberOfLines={1} style={[formStyles.categoryName, category === row.id && { color: colors.green }]}>{row.name}</Text>
                  {parentLabel && <Text numberOfLines={1} style={formStyles.categorySubName}>{parentLabel}</Text>}
                </MotionPressable>;
              })}
              {owner && <MotionPressable accessibilityRole="button" accessibilityLabel="Thêm danh mục mới"
                onPress={() => { setKeypadOpen(false); setAddingCategory(true); }} scaleTo={0.93} style={formStyles.categoryItem}>
                <View style={formStyles.categoryAddIcon}><Icon name="add" size={22} color={colors.green} /></View>
                <Text numberOfLines={1} style={[formStyles.categoryName, { color: colors.green }]}>Thêm mới</Text>
              </MotionPressable>}
            </View>}
            {showAllCategories && Boolean(searchKey) && visibleCategories.length === 0 &&
              <Text style={formStyles.searchEmpty}>Không tìm thấy danh mục phù hợp.</Text>}
            {suggestion && <Pressable accessibilityRole="button" onPress={() => chooseCategory(suggestion.id)} style={formStyles.suggestion}>
              <Icon name="sparkles-outline" size={16} /><Text style={formStyles.suggestionText}>
                {autoFilled ? `Đã điền theo lịch sử · ${categoryFullName(suggestion, categories)}` : `Gợi ý theo lịch sử · ${categoryFullName(suggestion, categories)}`}</Text>
            </Pressable>}
          </View>}
          <View style={[formStyles.noteCard, surface, noteFocused && { borderColor: palette.accent, borderWidth: 2 }]}>
            <Icon name="document-text-outline" size={20} color={noteFocused ? colors.green : colors.muted} />
            <TextInput accessibilityLabel="Diễn giải" value={note} onChangeText={value => {
              setNote(value); setSuggested(null); setAutoFilled(false);
              if (!manualCategory.current) setCategory('');
            }} onFocus={() => { setKeypadOpen(false); setNoteFocused(true); }} onBlur={() => setNoteFocused(false)}
              placeholder="Diễn giải · ví dụ Cà phê sáng"
              placeholderTextColor={colors.muted} maxLength={250} style={formStyles.noteInput} />
          </View>
          <View style={[formStyles.detailCard, surface]}>
            <View style={formStyles.fundRow}><Icon name="wallet-outline" size={19} />
              <Text style={formStyles.fundName}>{fund.name}</Text></View>
            <Options label={kind === 'transfer' ? 'Nguồn chuyển' : 'Nguồn tiền'} value={account}
              options={sourceChoices(previous?.accountId)} onChange={value => {
                setAccount(value); if (value === target) setTarget('');
              }} />
            {kind === 'transfer' && <><Options label="Nguồn nhận" value={target} onChange={setTarget}
              options={sourceChoices(previous?.targetAccountId).filter(row => row.value !== account)} />
              {active.length < 2 && !previous && <Text style={{ color: colors.muted }}>Chuyển tiền cần hai nguồn tiền trong cùng quỹ.</Text>}</>}
            <View style={formStyles.quickDates}>
              {[{ label: 'Hôm nay', value: todayDate }, { label: 'Hôm qua', value: yesterdayDate }].map(item =>
                <MotionPressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: date === item.value }}
                  onPress={() => setDate(item.value)} scaleTo={0.95}
                  style={[formStyles.quickDateChip, { borderColor: palette.border }, date === item.value && { borderColor: palette.accent, backgroundColor: palette.accent }]}>
                  <Text style={[formStyles.quickDateText, date === item.value && formStyles.quickDateTextActive]}>{item.label}</Text>
                </MotionPressable>)}
            </View>
            <DateField label="Ngày giao dịch" value={date} onChange={setDate} />
          </View>
          <ErrorNote error={error} />
          <Action label={previous ? 'Lưu thay đổi' : 'Lưu giao dịch'} icon="checkmark" loading={busy} onPress={() => void save()} />
        </ScrollView>
        {keypadOpen && <View style={[formStyles.keypad, pillSurface]}>
          <View style={formStyles.keypadGrid}>{[
            'AC', '÷', '×', 'backspace', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', '=', '0', '000', '00', 'done',
          ].map(key => <Pressable key={key} accessibilityRole="button"
            accessibilityLabel={key === 'backspace' ? 'Xóa một số' : key === 'done' ? 'Xong' : key}
            onPress={() => pressKey(key)}
            style={({ pressed }) => [formStyles.key, { backgroundColor: palette.light }, key === 'done' && { backgroundColor: palette.accent }, pressed && formStyles.keyPressed]}>
            <Text style={[formStyles.keyText, key === 'done' && formStyles.doneKeyText]}>
              {key === 'backspace' ? '⌫' : key === 'done' ? 'Xong' : key}</Text>
          </Pressable>)}</View>
        </View>}
      </KeyboardAvoidingView>
    </View>}
  </Animated.View>;
}

function QuickCategoryForm({ fund, kind, categories, close, created }: {
  fund: Fund; kind: 'income' | 'expense'; categories: Category[]; close: () => void; created: (row: Category) => void;
}) {
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAllPresets, setShowAllPresets] = useState(false);
  const parentOptions = categories.filter(row => row.kind === kind && !row.parentId && !row.archivedAt);
  const presets = categoryPresets.filter(preset => preset.kind === kind && !categories.some(existing =>
    existing.kind === kind && existing.name.trim().toLocaleLowerCase('vi') === preset.name.toLocaleLowerCase('vi')));

  function pickPreset(preset: typeof categoryPresets[number]) {
    setName(preset.name);
    const targetParent = preset.parentName ?? suggestParentName(preset.name, kind);
    if (targetParent) {
      const matched = parentOptions.find(row => row.name.trim().toLocaleLowerCase('vi') === targetParent.toLocaleLowerCase('vi'));
      setParentId(matched?.id ?? '');
    } else {
      setParentId('');
    }
  }

  async function save() {
    if (!name.trim()) {
      setError('Nhập tên danh mục.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const row = await api<Category>(`/funds/${fund.id}/categories`, 'POST', {
        name: name.trim(), kind, parentId: parentId || null, archived: false,
      });
      created(row);
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }

  return <View style={formStyles.quickSheet}>
    <View style={formStyles.quickHeader}>
      <MotionPressable accessibilityRole="button" accessibilityLabel="Quay lại" disabled={busy} onPress={close} scaleTo={0.92} style={formStyles.headerSide}>
        <Icon name="arrow-back" size={23} color={colors.ink} /></MotionPressable>
      <Text accessibilityRole="header" style={formStyles.quickTitle}>Thêm danh mục {kindLabel[kind].toLowerCase()}</Text>
      <View style={formStyles.headerSide} />
    </View>
    <KeyboardAvoidingView style={formStyles.entryBody} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={formStyles.quickBody} keyboardShouldPersistTaps="handled">
        <FadeSlide offset={10} style={{ gap: 16 }}>
        {presets.length > 0 && <View style={formStyles.presetSection}>
          <View style={formStyles.presetHeader}><Text style={formStyles.sectionTitle}>Chọn nhanh danh mục</Text>
            {presets.length > 6 && <Pressable accessibilityRole="button" onPress={() => setShowAllPresets(!showAllPresets)} style={formStyles.textButton}>
              <Text style={formStyles.showAll}>{showAllPresets ? 'Thu gọn' : 'Tất cả ›'}</Text></Pressable>}</View>
          <View style={formStyles.presetGrid}>{presets.slice(0, showAllPresets ? undefined : 6).map(preset =>
            <Pressable key={preset.name} accessibilityRole="button" accessibilityLabel={`Chọn ${preset.name}`}
              accessibilityState={{ selected: name === preset.name }} onPress={() => pickPreset(preset)}
              style={[formStyles.presetTile, name === preset.name && formStyles.presetTileSelected]}>
              <CategoryIcon name={preset.name} kind={preset.kind} size={38} />
              <Text numberOfLines={2} style={formStyles.presetLabel}>{preset.name}</Text>
            </Pressable>)}</View>
        </View>}
        <Field label="Tên danh mục" value={name} onChangeText={setName} maxLength={100} placeholder="Ví dụ Quà tặng, Thú cưng…" />
        {parentOptions.length > 0 && <Options label="Thuộc nhóm (tùy chọn)" value={parentId} onChange={setParentId}
          options={[{ value: '', label: 'Là nhóm chính' }, ...parentOptions.map(row => ({ value: row.id, label: row.name }))]} />}
        {Boolean(name.trim()) && <View style={formStyles.categoryPreview}>
          <CategoryIcon name={name} kind={kind} size={34} />
          <Text style={{ color: colors.muted, fontSize: 12 }}>Biểu tượng của danh mục này</Text></View>}
        <ErrorNote error={error} />
        <Action label="Lưu danh mục" loading={busy} icon="checkmark" onPress={() => void save()} />
        </FadeSlide>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const formStyles = StyleSheet.create({
  entryOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 12, backgroundColor: colors.paper },
  entryPage: { flex: 1, backgroundColor: colors.paper },
  entryHeader: { minHeight: 62, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  headerSide: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  headerPillBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', ...glassPillSurface },
  headerSaveBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', ...glassDarkSurface },
  kindDropdown: { minHeight: 44, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderRadius: 999, ...glassPillSurface },
  kindDropdownText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  kindMenu: { marginHorizontal: 64, borderRadius: 20, paddingHorizontal: 14, zIndex: 3, ...glassSurface },
  kindMenuItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kindMenuText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  entryBody: { flex: 1, zIndex: 1 },
  entryScroll: { padding: 16, paddingTop: 6, paddingBottom: 108, gap: 10, width: '100%', maxWidth: 640, alignSelf: 'center' },
  prefillBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  prefillBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#047857', lineHeight: 17 },
  kindSwitch: { flexDirection: 'row', gap: 8, padding: 4, borderRadius: 16, backgroundColor: colors.light },
  kindOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 12 },
  kindSelected: { backgroundColor: colors.white },
  kindText: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  kindTextSelected: { color: colors.ink },
  amountCard: { borderRadius: 24, alignItems: 'center', justifyContent: 'center', minHeight: 88, padding: space.sm, gap: 2, ...glassSurface },
  amountLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  amountDisplay: { color: colors.ink, fontSize: 32, fontWeight: '700', letterSpacing: -0.9 },
  amountLine: { width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  amountInput: { color: colors.ink, fontSize: 32, fontWeight: '500', textAlign: 'right', padding: 0 },
  amountUnit: { color: colors.ink, fontSize: 26, fontWeight: '700' },
  amountHint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  categoryCard: { borderRadius: 24, padding: 14, gap: space.xs, ...glassSurface },
  categoryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  textButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  categoryPrompt: { color: colors.ink, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  categoryDivider: { height: 1, backgroundColor: colors.hairline },
  frequentTitle: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: colors.light,
    borderRadius: 14, paddingHorizontal: space.sm, minHeight: 44 },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 8 },
  clearSearch: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  searchEmpty: { color: colors.muted, fontSize: 13, textAlign: 'center', paddingVertical: space.xs },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  showAll: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  categoryItem: { width: '25%', minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 3, borderRadius: 14 },
  categoryIconWrap: { borderRadius: 14, padding: 2, borderWidth: 1.5, borderColor: 'transparent' },
  favoriteStar: { position: 'absolute', top: 0, right: -6 },
  categorySelected: { borderColor: colors.green, backgroundColor: colors.light },
  categoryIcon: { width: 35, height: 35, borderRadius: 11, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  categoryAddIcon: { width: 39, height: 39, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.green,
    backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  categoryName: { color: colors.ink, fontSize: 11, fontWeight: '500', textAlign: 'center' },
  categorySubName: { color: colors.muted, fontSize: 9, textAlign: 'center' },
  categoryGroupList: { gap: 10 },
  categoryGroup: { gap: 6 },
  categoryParentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 14, backgroundColor: colors.light },
  categoryParentRowSelected: { backgroundColor: colors.green },
  categoryParentName: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '700' },
  categoryParentCount: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  categoryChildGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 14 },
  categoryChildChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  categoryChildChipSelected: { borderColor: colors.green, backgroundColor: colors.green },
  categoryChildText: { color: colors.ink, fontSize: 12, fontWeight: '500' },
  categoryChildTextSelected: { color: colors.white, fontWeight: '600' },
  categoryAddBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.green, backgroundColor: colors.light },
  categoryAddBarText: { color: colors.green, fontSize: 13, fontWeight: '600' },
  detailCard: { borderRadius: 24, padding: space.md, gap: space.sm, ...glassSurface },
  quickDates: { flexDirection: 'row', gap: space.xs },
  quickDateChip: { minHeight: 38, paddingHorizontal: space.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  quickDateChipActive: { borderColor: colors.green, backgroundColor: colors.green },
  quickDateText: { fontSize: 13, fontWeight: '500', color: colors.muted },
  quickDateTextActive: { color: colors.white, fontWeight: '600' },
  fundRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fundName: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  noteCard: { minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 20, ...glassSurface },
  noteCardFocused: { borderColor: colors.green, borderWidth: 2 },
  noteInput: { flex: 1, minHeight: 48, fontSize: 14, lineHeight: 20, color: colors.ink, paddingVertical: 8 },
  pressedSoft: { opacity: 0.72 },
  keyPressed: { backgroundColor: colors.light },
  quickSheet: { flex: 1, backgroundColor: colors.paper },
  quickHeader: { minHeight: 56, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: colors.hairline, backgroundColor: colors.paper },
  quickTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  quickBody: { padding: 16, paddingBottom: 108, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  keypad: { marginHorizontal: 12, marginBottom: 88, borderRadius: 24, padding: 6, ...glassPillSurface },
  keypadGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  key: { width: '24%', flexGrow: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.light },
  keyText: { color: colors.ink, fontSize: 20, fontWeight: '600' },
  doneKey: { backgroundColor: colors.green },
  doneKeyText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  suggestion: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  suggestionText: { color: colors.green, fontSize: 12, flex: 1 },
  presetSection: { backgroundColor: colors.white, borderRadius: 19, padding: 15, gap: 12 },
  presetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  presetTile: { width: '31%', minHeight: 83, borderWidth: 1, borderColor: colors.border, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center', padding: 5, gap: 6 },
  presetTileSelected: { borderColor: colors.green, backgroundColor: colors.light },
  presetLabel: { fontSize: 12, fontWeight: '500', color: colors.ink, textAlign: 'center' },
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
  const categoryRow = item.type === 'category' ? item.row : undefined;
  const [name, setName] = useState(row?.name ?? '');
  const [kind, setKind] = useState<string>(row?.kind ?? (item.type === 'account' ? 'cash' : 'expense'));
  const [parentId, setParentId] = useState(categoryRow?.parentId ?? '');
  const [opening, setOpening] = useState(account?.openingBalance ?? '0');
  const [openingOn, setOpeningOn] = useState(account?.openingOn ?? today());
  const [archived, setArchived] = useState(Boolean(row?.archivedAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAllPresets, setShowAllPresets] = useState(false);
  const subject = item.type === 'account' ? 'nguồn tiền' : 'danh mục';
  const childCount = item.type === 'category' && categoryRow
    ? categories.filter(existing => existing.parentId === categoryRow.id).length
    : 0;
  const parentOptions = item.type === 'category'
    ? categories.filter(existing => existing.kind === kind && !existing.parentId && existing.id !== categoryRow?.id && (!existing.archivedAt || existing.id === parentId))
    : [];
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
      const payload = item.type === 'account'
        ? { name, kind, openingBalance, openingOn, archived }
        : row
          ? { name, kind, archived, parentId: parentId || null, clearParent: !parentId }
          : { name, kind, parentId: parentId || null, archived };
      await api(row ? `${base}/${row.id}` : base, row ? 'PATCH' : 'POST', payload);
      saved();
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title={`${row ? 'Sửa' : 'Thêm'} ${subject}`} close={close} busy={busy}>
    {item.type === 'category' && !row && <Options label="Loại" value={kind} onChange={value => { setKind(value); setParentId(''); setShowAllPresets(false); }} options={categoriesByKind} />}
    {item.type === 'category' && !row && presets.length > 0 && <View style={formStyles.presetSection}>
      <View style={formStyles.presetHeader}><Text style={formStyles.sectionTitle}>Chọn nhanh danh mục</Text>
        {presets.length > 6 && <Pressable accessibilityRole="button" onPress={() => setShowAllPresets(!showAllPresets)} style={formStyles.textButton}>
          <Text style={formStyles.showAll}>{showAllPresets ? 'Thu gọn' : 'Tất cả ›'}</Text></Pressable>}</View>
      <View style={formStyles.presetGrid}>{presets.slice(0, showAllPresets ? undefined : 6).map(preset =>
        <Pressable key={preset.name} accessibilityRole="button" accessibilityLabel={`Chọn ${preset.name}`}
          accessibilityState={{ selected: name === preset.name }} onPress={() => {
            setName(preset.name);
            const targetParent = preset.parentName ?? suggestParentName(preset.name, kind === 'income' ? 'income' : 'expense');
            if (targetParent) {
              const matched = parentOptions.find(existing => existing.name.trim().toLocaleLowerCase('vi') === targetParent.toLocaleLowerCase('vi'));
              setParentId(matched?.id ?? '');
            } else {
              setParentId('');
            }
          }}
          style={[formStyles.presetTile, name === preset.name && formStyles.presetTileSelected]}>
          <CategoryIcon name={preset.name} kind={preset.kind} size={38} />
          <Text numberOfLines={2} style={formStyles.presetLabel}>{preset.name}</Text>
        </Pressable>)}</View>
    </View>}
    <Field label="Tên" value={name} onChangeText={setName} maxLength={100} />
    {item.type === 'category' && (childCount > 0
      ? <Text style={{ color: colors.muted, fontSize: 13 }}>Đang là nhóm chính ({childCount} mục con).</Text>
      : parentOptions.length > 0
        ? <Options label="Thuộc nhóm" value={parentId} onChange={setParentId}
            options={[{ value: '', label: 'Là nhóm chính' }, ...parentOptions.map(existing => ({ value: existing.id, label: existing.name }))]} />
        : null)}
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

export function RenameFundForm({ fund, close, saved }: { fund: Fund; close: () => void; saved: (fund: Fund) => void }) {
  const [name, setName] = useState(fund.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trimmed = name.trim();
  async function save() {
    setBusy(true);
    setError('');
    try { saved(await api<Fund>(`/funds/${fund.id}`, 'PATCH', { name: trimmed })); }
    catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <Sheet title="Đổi tên quỹ" close={close} busy={busy}>
    <Field label="Tên quỹ mới" value={name} onChangeText={setName} maxLength={100} placeholder="Ví dụ Quỹ gia đình" />
    <ErrorNote error={error} />
    <Action label="Lưu tên quỹ" icon="checkmark" loading={busy} disabled={!trimmed || trimmed === fund.name} onPress={() => void save()} />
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
