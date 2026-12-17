import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shortDate, today } from './domain';
import { minTouch, radius, space, typeSize } from './design';
import { FadeSlide, MotionPressable } from './motion';
import { useTheme } from './theme';

export const colors = {
  ink: '#2D2228', muted: '#8A7580', paper: '#FFF8FA', white: '#FFFFFF', green: '#F46B92',
  deep: '#E0527B', light: '#FFF0F5', border: 'rgba(244, 107, 146, 0.18)',
  hairline: 'rgba(244, 107, 146, 0.11)', amber: '#F5A64B', danger: '#D9446C', income: '#2F9E6F',
  blush: '#FFE4ED',
};
export const cardShadow = Platform.select({
  ios: { shadowColor: '#D95B82', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  android: { elevation: 2, shadowColor: 'rgba(217, 91, 130, 0.22)' },
  default: { boxShadow: '0 8px 26px rgba(217, 91, 130, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.96)' },
}) ?? {};
export const glassSurface = {
  backgroundColor: Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.92)',
  borderWidth: 1,
  borderColor: 'rgba(244, 107, 146, 0.14)',
  ...cardShadow,
  ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(24px) saturate(140%)' } as object) : {}),
};
export const glassDarkSurface = {
  backgroundColor: '#F4769B',
  borderWidth: 1,
  borderColor: 'rgba(255, 255, 255, 0.35)',
  ...(Platform.select({
    ios: { shadowColor: '#E0527B', shadowOpacity: 0.26, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 5, shadowColor: 'rgba(224, 82, 123, 0.42)' },
    default: { boxShadow: '0 14px 32px rgba(244, 107, 146, 0.28), inset 0 1.5px 1px rgba(255, 255, 255, 0.35)' },
  }) ?? {}),
  ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(26px)' } as object) : {}),
};
export const glassPillSurface = {
  backgroundColor: Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.94)',
  borderWidth: 1,
  borderColor: 'rgba(244, 107, 146, 0.16)',
  ...(Platform.select({
    ios: { shadowColor: '#D95B82', shadowOpacity: 0.10, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
    android: { elevation: 4, shadowColor: 'rgba(217, 91, 130, 0.24)' },
    default: { boxShadow: '0 8px 24px rgba(217, 91, 130, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.96)' },
  }) ?? {}),
  ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(28px) saturate(160%)' } as object) : {}),
};
export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { palette } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? palette.accent} />;
}

export function Action({ label, icon, onPress, tone = 'primary', disabled, loading }: {
  label: string; icon?: IconName; onPress: () => void; tone?: 'primary' | 'light' | 'danger';
  disabled?: boolean; loading?: boolean;
}) {
  const { palette } = useTheme();
  const foreground = tone === 'primary' ? palette.white : tone === 'danger' ? palette.danger : palette.accent;
  return <MotionPressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || loading} onPress={onPress}
    style={[styles.action, { borderColor: palette.border },
      tone === 'primary' && { backgroundColor: palette.accent, borderColor: palette.accent },
      tone === 'danger' && { backgroundColor: '#FFE8EF', borderColor: palette.danger },
      disabled && { opacity: 0.4 }]}>
    {loading ? <ActivityIndicator color={foreground} /> : <>{icon && <Icon name={icon} color={foreground} size={20} />}
    <Text style={[styles.actionLabel, { color: foreground }]}>{label}</Text></>}
  </MotionPressable>;
}

export function IconButton({ label, name, onPress, disabled }: {
  label: string; name: IconName; onPress: () => void; disabled?: boolean;
}) {
  const { pillSurface } = useTheme();
  return <MotionPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    scaleTo={0.92} style={[styles.iconButton, pillSurface, disabled && { opacity: 0.4 }]}>
    <Icon name={name} />
  </MotionPressable>;
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  const { palette } = useTheme();
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}>
    <Text style={[styles.label, { color: palette.ink }]}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={palette.muted}
      onFocus={event => { setFocused(true); props.onFocus?.(event); }}
      onBlur={event => { setFocused(false); props.onBlur?.(event); }}
      style={[styles.input, { borderColor: palette.border, color: palette.ink },
        focused && { borderWidth: 2, borderColor: palette.accent },
        !!error && { borderWidth: 2, borderColor: palette.danger },
        props.editable === false && styles.inputDisabled, props.style]} />
    {!!error && <Text style={[styles.fieldError, { color: palette.danger }]}>{error}</Text>}
  </View>;
}

export function Options({ label, value, options, onChange }: {
  label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (next: string) => void;
}) {
  const { palette } = useTheme();
  return <View style={styles.field}><Text style={[styles.label, { color: palette.ink }]}>{label}</Text><View style={styles.chips}>
    {options.map(item => {
      const selected = item.value === value;
      return <MotionPressable key={item.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onChange(item.value)}
        scaleTo={0.95} style={[styles.chip, { borderColor: palette.border }, selected && { borderColor: palette.accent, backgroundColor: palette.accent }]}>
        <Text style={[styles.chipText, { color: palette.muted }, selected && styles.chipSelectedText]}>{item.label}</Text>
      </MotionPressable>;
    })}
  </View></View>;
}

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') return <Field label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" maxLength={10} />;
  const toDate = (day: string) => {
    const [year, month, number] = day.split('-').map(Number);
    return new Date(year, month - 1, number, 12);
  };
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Action label={shortDate(value)} icon="calendar-outline" onPress={() => setOpen(!open)} tone="light" />
    {open && <DateTimePicker value={toDate(value)} mode="date" maximumDate={toDate(today())}
      onValueChange={(_, selected) => {
        if (Platform.OS === 'android') setOpen(false);
        const [year, month, day] = [selected.getFullYear(), selected.getMonth() + 1, selected.getDate()];
        onChange(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
      }}
      onDismiss={() => setOpen(false)} />}
  </View>;
}

export function ErrorNote({ error }: { error?: string }) {
  if (!error) return null;
  return <View style={styles.error} accessibilityRole="alert"><Icon name="alert-circle-outline" color={colors.danger} size={18} />
    <Text style={styles.errorText}>{error}</Text></View>;
}

export function Card({ children }: { children: ReactNode }) {
  const { surface } = useTheme();
  return <View style={[styles.card, surface]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  return <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.ink }]}>{children}</Text>;
}

export function Empty({ title, detail, icon = 'wallet-outline' }: { title: string; detail?: string; icon?: IconName }) {
  const { palette } = useTheme();
  return <View style={styles.empty}><View style={[styles.emptyIcon, { backgroundColor: palette.light }]}><Icon name={icon} size={24} /></View>
    <Text style={[styles.emptyTitle, { color: palette.ink }]}>{title}</Text>{detail && <Text style={[styles.emptyDetail, { color: palette.muted }]}>{detail}</Text>}
  </View>;
}

export function Toast({ message }: { message: string }) {
  const { darkSurface } = useTheme();
  if (!message) return null;
  return <View pointerEvents="none" style={styles.toastWrap}>
    <FadeSlide key={message} offset={14}>
      <View style={[styles.toast, darkSurface]}><Icon name="checkmark-circle" size={18} color={colors.white} />
        <Text style={styles.toastText}>{message}</Text></View>
    </FadeSlide>
  </View>;
}

export function Sheet({ title, children, close, busy }: { title: string; children: ReactNode; close: () => void; busy?: boolean }) {
  const { palette } = useTheme();
  return <Modal animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
    onRequestClose={() => { if (!busy) close(); }}>
    <SafeAreaView style={[styles.sheet, { backgroundColor: palette.paper }]}>
      <View style={[styles.sheetHeader, { borderBottomColor: palette.border }]}><SectionTitle>{title}</SectionTitle>
        <IconButton label="Đóng" name="close" onPress={close} disabled={busy} /></View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

export const styles = StyleSheet.create({
  action: { minHeight: minTouch, borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(244, 107, 146, 0.22)',
    paddingHorizontal: space.md, paddingVertical: space.xs, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: '#FFFFFF' },
  primary: { backgroundColor: colors.green, borderColor: colors.green },
  danger: { backgroundColor: '#FFE8EF', borderColor: colors.danger },
  actionLabel: { fontSize: typeSize.body, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  iconButton: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, ...glassPillSurface },
  field: { gap: space.xs },
  label: { fontWeight: '600', color: colors.ink, fontSize: typeSize.body },
  input: { borderWidth: 1, borderColor: 'rgba(244, 107, 146, 0.20)', borderRadius: 16, minHeight: minTouch, paddingHorizontal: space.md,
    paddingVertical: space.xs, fontSize: typeSize.bodyLarge, lineHeight: 22, color: colors.ink, backgroundColor: '#FFFFFF' },
  inputFocused: { borderWidth: 2, borderColor: colors.green },
  inputError: { borderWidth: 2, borderColor: colors.danger },
  inputDisabled: { opacity: 0.4 },
  fieldError: { color: colors.danger, fontSize: typeSize.caption, lineHeight: 17, fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: { minHeight: minTouch, paddingHorizontal: space.sm, paddingVertical: space.xs, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(244, 107, 146, 0.18)', backgroundColor: '#FFFFFF' },
  chipSelected: { borderColor: colors.green, backgroundColor: colors.green },
  chipText: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  chipSelectedText: { color: colors.white, fontWeight: '600' },
  error: { flexDirection: 'row', gap: 7, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: '#FFEBF1', borderWidth: 1, borderColor: 'rgba(217, 68, 108, 0.28)' },
  errorText: { flex: 1, color: colors.danger, fontSize: 13, fontWeight: '500' },
  card: { padding: space.md, borderRadius: 24, gap: space.md, ...glassSurface },
  toastWrap: { position: 'absolute', left: space.md, right: space.md, bottom: 102, alignItems: 'center', zIndex: 30 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.xs, ...glassDarkSurface,
    paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.pill },
  toastText: { color: colors.white, fontSize: typeSize.body, fontWeight: '500' },
  sectionTitle: { fontSize: typeSize.title, lineHeight: 25, fontWeight: '700', color: colors.ink, letterSpacing: -0.5, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 18, paddingHorizontal: 12, gap: 8 },
  emptyIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.light },
  emptyTitle: { fontSize: 16, fontWeight: '500', color: colors.ink, textAlign: 'center' },
  emptyDetail: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  sheet: { flex: 1, backgroundColor: colors.paper },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: space.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetBody: { gap: space.md, padding: space.md, paddingBottom: space.xl, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
