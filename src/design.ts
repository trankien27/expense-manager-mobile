import { Platform } from 'react-native';

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { chip: 8, control: 12, card: 16, sheet: 24, pill: 999 } as const;
export const typeSize = { caption: 12, footnote: 13, body: 14, bodyLarge: 16, title: 20, heading: 24, metric: 32 } as const;
export const minTouch = Platform.OS === 'ios' ? 44 : 48;
