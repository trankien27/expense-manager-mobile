import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { motion, MotionPressable, useReduceMotion } from './motion';
import { useTheme } from './theme';
import type { ThemePalette } from './theme';
import { colors, Icon } from './ui';
import type { IconName } from './ui';

export type DockTab = 'overview' | 'accounts' | 'history' | 'report' | 'settings';

export type TabBarStyleId =
  | 'floating-pill'
  | 'classic-ios'
  | 'raised-fab'
  | 'material-pill'
  | 'top-line'
  | 'dark-capsule'
  | 'active-chip'
  | 'split-dock'
  | 'minimal-dot'
  | 'segmented-card';

export type TabBarStyleMeta = {
  id: TabBarStyleId;
  label: string;
  subtitle: string;
};

export const tabBarStyles: readonly TabBarStyleMeta[] = [
  { id: 'floating-pill', label: 'Viên thuốc nổi', subtitle: 'Liquid pill trượt mượt' },
  { id: 'classic-ios', label: 'Cổ điển iOS', subtitle: 'Gắn đáy phẳng, rõ ràng' },
  { id: 'raised-fab', label: 'Nút + nhô cao', subtitle: 'FAB nổi bật kiểu Momo' },
  { id: 'material-pill', label: 'Material You', subtitle: 'Viên thuốc bọc icon M3' },
  { id: 'top-line', label: 'Gạch đỉnh', subtitle: 'Thanh chỉ báo viền trên' },
  { id: 'dark-capsule', label: 'Viên nang tối', subtitle: 'Nền tối sang kiểu Fintech' },
  { id: 'active-chip', label: 'Nhãn mở rộng', subtitle: 'Tab chọn hiện tên ngang' },
  { id: 'split-dock', label: 'Tách cụm FAB', subtitle: '4 tab trái + nút tròn phải' },
  { id: 'minimal-dot', label: 'Tối giản chấm', subtitle: 'Chỉ icon & chấm nhỏ' },
  { id: 'segmented-card', label: 'Thẻ phân khối', subtitle: 'Ô chọn nổi bật kiểu Bento' },
];

const validStyleIds = new Set<string>(tabBarStyles.map(item => item.id));
const storageKey = 'chi_tieu_tab_bar_style_v1';
let currentStyleId: TabBarStyleId = 'floating-pill';
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

export function getTabBarStyleId(): TabBarStyleId {
  return currentStyleId;
}

export function setTabBarStyleId(next: TabBarStyleId) {
  if (next === currentStyleId) return;
  currentStyleId = next;
  notifyListeners();
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, next);
    } else {
      void SecureStore.setItemAsync(storageKey, next).catch(() => {});
    }
  } catch { /* Non-fatal preference save failure. */ }
}

export async function loadSavedTabBarStyle(): Promise<TabBarStyleId> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null)
      : await SecureStore.getItemAsync(storageKey);
    if (raw && validStyleIds.has(raw)) {
      const next = raw as TabBarStyleId;
      if (next !== currentStyleId) {
        currentStyleId = next;
        notifyListeners();
      }
      return next;
    }
  } catch { /* Use default tab bar style. */ }
  return currentStyleId;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTabBarStyle(): TabBarStyleId {
  return useSyncExternalStore(subscribe, getTabBarStyleId, getTabBarStyleId);
}

type DockItem = {
  id: Exclude<DockTab, 'history'> | 'entry';
  label: string;
  icon: IconName;
  activeIcon: IconName;
};

const dockItems: readonly DockItem[] = [
  { id: 'overview', label: 'Tổng quan', icon: 'home-outline', activeIcon: 'home' },
  { id: 'accounts', label: 'Ví', icon: 'wallet-outline', activeIcon: 'wallet' },
  { id: 'entry', label: 'Ghi chép', icon: 'add', activeIcon: 'add' },
  { id: 'report', label: 'Báo cáo', icon: 'pie-chart-outline', activeIcon: 'pie-chart' },
  { id: 'settings', label: 'Khác', icon: 'grid-outline', activeIcon: 'grid' },
];

const splitNavItems = dockItems.filter(item => item.id !== 'entry');

export type BottomTabBarProps = {
  tab: DockTab;
  entryActive?: boolean;
  changeTab: (next: DockTab) => void;
  canRecord: boolean;
  hasUpdate?: boolean;
  openEntry: () => void;
};

export function BottomTabBar(props: BottomTabBarProps) {
  const styleId = useTabBarStyle();
  switch (styleId) {
    case 'classic-ios':
      return <ClassicIosBar {...props} />;
    case 'raised-fab':
      return <RaisedFabBar {...props} />;
    case 'material-pill':
      return <MaterialPillBar {...props} />;
    case 'top-line':
      return <TopLineBar {...props} />;
    case 'dark-capsule':
      return <DarkCapsuleBar {...props} />;
    case 'active-chip':
      return <ActiveChipBar {...props} />;
    case 'split-dock':
      return <SplitDockBar {...props} />;
    case 'minimal-dot':
      return <MinimalDotBar {...props} />;
    case 'segmented-card':
      return <SegmentedCardBar {...props} />;
    case 'floating-pill':
    default:
      return <FloatingPillBar {...props} />;
  }
}

function useSlidingIndex(activeIndex: number, itemCount: number) {
  const reduced = useReduceMotion();
  const [innerWidth, setInnerWidth] = useState(0);
  const [slideX] = useState(() => new Animated.Value(0));
  const slotWidth = innerWidth > 0 ? innerWidth / itemCount : 0;

  useEffect(() => {
    if (slotWidth <= 0 || activeIndex < 0) return;
    const target = activeIndex * slotWidth;
    if (reduced) {
      slideX.setValue(target);
      return;
    }
    Animated.spring(slideX, { toValue: target, ...motion.liquidSpring }).start();
  }, [activeIndex, reduced, slideX, slotWidth]);

  return { slotWidth, slideX, setInnerWidth };
}

/* 1. Floating Pill (Liquid Pill) */
function FloatingPillBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, pillSurface, darkSurface } = useTheme();
  const activeIndex = entryActive ? -1 : dockItems.findIndex(item => item.id === tab);
  const { slotWidth, slideX, setInnerWidth } = useSlidingIndex(activeIndex, dockItems.length);

  return <View style={styles.floatingWrap}>
    <View style={[styles.floatingBar, pillSurface]}>
      <View style={styles.rowInner} onLayout={event => setInnerWidth(event.nativeEvent.layout.width)}>
        {slotWidth > 0 && activeIndex >= 0 && (
          <Animated.View pointerEvents="none"
            style={[styles.floatingPill, { backgroundColor: palette.blush, width: slotWidth, transform: [{ translateX: slideX }] }]} />
        )}
        {dockItems.map(item => {
          if (item.id === 'entry') {
            return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
              accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
              onPress={openEntry} scaleTo={0.9} style={[styles.dockItem, !canRecord && styles.disabled]}>
              <View style={[styles.centerPlus, darkSurface, entryActive && styles.centerPlusActive]}>
                <Icon name="add" size={24} color={colors.white} />
              </View>
            </MotionPressable>;
          }
          const tabId = item.id;
          const selected = !entryActive && tabId === tab;
          return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
            accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.dockItem}>
            <Icon name={selected ? item.activeIcon : item.icon} size={20} color={selected ? palette.accent : palette.muted} />
            {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: palette.accent }]} />}
            <Text numberOfLines={1} style={[styles.dockLabel, { color: palette.muted }, selected && { color: palette.accent, fontWeight: '700' }]}>{item.label}</Text>
          </MotionPressable>;
        })}
      </View>
    </View>
  </View>;
}

/* 2. Classic iOS (Flat Docked) */
function ClassicIosBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette } = useTheme();
  const barBg = Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.96)';

  return <View style={[styles.dockedWrap, { backgroundColor: barBg, borderTopColor: palette.border }]}>
    <View style={styles.dockedRow}>
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
            onPress={openEntry} scaleTo={0.92} style={[styles.dockedItem, !canRecord && styles.disabled]}>
            <View style={[styles.classicPlus, { backgroundColor: palette.accent }, entryActive && styles.centerPlusActive]}>
              <Icon name="add" size={22} color={colors.white} />
            </View>
          </MotionPressable>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.dockedItem}>
          <Icon name={selected ? item.activeIcon : item.icon} size={22} color={selected ? palette.accent : palette.muted} />
          {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: palette.accent }]} />}
          <Text numberOfLines={1} style={[styles.dockLabel, { color: palette.muted }, selected && { color: palette.accent, fontWeight: '700' }]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* 3. Center Raised FAB (Momo / Money Lover style) */
function RaisedFabBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, darkSurface } = useTheme();
  const barBg = '#FFFFFF';

  return <View style={styles.raisedWrap}>
    <View style={[styles.raisedBar, { backgroundColor: barBg, borderTopColor: palette.border }]}>
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <View key={item.id} style={styles.raisedFabSlot}>
            <MotionPressable accessibilityRole="button" accessibilityLabel={item.label}
              accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
              onPress={openEntry} scaleTo={0.9} style={[styles.raisedFabRing, { backgroundColor: palette.paper }, !canRecord && styles.disabled]}>
              <View style={[styles.raisedFabBtn, darkSurface, entryActive && styles.centerPlusActive]}>
                <Icon name="add" size={28} color={colors.white} />
              </View>
            </MotionPressable>
            <Text numberOfLines={1} style={[styles.dockLabel, { color: entryActive ? palette.accent : palette.muted, marginTop: 22 }]}>{item.label}</Text>
          </View>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.dockedItem}>
          <Icon name={selected ? item.activeIcon : item.icon} size={21} color={selected ? palette.accent : palette.muted} />
          {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: palette.accent }]} />}
          <Text numberOfLines={1} style={[styles.dockLabel, { color: palette.muted }, selected && { color: palette.accent, fontWeight: '700' }]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* 4. Material You (M3 Indicator Pill around icon) */
function MaterialPillBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette } = useTheme();
  const barBg = '#FFFFFF';

  return <View style={[styles.dockedWrap, { backgroundColor: barBg, borderTopColor: palette.border }]}>
    <View style={styles.m3Row}>
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
            onPress={openEntry} scaleTo={0.9} style={[styles.m3Item, !canRecord && styles.disabled]}>
            <View style={[styles.m3Fab, { backgroundColor: palette.accent }, entryActive && styles.centerPlusActive]}>
              <Icon name="add" size={24} color={colors.white} />
            </View>
          </MotionPressable>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.m3Item}>
          <View style={[styles.m3Indicator, selected && { backgroundColor: palette.blush }]}>
            <Icon name={selected ? item.activeIcon : item.icon} size={20} color={selected ? palette.deep : palette.muted} />
            {item.id === 'settings' && hasUpdate && <View style={[styles.m3UpdateDot, { backgroundColor: palette.accent }]} />}
          </View>
          <Text numberOfLines={1} style={[styles.m3Label, { color: palette.muted }, selected && { color: palette.ink, fontWeight: '700' }]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* 5. Top Line Indicator (Sliding Top Bar) */
function TopLineBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, darkSurface } = useTheme();
  const activeIndex = entryActive ? -1 : dockItems.findIndex(item => item.id === tab);
  const { slotWidth, slideX, setInnerWidth } = useSlidingIndex(activeIndex, dockItems.length);
  const indicatorWidth = Math.max(0, Math.min(36, slotWidth * 0.52));

  return <View style={[styles.dockedWrap, { backgroundColor: '#FFFFFF', borderTopColor: palette.hairline }]}>
    <View style={styles.topLineInner} onLayout={event => setInnerWidth(event.nativeEvent.layout.width)}>
      {slotWidth > 0 && activeIndex >= 0 && (
        <Animated.View pointerEvents="none"
          style={[
            styles.topLineIndicator,
            {
              backgroundColor: palette.accent,
              width: indicatorWidth,
              left: (slotWidth - indicatorWidth) / 2,
              transform: [{ translateX: slideX }],
            },
          ]} />
      )}
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
            onPress={openEntry} scaleTo={0.9} style={[styles.dockedItem, !canRecord && styles.disabled]}>
            <View style={[styles.topLinePlus, darkSurface, entryActive && styles.centerPlusActive]}>
              <Icon name="add" size={22} color={colors.white} />
            </View>
          </MotionPressable>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.dockedItem}>
          <Icon name={selected ? item.activeIcon : item.icon} size={21} color={selected ? palette.accent : palette.muted} />
          {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: palette.accent }]} />}
          <Text numberOfLines={1} style={[styles.dockLabel, { color: palette.muted }, selected && { color: palette.accent, fontWeight: '700' }]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* 6. Dark Capsule (Fintech Dark Island) */
function DarkCapsuleBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette } = useTheme();
  const activeIndex = entryActive ? -1 : dockItems.findIndex(item => item.id === tab);
  const { slotWidth, slideX, setInnerWidth } = useSlidingIndex(activeIndex, dockItems.length);

  return <View style={styles.floatingWrap}>
    <View style={styles.darkCapsuleBar}>
      <View style={styles.rowInner} onLayout={event => setInnerWidth(event.nativeEvent.layout.width)}>
        {slotWidth > 0 && activeIndex >= 0 && (
          <Animated.View pointerEvents="none"
            style={[styles.darkCapsulePill, { width: slotWidth, transform: [{ translateX: slideX }] }]} />
        )}
        {dockItems.map(item => {
          if (item.id === 'entry') {
            return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
              accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
              onPress={openEntry} scaleTo={0.9} style={[styles.dockItem, !canRecord && styles.disabled]}>
              <View style={[styles.centerPlus, { backgroundColor: palette.accent }, entryActive && styles.centerPlusActive]}>
                <Icon name="add" size={24} color={colors.white} />
              </View>
            </MotionPressable>;
          }
          const tabId = item.id;
          const selected = !entryActive && tabId === tab;
          return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
            accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.dockItem}>
            <Icon name={selected ? item.activeIcon : item.icon} size={20} color={selected ? colors.white : 'rgba(255,255,255,0.52)'} />
            {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: palette.accent }]} />}
            <Text numberOfLines={1} style={[styles.dockLabel, { color: selected ? colors.white : 'rgba(255,255,255,0.52)' }, selected && { fontWeight: '700' }]}>{item.label}</Text>
          </MotionPressable>;
        })}
      </View>
    </View>
  </View>;
}

/* 7. Active Expanding Chip (Bubble Nav) */
function ActiveChipBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, pillSurface, darkSurface } = useTheme();

  return <View style={styles.floatingWrap}>
    <View style={[styles.activeChipBar, pillSurface]}>
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
            onPress={openEntry} scaleTo={0.9} style={[styles.chipPlusWrap, !canRecord && styles.disabled]}>
            <View style={[styles.chipPlusBtn, darkSurface, entryActive && styles.centerPlusActive]}>
              <Icon name="add" size={22} color={colors.white} />
            </View>
          </MotionPressable>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94}
          style={[styles.chipTab, selected && [styles.chipTabActive, { backgroundColor: palette.blush }]]}>
          <View style={styles.iconBox}>
            <Icon name={selected ? item.activeIcon : item.icon} size={20} color={selected ? palette.accent : palette.muted} />
            {item.id === 'settings' && hasUpdate && <View style={[styles.inlineUpdateDot, { backgroundColor: palette.accent }]} />}
          </View>
          {selected && <Text numberOfLines={1} style={[styles.chipLabel, { color: palette.accent }]}>{item.label}</Text>}
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* 8. Split Dock (4-tab pill left + detached circular FAB right) */
function SplitDockBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, pillSurface, darkSurface } = useTheme();
  const activeIndex = entryActive ? -1 : splitNavItems.findIndex(item => item.id === tab);
  const { slotWidth, slideX, setInnerWidth } = useSlidingIndex(activeIndex, splitNavItems.length);

  return <View style={[styles.floatingWrap, styles.splitRow]}>
    <View style={[styles.splitMainPill, pillSurface]}>
      <View style={styles.rowInner} onLayout={event => setInnerWidth(event.nativeEvent.layout.width)}>
        {slotWidth > 0 && activeIndex >= 0 && (
          <Animated.View pointerEvents="none"
            style={[styles.floatingPill, { backgroundColor: palette.blush, width: slotWidth, transform: [{ translateX: slideX }] }]} />
        )}
        {splitNavItems.map(item => {
          const tabId = item.id as Exclude<DockTab, 'history'>;
          const selected = !entryActive && tabId === tab;
          return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
            accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94} style={styles.splitItem}>
            <Icon name={selected ? item.activeIcon : item.icon} size={20} color={selected ? palette.accent : palette.muted} />
            {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: palette.accent }]} />}
            <Text numberOfLines={1} style={[styles.dockLabel, { color: palette.muted }, selected && { color: palette.accent, fontWeight: '700' }]}>{item.label}</Text>
          </MotionPressable>;
        })}
      </View>
    </View>
    <MotionPressable accessibilityRole="button" accessibilityLabel="Ghi chép"
      accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
      onPress={openEntry} scaleTo={0.9} style={[styles.splitFab, darkSurface, entryActive && styles.centerPlusActive, !canRecord && styles.disabled]}>
      <Icon name="add" size={26} color={colors.white} />
    </MotionPressable>
  </View>;
}

/* 9. Minimal Dot (Icon-only + accent dot) */
function MinimalDotBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, pillSurface, darkSurface } = useTheme();

  return <View style={styles.minimalWrap}>
    <View style={[styles.minimalBar, pillSurface]}>
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
            onPress={openEntry} scaleTo={0.9} style={[styles.minimalItem, !canRecord && styles.disabled]}>
            <View style={[styles.squirclePlus, darkSurface, entryActive && styles.centerPlusActive]}>
              <Icon name="add" size={22} color={colors.white} />
            </View>
          </MotionPressable>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.92} style={styles.minimalItem}>
          <Icon name={selected ? item.activeIcon : item.icon} size={22} color={selected ? palette.accent : palette.muted} />
          {item.id === 'settings' && hasUpdate && <View style={[styles.minimalUpdateDot, { backgroundColor: palette.accent }]} />}
          <View style={[styles.minimalDot, { backgroundColor: selected ? palette.accent : 'transparent' }]} />
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* 10. Segmented Bento Card (Solid accent active tile) */
function SegmentedCardBar({ tab, entryActive = false, changeTab, canRecord, hasUpdate, openEntry }: BottomTabBarProps) {
  const { palette, pillSurface } = useTheme();

  return <View style={styles.floatingWrap}>
    <View style={[styles.bentoBar, pillSurface, { borderColor: palette.border }]}>
      {dockItems.map(item => {
        if (item.id === 'entry') {
          return <MotionPressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ disabled: !canRecord, selected: entryActive }} disabled={!canRecord}
            onPress={openEntry} scaleTo={0.92}
            style={[
              styles.bentoItem,
              { backgroundColor: entryActive ? palette.deep : palette.blush },
              !canRecord && styles.disabled,
            ]}>
            <Icon name="add" size={22} color={entryActive ? colors.white : palette.accent} />
            <Text numberOfLines={1} style={[styles.dockLabel, { color: entryActive ? colors.white : palette.accent, fontWeight: '700' }]}>Thêm</Text>
          </MotionPressable>;
        }
        const tabId = item.id;
        const selected = !entryActive && tabId === tab;
        return <MotionPressable key={tabId} accessibilityRole="tab" accessibilityLabel={item.label}
          accessibilityState={{ selected }} onPress={() => changeTab(tabId)} scaleTo={0.94}
          style={[styles.bentoItem, selected && { backgroundColor: palette.hero }]}>
          <Icon name={selected ? item.activeIcon : item.icon} size={19} color={selected ? colors.white : palette.muted} />
          {item.id === 'settings' && hasUpdate && <View style={[styles.updateDot, { backgroundColor: selected ? colors.white : palette.accent }]} />}
          <Text numberOfLines={1} style={[styles.dockLabel, { color: selected ? colors.white : palette.muted }, selected && { fontWeight: '700' }]}>{item.label}</Text>
        </MotionPressable>;
      })}
    </View>
  </View>;
}

/* Visual miniature preview for Settings picker */
export function TabBarPreview({ styleId, palette }: { styleId: TabBarStyleId; palette: ThemePalette }) {
  const mutedDot = `${palette.muted}55`;
  switch (styleId) {
    case 'classic-ios':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.dockedBar, { borderTopColor: palette.border }]}>
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: palette.accent }]} /><View style={[previewStyles.line, { backgroundColor: palette.accent }]} /></View>
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: mutedDot }]} /><View style={[previewStyles.line, { backgroundColor: mutedDot }]} /></View>
          <View style={[previewStyles.fabSm, { backgroundColor: palette.accent }]} />
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: mutedDot }]} /><View style={[previewStyles.line, { backgroundColor: mutedDot }]} /></View>
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: mutedDot }]} /><View style={[previewStyles.line, { backgroundColor: mutedDot }]} /></View>
        </View>
      </View>;

    case 'raised-fab':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.dockedBar, { borderTopColor: palette.border }]}>
          <View style={[previewStyles.dot, { backgroundColor: palette.accent }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.raisedRing, { backgroundColor: palette.light }]}>
            <View style={[previewStyles.fabMd, { backgroundColor: palette.hero }]} />
          </View>
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
        </View>
      </View>;

    case 'material-pill':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.dockedBar, { borderTopColor: palette.border }]}>
          <View style={previewStyles.miniCol}>
            <View style={[previewStyles.m3Pill, { backgroundColor: palette.blush }]}><View style={[previewStyles.dotSm, { backgroundColor: palette.deep }]} /></View>
            <View style={[previewStyles.line, { backgroundColor: palette.ink }]} />
          </View>
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: mutedDot }]} /><View style={[previewStyles.line, { backgroundColor: mutedDot }]} /></View>
          <View style={[previewStyles.m3Fab, { backgroundColor: palette.accent }]} />
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: mutedDot }]} /><View style={[previewStyles.line, { backgroundColor: mutedDot }]} /></View>
          <View style={previewStyles.miniCol}><View style={[previewStyles.dot, { backgroundColor: mutedDot }]} /><View style={[previewStyles.line, { backgroundColor: mutedDot }]} /></View>
        </View>
      </View>;

    case 'top-line':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.dockedBar, { borderTopColor: palette.hairline }]}>
          <View style={[previewStyles.topLine, { backgroundColor: palette.accent }]} />
          <View style={[previewStyles.dot, { backgroundColor: palette.accent }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.fabSm, { backgroundColor: palette.hero }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
        </View>
      </View>;

    case 'dark-capsule':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={previewStyles.darkPillBar}>
          <View style={previewStyles.darkActivePill}><View style={[previewStyles.dot, { backgroundColor: '#FFFFFF' }]} /></View>
          <View style={[previewStyles.dot, { backgroundColor: 'rgba(255,255,255,0.4)' }]} />
          <View style={[previewStyles.fabSm, { backgroundColor: palette.accent }]} />
          <View style={[previewStyles.dot, { backgroundColor: 'rgba(255,255,255,0.4)' }]} />
          <View style={[previewStyles.dot, { backgroundColor: 'rgba(255,255,255,0.4)' }]} />
        </View>
      </View>;

    case 'active-chip':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.floatPillBar, { borderColor: palette.border }]}>
          <View style={[previewStyles.chipPill, { backgroundColor: palette.blush }]}>
            <View style={[previewStyles.dotSm, { backgroundColor: palette.accent }]} />
            <View style={[previewStyles.chipLine, { backgroundColor: palette.accent }]} />
          </View>
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.fabSm, { backgroundColor: palette.hero }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
        </View>
      </View>;

    case 'split-dock':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={previewStyles.splitPreviewRow}>
          <View style={[previewStyles.splitLeftBar, { borderColor: palette.border }]}>
            <View style={[previewStyles.activePillBg, { backgroundColor: palette.blush }]}><View style={[previewStyles.dot, { backgroundColor: palette.accent }]} /></View>
            <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
            <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
            <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          </View>
          <View style={[previewStyles.splitRightFab, { backgroundColor: palette.hero }]} />
        </View>
      </View>;

    case 'minimal-dot':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.minimalPillBar, { borderColor: palette.border }]}>
          <View style={previewStyles.miniCol}>
            <View style={[previewStyles.dot, { backgroundColor: palette.accent }]} />
            <View style={[previewStyles.tinyDot, { backgroundColor: palette.accent }]} />
          </View>
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.squircleSm, { backgroundColor: palette.hero }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
        </View>
      </View>;

    case 'segmented-card':
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.bentoPreviewBar, { borderColor: palette.border }]}>
          <View style={[previewStyles.bentoTile, { backgroundColor: palette.hero }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.bentoTile, { backgroundColor: palette.blush }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
        </View>
      </View>;

    case 'floating-pill':
    default:
      return <View style={[previewStyles.canvas, { backgroundColor: palette.light }]}>
        <View style={[previewStyles.floatPillBar, { borderColor: palette.border }]}>
          <View style={[previewStyles.activePillBg, { backgroundColor: palette.blush }]}><View style={[previewStyles.dot, { backgroundColor: palette.accent }]} /></View>
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.fabSm, { backgroundColor: palette.hero }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
          <View style={[previewStyles.dot, { backgroundColor: mutedDot }]} />
        </View>
      </View>;
  }
}

const darkShadow = Platform.select({
  ios: { shadowColor: '#000000', shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  android: { elevation: 6, shadowColor: 'rgba(0,0,0,0.45)' },
  default: { boxShadow: '0 12px 28px rgba(15, 23, 42, 0.34)' },
}) ?? {};

const dockedShadow = Platform.select({
  ios: { shadowColor: '#000000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: -4 } },
  android: { elevation: 6, shadowColor: 'rgba(0,0,0,0.14)' },
  default: { boxShadow: '0 -4px 18px rgba(15, 23, 42, 0.06)' },
}) ?? {};

const styles = StyleSheet.create({
  floatingWrap: { position: 'absolute', left: 16, right: 16, bottom: 12, zIndex: 25 },
  floatingBar: { borderRadius: 30, padding: 5 },
  rowInner: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  floatingPill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 24 },
  dockItem: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 24, gap: 2, zIndex: 1 },
  centerPlus: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  centerPlusActive: { transform: [{ scale: 1.06 }], borderWidth: 2, borderColor: 'rgba(255,255,255,0.75)' },
  dockLabel: { fontSize: 10, fontWeight: '600' },
  updateDot: { position: 'absolute', top: 8, right: '28%', width: 7, height: 7, borderRadius: 4 },
  disabled: { opacity: 0.35 },

  /* Classic iOS & Docked base */
  dockedWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 25, borderTopWidth: 1, ...dockedShadow },
  dockedRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 },
  dockedItem: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 3, position: 'relative' },
  classicPlus: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },

  /* Raised FAB */
  raisedWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 25 },
  raisedBar: {
    flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22,
    paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8, overflow: 'visible', ...dockedShadow,
  },
  raisedFabSlot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', minHeight: 50, position: 'relative' },
  raisedFabRing: { position: 'absolute', top: -28, width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  raisedFabBtn: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },

  /* Material You M3 */
  m3Row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 8, paddingBottom: 8 },
  m3Item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 54 },
  m3Indicator: { width: 54, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  m3UpdateDot: { position: 'absolute', top: 4, right: 12, width: 7, height: 7, borderRadius: 4 },
  m3Label: { fontSize: 11, fontWeight: '600' },
  m3Fab: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  /* Top Line */
  topLineInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8, position: 'relative' },
  topLineIndicator: { position: 'absolute', top: 0, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  topLinePlus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },

  /* Dark Capsule */
  darkCapsuleBar: {
    borderRadius: 32, padding: 5, backgroundColor: '#161A22', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', ...darkShadow,
  },
  darkCapsulePill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.13)' },

  /* Active Chip */
  activeChipBar: {
    borderRadius: 30, paddingHorizontal: 8, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4,
  },
  chipTab: {
    minWidth: 44, minHeight: 46, paddingHorizontal: 11, borderRadius: 23,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  chipTabActive: { paddingHorizontal: 14 },
  chipLabel: { fontSize: 12, fontWeight: '700' },
  chipPlusWrap: { alignItems: 'center', justifyContent: 'center' },
  chipPlusBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconBox: { position: 'relative' },
  inlineUpdateDot: { position: 'absolute', top: -2, right: -3, width: 7, height: 7, borderRadius: 4 },

  /* Split Dock */
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  splitMainPill: { flex: 1, borderRadius: 30, padding: 5 },
  splitItem: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 24, gap: 2, zIndex: 1 },
  splitFab: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },

  /* Minimal Dot */
  minimalWrap: { position: 'absolute', left: 26, right: 26, bottom: 14, zIndex: 25 },
  minimalBar: { borderRadius: 28, paddingHorizontal: 8, paddingVertical: 6, flexDirection: 'row', alignItems: 'center' },
  minimalItem: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4, position: 'relative' },
  minimalDot: { width: 5, height: 5, borderRadius: 3 },
  minimalUpdateDot: { position: 'absolute', top: 8, right: '26%', width: 6, height: 6, borderRadius: 3 },
  squirclePlus: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },

  /* Segmented Bento Card */
  bentoBar: { borderRadius: 22, padding: 5, flexDirection: 'row', alignItems: 'center', gap: 5 },
  bentoItem: { flex: 1, minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 2, position: 'relative' },
});

const previewStyles = StyleSheet.create({
  canvas: { height: 48, borderRadius: 12, justifyContent: 'flex-end', overflow: 'hidden', paddingHorizontal: 8, paddingBottom: 7 },
  floatPillBar: {
    height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4,
  },
  darkPillBar: {
    height: 24, borderRadius: 12, backgroundColor: '#161A22',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4,
  },
  darkActivePill: { width: 20, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  activePillBg: { width: 20, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dockedBar: {
    marginHorizontal: -8, marginBottom: -7, height: 28, backgroundColor: '#FFFFFF', borderTopWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6, position: 'relative',
  },
  miniCol: { alignItems: 'center', gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotSm: { width: 5, height: 5, borderRadius: 3 },
  tinyDot: { width: 3, height: 3, borderRadius: 2 },
  line: { width: 10, height: 2, borderRadius: 1 },
  fabSm: { width: 14, height: 14, borderRadius: 7 },
  fabMd: { width: 18, height: 18, borderRadius: 9 },
  raisedRing: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: -12 },
  m3Pill: { width: 18, height: 10, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  m3Fab: { width: 14, height: 14, borderRadius: 5 },
  topLine: { position: 'absolute', top: 0, left: 10, width: 14, height: 2.5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  chipPill: { height: 16, borderRadius: 8, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', gap: 3 },
  chipLine: { width: 12, height: 3, borderRadius: 2 },
  splitPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  splitLeftBar: {
    flex: 1, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 3,
  },
  splitRightFab: { width: 24, height: 24, borderRadius: 12 },
  minimalPillBar: {
    marginHorizontal: 6, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4,
  },
  squircleSm: { width: 14, height: 14, borderRadius: 5 },
  bentoPreviewBar: {
    height: 26, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 3, gap: 2,
  },
  bentoTile: { width: 18, height: 18, borderRadius: 6 },
});
