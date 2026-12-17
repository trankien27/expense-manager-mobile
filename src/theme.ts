import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type ThemeId = 'rose' | 'sky';

export type ThemePalette = {
  id: ThemeId;
  label: string;
  subtitle: string;
  ink: string;
  muted: string;
  paper: string;
  white: string;
  accent: string;
  deep: string;
  hero: string;
  light: string;
  blush: string;
  border: string;
  hairline: string;
  amber: string;
  danger: string;
  income: string;
  shadowHex: string;
  shadowRgba: string;
  heroShadowRgba: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  cloudColor: string;
  chartPalette: readonly string[];
};

export const themes: Record<ThemeId, ThemePalette> = {
  rose: {
    id: 'rose',
    label: 'Hồng phấn',
    subtitle: 'Dịu nhẹ, ấm áp',
    ink: '#2D2228',
    muted: '#8A7580',
    paper: '#FFF8FA',
    white: '#FFFFFF',
    accent: '#F46B92',
    deep: '#E0527B',
    hero: '#F4769B',
    light: '#FFF0F5',
    blush: '#FFE4ED',
    border: 'rgba(244, 107, 146, 0.18)',
    hairline: 'rgba(244, 107, 146, 0.11)',
    amber: '#F5A64B',
    danger: '#D9446C',
    income: '#2F9E6F',
    shadowHex: '#D95B82',
    shadowRgba: 'rgba(217, 91, 130, 0.22)',
    heroShadowRgba: 'rgba(224, 82, 123, 0.36)',
    skyTop: '#FFE4EE',
    skyMid: '#FFF1F6',
    skyBottom: '#FFEAF2',
    cloudColor: 'rgba(255, 255, 255, 0.86)',
    chartPalette: ['#F46B92', '#8B7AE8', '#44B38A', '#F5A64B', '#5CA4E8', '#E06BB8', '#52B7B7', '#A595A0'],
  },
  sky: {
    id: 'sky',
    label: 'Xanh mây',
    subtitle: 'Trong trẻo, thư thái',
    ink: '#1B2A3D',
    muted: '#677E96',
    paper: '#EFF7FF',
    white: '#FFFFFF',
    accent: '#4C9AF0',
    deep: '#3380DB',
    hero: '#5BA6F7',
    light: '#E6F2FF',
    blush: '#D8ECFF',
    border: 'rgba(76, 154, 240, 0.20)',
    hairline: 'rgba(76, 154, 240, 0.12)',
    amber: '#F2A94B',
    danger: '#D9536F',
    income: '#2E9E72',
    shadowHex: '#4C9AF0',
    shadowRgba: 'rgba(76, 154, 240, 0.22)',
    heroShadowRgba: 'rgba(51, 128, 219, 0.34)',
    skyTop: '#BEE1FF',
    skyMid: '#D8EEFF',
    skyBottom: '#D6ECFF',
    cloudColor: 'rgba(255, 255, 255, 0.90)',
    chartPalette: ['#4C9AF0', '#3EB489', '#8B7AE8', '#F2A94B', '#F07596', '#46B3C2', '#6C8CE8', '#8EA2B5'],
  },
};

export function themeSurfaces(t: ThemePalette) {
  const cardShadow = Platform.select({
    ios: { shadowColor: t.shadowHex, shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
    android: { elevation: 2, shadowColor: t.shadowRgba },
    default: { boxShadow: `0 8px 26px ${t.shadowRgba.replace('0.22', '0.09')}, inset 0 1px 0 rgba(255, 255, 255, 0.96)` },
  }) ?? {};

  const surface = {
    backgroundColor: Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: t.border,
    ...cardShadow,
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(24px) saturate(140%)' } as object) : {}),
  };

  const darkSurface = {
    backgroundColor: t.hero,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.38)',
    ...(Platform.select({
      ios: { shadowColor: t.deep, shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
      android: { elevation: 5, shadowColor: t.heroShadowRgba },
      default: { boxShadow: `0 14px 32px ${t.heroShadowRgba}, inset 0 1.5px 1px rgba(255, 255, 255, 0.38)` },
    }) ?? {}),
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(26px)' } as object) : {}),
  };

  const pillSurface = {
    backgroundColor: Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: t.border,
    ...(Platform.select({
      ios: { shadowColor: t.shadowHex, shadowOpacity: 0.10, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
      android: { elevation: 4, shadowColor: t.shadowRgba },
      default: { boxShadow: `0 8px 24px ${t.shadowRgba.replace('0.22', '0.11')}, inset 0 1px 0 rgba(255, 255, 255, 0.96)` },
    }) ?? {}),
    ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(28px) saturate(160%)' } as object) : {}),
  };

  return { surface, darkSurface, pillSurface };
}

const themeStorageKey = 'chi_tieu_theme_v1';
let currentThemeId: ThemeId = 'sky';
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach(listener => listener());
}

export function getThemeId(): ThemeId {
  return currentThemeId;
}

export function getTheme(): ThemePalette {
  return themes[currentThemeId];
}

export function setThemeId(next: ThemeId) {
  if (next === currentThemeId) return;
  currentThemeId = next;
  notifyListeners();
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(themeStorageKey, next);
    } else {
      void SecureStore.setItemAsync(themeStorageKey, next).catch(() => {});
    }
  } catch { /* Non-fatal preference save failure. */ }
}

export async function loadSavedTheme(): Promise<ThemeId> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' ? localStorage.getItem(themeStorageKey) : null)
      : await SecureStore.getItemAsync(themeStorageKey);
    if (raw === 'rose' || raw === 'sky') {
      if (raw !== currentThemeId) {
        currentThemeId = raw;
        notifyListeners();
      }
      return raw;
    }
  } catch { /* Use default theme. */ }
  return currentThemeId;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTheme() {
  const id = useSyncExternalStore(subscribe, getThemeId, getThemeId);
  const palette = themes[id];
  const surfaces = themeSurfaces(palette);
  return { id, palette, ...surfaces };
}
