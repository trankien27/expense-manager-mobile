import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type ThemeId =
  | 'sky'
  | 'rose'
  | 'emerald'
  | 'lavender'
  | 'sunset'
  | 'ocean'
  | 'matcha'
  | 'amber'
  | 'indigo'
  | 'cherry'
  | 'mocha'
  | 'slate';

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

export const themeOrder: readonly ThemeId[] = [
  'sky',
  'rose',
  'emerald',
  'lavender',
  'sunset',
  'ocean',
  'matcha',
  'amber',
  'indigo',
  'cherry',
  'mocha',
  'slate',
];

export const themes: Record<ThemeId, ThemePalette> = {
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
  emerald: {
    id: 'emerald',
    label: 'Ngọc lục bảo',
    subtitle: 'Tài chính, tươi mát',
    ink: '#152E26',
    muted: '#5D7D72',
    paper: '#F1FBF7',
    white: '#FFFFFF',
    accent: '#18A974',
    deep: '#0F8A5D',
    hero: '#1DB87F',
    light: '#E3F7EF',
    blush: '#D1F2E5',
    border: 'rgba(24, 169, 116, 0.20)',
    hairline: 'rgba(24, 169, 116, 0.12)',
    amber: '#F0A43C',
    danger: '#DC4C64',
    income: '#159465',
    shadowHex: '#18A974',
    shadowRgba: 'rgba(24, 169, 116, 0.22)',
    heroShadowRgba: 'rgba(15, 138, 93, 0.34)',
    skyTop: '#C5F2E0',
    skyMid: '#E2F9F0',
    skyBottom: '#D8F5EA',
    cloudColor: 'rgba(255, 255, 255, 0.88)',
    chartPalette: ['#18A974', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6', '#6366F1', '#78908A'],
  },
  lavender: {
    id: 'lavender',
    label: 'Tím oải hương',
    subtitle: 'Mộng mơ, tinh tế',
    ink: '#241F38',
    muted: '#746D8F',
    paper: '#F6F4FF',
    white: '#FFFFFF',
    accent: '#7C6BF0',
    deep: '#614FD9',
    hero: '#8676F5',
    light: '#EEEBFF',
    blush: '#E2DCFF',
    border: 'rgba(124, 107, 240, 0.20)',
    hairline: 'rgba(124, 107, 240, 0.12)',
    amber: '#F2A94B',
    danger: '#DE4D72',
    income: '#2BA37A',
    shadowHex: '#7C6BF0',
    shadowRgba: 'rgba(124, 107, 240, 0.22)',
    heroShadowRgba: 'rgba(97, 79, 217, 0.34)',
    skyTop: '#DDD6FE',
    skyMid: '#EFEBFF',
    skyBottom: '#E7E1FF',
    cloudColor: 'rgba(255, 255, 255, 0.88)',
    chartPalette: ['#7C6BF0', '#EC6E9B', '#34B58D', '#F5A64B', '#4FA3F0', '#A855F7', '#38B2AC', '#8E88A6'],
  },
  sunset: {
    id: 'sunset',
    label: 'Cam hoàng hôn',
    subtitle: 'Năng động, rực rỡ',
    ink: '#332119',
    muted: '#8B6D60',
    paper: '#FFF7F3',
    white: '#FFFFFF',
    accent: '#F2744B',
    deep: '#D95B32',
    hero: '#F58158',
    light: '#FFEDE6',
    blush: '#FFE0D4',
    border: 'rgba(242, 116, 75, 0.20)',
    hairline: 'rgba(242, 116, 75, 0.12)',
    amber: '#E89D2C',
    danger: '#D6455D',
    income: '#2D9E70',
    shadowHex: '#E06841',
    shadowRgba: 'rgba(224, 104, 65, 0.22)',
    heroShadowRgba: 'rgba(217, 91, 50, 0.35)',
    skyTop: '#FFD8C7',
    skyMid: '#FFECE3',
    skyBottom: '#FFE4D6',
    cloudColor: 'rgba(255, 255, 255, 0.88)',
    chartPalette: ['#F2744B', '#F5A64B', '#E85D75', '#4C9AF0', '#3AB08A', '#8B7AE8', '#52B7B7', '#A68C80'],
  },
  ocean: {
    id: 'ocean',
    label: 'Đại dương',
    subtitle: 'Sâu lắng, tin cậy',
    ink: '#132C33',
    muted: '#587A82',
    paper: '#F0FAFA',
    white: '#FFFFFF',
    accent: '#0EA5A4',
    deep: '#0B8585',
    hero: '#16B2B0',
    light: '#E0F6F6',
    blush: '#CCF0F0',
    border: 'rgba(14, 165, 164, 0.20)',
    hairline: 'rgba(14, 165, 164, 0.12)',
    amber: '#F0A43C',
    danger: '#D9506B',
    income: '#1F9E78',
    shadowHex: '#0EA5A4',
    shadowRgba: 'rgba(14, 165, 164, 0.22)',
    heroShadowRgba: 'rgba(11, 133, 133, 0.34)',
    skyTop: '#B8ECEC',
    skyMid: '#DCF7F7',
    skyBottom: '#D0F3F3',
    cloudColor: 'rgba(255, 255, 255, 0.90)',
    chartPalette: ['#0EA5A4', '#3B82F6', '#22C55E', '#F59E0B', '#EC4899', '#6366F1', '#06B6D4', '#729299'],
  },
  matcha: {
    id: 'matcha',
    label: 'Trà xanh Matcha',
    subtitle: 'Nhẹ nhàng, cân bằng',
    ink: '#1F2D22',
    muted: '#667A69',
    paper: '#F5FAF4',
    white: '#FFFFFF',
    accent: '#5E9E6E',
    deep: '#478256',
    hero: '#68AA78',
    light: '#E9F4E7',
    blush: '#DBECD8',
    border: 'rgba(94, 158, 110, 0.20)',
    hairline: 'rgba(94, 158, 110, 0.12)',
    amber: '#E59F3E',
    danger: '#D65265',
    income: '#3C9966',
    shadowHex: '#5E9E6E',
    shadowRgba: 'rgba(94, 158, 110, 0.22)',
    heroShadowRgba: 'rgba(71, 130, 86, 0.34)',
    skyTop: '#D3EBCE',
    skyMid: '#EAF6E8',
    skyBottom: '#E0F1DD',
    cloudColor: 'rgba(255, 255, 255, 0.88)',
    chartPalette: ['#5E9E6E', '#84B865', '#4CA3A3', '#E59F3E', '#E07A7A', '#6D8CE0', '#9A7FD1', '#859688'],
  },
  amber: {
    id: 'amber',
    label: 'Mật ong vàng',
    subtitle: 'Ấm sáng, sang trọng',
    ink: '#302514',
    muted: '#877558',
    paper: '#FFFBF2',
    white: '#FFFFFF',
    accent: '#E09128',
    deep: '#C27817',
    hero: '#E89D35',
    light: '#FFF3DC',
    blush: '#FDE8C2',
    border: 'rgba(224, 145, 40, 0.22)',
    hairline: 'rgba(224, 145, 40, 0.13)',
    amber: '#D9881E',
    danger: '#D64B5E',
    income: '#2E9B6E',
    shadowHex: '#D98A22',
    shadowRgba: 'rgba(217, 138, 34, 0.22)',
    heroShadowRgba: 'rgba(194, 120, 23, 0.34)',
    skyTop: '#FDE4B2',
    skyMid: '#FFF3DA',
    skyBottom: '#FEEDCC',
    cloudColor: 'rgba(255, 255, 255, 0.88)',
    chartPalette: ['#E09128', '#E86F51', '#2A9D8F', '#4E89E8', '#9B72CF', '#D95D78', '#5BB57A', '#A39278'],
  },
  indigo: {
    id: 'indigo',
    label: 'Xanh chàm',
    subtitle: 'Chuyên nghiệp, Fintech',
    ink: '#1A1F36',
    muted: '#646C8C',
    paper: '#F3F5FF',
    white: '#FFFFFF',
    accent: '#4F5FE8',
    deep: '#3948CC',
    hero: '#5B6BF0',
    light: '#E7EAFF',
    blush: '#DAE0FF',
    border: 'rgba(79, 95, 232, 0.20)',
    hairline: 'rgba(79, 95, 232, 0.12)',
    amber: '#F0A43C',
    danger: '#DF4B6B',
    income: '#26A276',
    shadowHex: '#4F5FE8',
    shadowRgba: 'rgba(79, 95, 232, 0.22)',
    heroShadowRgba: 'rgba(57, 72, 204, 0.35)',
    skyTop: '#CBD3FF',
    skyMid: '#E6EAFF',
    skyBottom: '#DCE2FF',
    cloudColor: 'rgba(255, 255, 255, 0.90)',
    chartPalette: ['#4F5FE8', '#0EA5E9', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6', '#14B8A6', '#838BA8'],
  },
  cherry: {
    id: 'cherry',
    label: 'Đỏ anh đào',
    subtitle: 'Cá tính, nổi bật',
    ink: '#301A21',
    muted: '#8A6771',
    paper: '#FFF5F7',
    white: '#FFFFFF',
    accent: '#E04868',
    deep: '#C23050',
    hero: '#E85675',
    light: '#FFE8ED',
    blush: '#FFD9E2',
    border: 'rgba(224, 72, 104, 0.20)',
    hairline: 'rgba(224, 72, 104, 0.12)',
    amber: '#F0A03C',
    danger: '#C92A4C',
    income: '#2A9D70',
    shadowHex: '#D43F5F',
    shadowRgba: 'rgba(212, 63, 95, 0.22)',
    heroShadowRgba: 'rgba(194, 48, 80, 0.36)',
    skyTop: '#FFCCD8',
    skyMid: '#FFE8EE',
    skyBottom: '#FFDFE7',
    cloudColor: 'rgba(255, 255, 255, 0.88)',
    chartPalette: ['#E04868', '#F28B50', '#7C6BF0', '#2EA87D', '#4C9AF0', '#D95DB0', '#48B3B8', '#9E7E87'],
  },
  mocha: {
    id: 'mocha',
    label: 'Cà phê sữa',
    subtitle: 'Ấm cúng, tối giản',
    ink: '#2C221D',
    muted: '#7D6C63',
    paper: '#FAF6F2',
    white: '#FFFFFF',
    accent: '#9C6B4E',
    deep: '#7E5238',
    hero: '#A87658',
    light: '#F2E9E1',
    blush: '#E8DACF',
    border: 'rgba(156, 107, 78, 0.20)',
    hairline: 'rgba(156, 107, 78, 0.12)',
    amber: '#D9933B',
    danger: '#C94E5A',
    income: '#3B946B',
    shadowHex: '#9C6B4E',
    shadowRgba: 'rgba(156, 107, 78, 0.22)',
    heroShadowRgba: 'rgba(126, 82, 56, 0.34)',
    skyTop: '#E5D3C5',
    skyMid: '#F4EAE2',
    skyBottom: '#EFE2D8',
    cloudColor: 'rgba(255, 255, 255, 0.86)',
    chartPalette: ['#9C6B4E', '#C98A5B', '#5E9E6E', '#5B87B8', '#C96678', '#8C74B8', '#4F9E9A', '#9A8B82'],
  },
  slate: {
    id: 'slate',
    label: 'Tối giản Đen',
    subtitle: 'Thanh lịch, hiện đại',
    ink: '#111827',
    muted: '#6B7280',
    paper: '#F4F6F9',
    white: '#FFFFFF',
    accent: '#242936',
    deep: '#11151E',
    hero: '#242936',
    light: '#E8ECF2',
    blush: '#DCE2EC',
    border: 'rgba(36, 41, 54, 0.16)',
    hairline: 'rgba(36, 41, 54, 0.10)',
    amber: '#E59A32',
    danger: '#D9485F',
    income: '#1F9B6C',
    shadowHex: '#1F2937',
    shadowRgba: 'rgba(31, 41, 55, 0.18)',
    heroShadowRgba: 'rgba(17, 21, 30, 0.34)',
    skyTop: '#DCE2EC',
    skyMid: '#EEF1F6',
    skyBottom: '#E6EAF1',
    cloudColor: 'rgba(255, 255, 255, 0.90)',
    chartPalette: ['#242936', '#4C9AF0', '#18A974', '#F2744B', '#7C6BF0', '#E09128', '#E04868', '#8B95A5'],
  },
};

const validThemeIds = new Set<string>(themeOrder);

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
    if (raw && validThemeIds.has(raw)) {
      const next = raw as ThemeId;
      if (next !== currentThemeId) {
        currentThemeId = next;
        notifyListeners();
      }
      return next;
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
