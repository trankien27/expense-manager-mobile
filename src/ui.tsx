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

export const colors = {
  ink: '#182b22', muted: '#537063', paper: '#f8f9f4', white: '#ffffff', green: '#215b42',
  deep: '#173f32', light: '#e7f0e5', border: '#dce6da', amber: '#a76236', danger: '#a43538',
};
export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 20, color = colors.green }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Action({ label, icon, onPress, tone = 'primary', disabled, loading }: {
  label: string; icon?: IconName; onPress: () => void; tone?: 'primary' | 'light' | 'danger';
  disabled?: boolean; loading?: boolean;
}) {
  const foreground = tone === 'primary' ? colors.white : tone === 'danger' ? colors.danger : colors.green;
  return <Pressable accessibilityRole="button" disabled={disabled || loading} onPress={onPress}
    style={({ pressed }) => [styles.action, tone === 'primary' && styles.primary, tone === 'danger' && styles.danger,
      (pressed || disabled || loading) && { opacity: 0.7 }]}>
    {loading ? <ActivityIndicator color={foreground} /> : icon && <Icon name={icon} color={foreground} size={18} />}
    <Text style={[styles.actionLabel, { color: foreground }]}>{label}</Text>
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

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colors.muted} style={[styles.input, props.style]} />
  </View>;
}

export function Options({ label, value, options, onChange }: {
  label: string; value: string; options: ReadonlyArray<{ value: string; label: string }>; onChange: (next: string) => void;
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

export function Sheet({ title, children, close, busy }: { title: string; children: ReactNode; close: () => void; busy?: boolean }) {
  return <Modal animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
    onRequestClose={() => { if (!busy) close(); }}>
    <SafeAreaView style={styles.sheet}>
      <View style={styles.sheetHeader}><SectionTitle>{title}</SectionTitle>
        <IconButton label="Đóng" name="close" onPress={close} disabled={busy} /></View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

export const styles = StyleSheet.create({
  action: { minHeight: 46, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 10, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.light },
  primary: { backgroundColor: colors.green },
  danger: { backgroundColor: '#faeeee' },
  actionLabel: { fontSize: 14, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.light, borderRadius: 14 },
  field: { gap: 7 },
  label: { fontWeight: '700', color: colors.ink, fontSize: 14 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, minHeight: 48, paddingHorizontal: 13,
    paddingVertical: 10, fontSize: 16, color: colors.ink, backgroundColor: colors.white },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 41, paddingHorizontal: 12, paddingVertical: 9, justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipSelected: { borderColor: colors.green, backgroundColor: colors.light },
  chipText: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  chipSelectedText: { color: colors.deep, fontWeight: '800' },
  error: { flexDirection: 'row', gap: 7, alignItems: 'center', padding: 12, borderRadius: 13, backgroundColor: '#faeeee' },
  errorText: { flex: 1, color: colors.danger, fontSize: 13 },
  card: { padding: 16, backgroundColor: colors.white, borderRadius: 19, borderWidth: 1, borderColor: colors.border, gap: 13 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: colors.ink, letterSpacing: -0.5, flexShrink: 1 },
  empty: { alignItems: 'center', paddingVertical: 18, paddingHorizontal: 12, gap: 8 },
  emptyIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.light },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyDetail: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  sheet: { flex: 1, backgroundColor: colors.paper },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetBody: { gap: 17, padding: 18, paddingBottom: 32, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
