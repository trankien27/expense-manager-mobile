import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { shortDate, today } from './domain';
import { minTouch, radius, space, typeSize } from './design';

export const colors = {
  ink: '#19243c', muted: '#596579', paper: '#edf3ff', white: '#ffffff', green: '#245ddc',
  deep: '#143db7', light: '#e8f0ff', border: '#dce5f3', amber: '#b74724', danger: '#c23543',
  income: '#16855a',
};
export const cardShadow = Platform.select({
  ios: { shadowColor: '#143db7', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  android: { elevation: 2 },
  default: { boxShadow: '0 2px 10px rgba(20, 61, 183, 0.06)' },
}) ?? {};
export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 20, color = colors.green }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Action({ label, icon, onPress, tone = 'primary', disabled, loading }: {
  label: string; icon?: IconName; onPress: () => void; tone?: 'primary' | 'light' | 'danger';
  disabled?: boolean; loading?: boolean;
}) {
  const foreground = tone === 'primary' ? colors.white : tone === 'danger' ? colors.danger : colors.green;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || loading} onPress={onPress}
    style={({ pressed }) => [styles.action, tone === 'primary' && styles.primary, tone === 'danger' && styles.danger,
      pressed && { opacity: 0.9 }, disabled && { opacity: 0.4 }]}>
    {loading ? <ActivityIndicator color={foreground} /> : <>{icon && <Icon name={icon} color={foreground} size={20} />}
    <Text style={[styles.actionLabel, { color: foreground }]}>{label}</Text></>}
  </Pressable>;
}

export function IconButton({ label, name, onPress, disabled }: {
  label: string; name: IconName; onPress: () => void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [styles.iconButton, (pressed || disabled) && { opacity: 0.5 }]}>
    <Icon name={name} />
  </Pressable>;
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colors.muted}
      onFocus={event => { setFocused(true); props.onFocus?.(event); }}
      onBlur={event => { setFocused(false); props.onBlur?.(event); }}
      style={[styles.input, focused && styles.inputFocused, !!error && styles.inputError, props.editable === false && styles.inputDisabled, props.style]} />
    {!!error && <Text style={styles.fieldError}>{error}</Text>}
  </View>;
}

export function Options({ label, value, options, onChange }: {
  label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (next: string) => void;
}) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.chips}>
    {options.map(item => {
      const selected = item.value === value;
      return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onChange(item.value)}
        style={[styles.chip, selected && styles.chipSelected]}>
        <Text style={[styles.chipText, selected && styles.chipSelectedText]}>{item.label}</Text>
      </Pressable>;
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
  return <View style={styles.card}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
}

export function Empty({ title, detail, icon = 'wallet-outline' }: { title: string; detail?: string; icon?: IconName }) {
  return <View style={styles.empty}><View style={styles.emptyIcon}><Icon name={icon} size={24} /></View>
    <Text style={styles.emptyTitle}>{title}</Text>{detail && <Text style={styles.emptyDetail}>{detail}</Text>}
  </View>;
}

export function Toast({ message }: { message: string }) {
  if (!message) return null;
  return <View pointerEvents="none" style={styles.toastWrap}>
    <View style={styles.toast}><Icon name="checkmark-circle" size={18} color="#7ef0bd" />
      <Text style={styles.toastText}>{message}</Text></View>
  </View>;
}

export function Sheet({ title, children, close, busy }: { title: string; children: ReactNode; close: () => void; busy?: boolean }) {
  return <Modal animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
    onRequestClose={() => { if (!busy) close(); }}>
    <SafeAreaView style={styles.sheet}>
      <View style={styles.sheetHeader}><SectionTitle>{title}</SectionTitle>
        <IconButton label="Đóng" name="close" onPress={close} disabled={busy} /></View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

export const styles = StyleSheet.create({
  action: { minHeight: minTouch, borderRadius: radius.control, borderWidth: 1, borderColor: colors.green,
    paddingHorizontal: space.md, paddingVertical: space.xs, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: colors.white },
  primary: { backgroundColor: colors.green },
  danger: { backgroundColor: '#faeeee' },
  actionLabel: { fontSize: typeSize.body, fontWeight: '500', flexShrink: 1, textAlign: 'center' },
  iconButton: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.light, borderRadius: radius.pill },
  field: { gap: space.xs },
  label: { fontWeight: '500', color: colors.ink, fontSize: typeSize.body },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, minHeight: minTouch, paddingHorizontal: space.md,
    paddingVertical: space.xs, fontSize: typeSize.bodyLarge, lineHeight: 22, color: colors.ink, backgroundColor: colors.white },
  inputFocused: { borderWidth: 2, borderColor: colors.green },
  inputError: { borderWidth: 2, borderColor: colors.danger },
  inputDisabled: { opacity: 0.4 },
  fieldError: { color: colors.danger, fontSize: typeSize.caption, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: { minHeight: minTouch, paddingHorizontal: space.sm, paddingVertical: space.xs, justifyContent: 'center', borderRadius: radius.chip, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipSelected: { borderColor: colors.green, backgroundColor: colors.light },
  chipText: { fontSize: 13, color: colors.muted, fontWeight: '500' },
  chipSelectedText: { color: colors.deep, fontWeight: '500' },
  error: { flexDirection: 'row', gap: 7, alignItems: 'center', padding: 12, borderRadius: 13, backgroundColor: '#faeeee' },
  errorText: { flex: 1, color: colors.danger, fontSize: 13 },
  card: { padding: space.md, backgroundColor: colors.white, borderRadius: radius.card, gap: space.md, ...cardShadow },
  toastWrap: { position: 'absolute', left: space.md, right: space.md, bottom: 96, alignItems: 'center', zIndex: 20 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: colors.ink,
    paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.pill, ...cardShadow },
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
