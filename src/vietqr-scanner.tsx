import { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { BarcodeScanningResult } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { formatMoney, parseAmount } from './domain';
import { radius, space } from './design';
import { FadeSlide, MotionPressable } from './motion';
import { Action, Card, colors, ErrorNote, Field, glassDarkSurface, glassPillSurface, glassSurface, Icon, SectionTitle } from './ui';
import {
  bankApps, loadPreferredBankId, openBankWithVietQr, parseVietQr, sampleVietQrPayload, savePreferredBankId, stripVietnameseDiacritics,
} from './vietqr';
import type { BankApp, VietQrData } from './vietqr';

function BankSelectBox({ selectedBank, onSelect }: {
  selectedBank: BankApp; onSelect: (bank: BankApp) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const key = stripVietnameseDiacritics(query).toLowerCase();
  const matches = key
    ? bankApps.filter(bank =>
      stripVietnameseDiacritics(bank.name).toLowerCase().includes(key) ||
      stripVietnameseDiacritics(bank.code).toLowerCase().includes(key))
    : bankApps;

  return <View style={styles.bankSelectWrap}>
    <MotionPressable accessibilityRole="button" accessibilityLabel="Chọn ngân hàng"
      onPress={() => { setOpen(value => !value); setQuery(''); }} scaleTo={0.985} style={styles.bankSelectTrigger}>
      <View style={[styles.bankDot, { backgroundColor: selectedBank.color }]} />
      <Text numberOfLines={1} style={styles.bankSelectValue}>{selectedBank.name}</Text>
      <Text style={styles.bankSelectCode}>{selectedBank.code}</Text>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
    </MotionPressable>
    {open && <FadeSlide offset={-6} duration={140}>
      <View style={styles.bankSelectMenu}>
        <View style={styles.bankSearchBox}>
          <Icon name="search-outline" size={17} color={colors.muted} />
          <TextInput accessibilityLabel="Tìm ngân hàng" value={query} onChangeText={setQuery}
            placeholder="Tìm ngân hàng (VCB, MB, MoMo…)" placeholderTextColor={colors.muted}
            autoCapitalize="none" autoCorrect={false} style={styles.bankSearchInput} />
          {Boolean(query) && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm"
            onPress={() => setQuery('')} style={styles.bankSearchClear}>
            <Icon name="close-circle" size={17} color={colors.muted} />
          </Pressable>}
        </View>
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.bankList}>
          {matches.length === 0 ? (
            <Text style={styles.bankEmpty}>Không tìm thấy ngân hàng phù hợp.</Text>
          ) : matches.map(bank => {
            const active = bank.id === selectedBank.id;
            return <MotionPressable key={bank.id} accessibilityRole="button" accessibilityState={{ selected: active }}
              onPress={() => {
                onSelect(bank);
                setOpen(false);
                setQuery('');
              }} scaleTo={0.985} style={[styles.bankOption, active && styles.bankOptionActive]}>
              <View style={[styles.bankDot, { backgroundColor: bank.color }]} />
              <Text numberOfLines={1} style={[styles.bankOptionName, active && { fontWeight: '700' }]}>{bank.name}</Text>
              <Text style={styles.bankOptionCode}>{bank.code}</Text>
              {active && <Icon name="checkmark" size={17} color={colors.ink} />}
            </MotionPressable>;
          })}
        </ScrollView>
      </View>
    </FadeSlide>}
  </View>;
}

export type EntryPrefill = {
  preferredAccountKind?: 'cash' | 'bank';
  amount?: string;
  note?: string;
};

export function VietQrScanner({ close, onContinueToEntry, onNotify }: {
  close: () => void;
  onContinueToEntry: (prefill: EntryPrefill) => void;
  onNotify?: (message: string) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [scanned, setScanned] = useState<VietQrData | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [selectedBankId, setSelectedBankId] = useState('vcb');
  const [scanError, setScanError] = useState('');
  const [busy, setBusy] = useState(false);
  const lastInvalidRef = useRef(0);

  useEffect(() => {
    void loadPreferredBankId().then(setSelectedBankId);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (scanned) {
        setScanned(null);
        setScanError('');
        return true;
      }
      close();
      return true;
    });
    return () => sub.remove();
  }, [close, scanned]);

  const selectedBank: BankApp = bankApps.find(item => item.id === selectedBankId) ?? bankApps[0];

  function selectBank(bank: BankApp) {
    setSelectedBankId(bank.id);
    void savePreferredBankId(bank.id);
  }

  function applyQrPayload(raw: string) {
    const parsed = parseVietQr(raw);
    if (!parsed) {
      const now = Date.now();
      if (now - lastInvalidRef.current > 2000) {
        lastInvalidRef.current = now;
        setScanError('Mã QR này không phải mã chuyển khoản ngân hàng.');
      }
      return;
    }
    setScanError('');
    setTorch(false);
    setScanned(parsed);
    setAmountInput(parsed.amount);
    setNoteInput(parsed.note || (parsed.recipientName ? `Chuyển khoản ${parsed.recipientName}` : `Chuyển khoản ${parsed.bankName}`));
  }

  function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (scanned || !result.data) return;
    applyQrPayload(result.data);
  }

  async function copyText(value: string, label: string) {
    try {
      await Clipboard.setStringAsync(value);
      onNotify?.(`Đã sao chép ${label}`);
    } catch { /* Clipboard unavailable. */ }
  }

  async function openBankAndRecord(qr: VietQrData | null) {
    setBusy(true);
    setScanError('');
    try {
      const parsedAmount = amountInput.trim() ? parseAmount(amountInput) : null;
      const finalAmount = parsedAmount ?? (qr?.amount || '');
      const finalNote = noteInput.trim() || (qr ? (qr.note || `Chuyển khoản ${qr.bankName}`) : '');
      if (qr?.accountNumber) {
        try { await Clipboard.setStringAsync(qr.accountNumber); } catch { /* Ignore clipboard errors. */ }
      }
      const opened = await openBankWithVietQr(selectedBank, qr, finalAmount, finalNote);
      if (!opened) {
        setScanError(`Không mở được ${selectedBank.name}. Kiểm tra xem máy đã cài ứng dụng này chưa.`);
        return;
      }
      onNotify?.(qr ? `Đang mở ${selectedBank.name} (đã copy STK)` : `Đang mở ${selectedBank.name}`);
      onContinueToEntry({
        preferredAccountKind: 'bank',
        amount: finalAmount || undefined,
        note: finalNote || undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  const parsedPreviewAmount = amountInput.trim() ? parseAmount(amountInput) : null;

  return <View style={styles.overlay}>
    <View style={styles.header}>
      <MotionPressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={close} scaleTo={0.92} style={styles.headerBtn}>
        <Icon name="close" size={21} color={colors.ink} />
      </MotionPressable>
      <Text accessibilityRole="header" style={styles.headerTitle}>
        {scanned ? 'Thông tin chuyển khoản' : 'Quét mã'}
      </Text>
      {!scanned && Platform.OS !== 'web' && permission?.granted ? (
        <MotionPressable accessibilityRole="button" accessibilityLabel={torch ? 'Tắt đèn pin' : 'Bật đèn pin'}
          onPress={() => setTorch(value => !value)} scaleTo={0.92}
          style={[styles.headerBtn, torch && styles.headerBtnActive]}>
          <Icon name={torch ? 'flash' : 'flash-outline'} size={20} color={torch ? colors.white : colors.ink} />
        </MotionPressable>
      ) : <View style={styles.headerSpacer} />}
    </View>

    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {!scanned ? <FadeSlide offset={10} style={{ gap: 14 }}>
        {Platform.OS === 'web' ? (
          <View style={styles.webScannerBox}>
            <View style={styles.viewfinderFrame}>
              <Icon name="qr-code-outline" size={68} color={colors.ink} />
              <Text style={styles.webScannerTitle}>Chế độ xem thử trên Web</Text>
              <Text style={styles.webScannerSub}>Trên điện thoại Android/iOS, camera sẽ tự mở để quét mã QR trực tiếp.</Text>
            </View>
            <Action label="Thử quét mã mẫu" icon="scan-outline"
              onPress={() => applyQrPayload(sampleVietQrPayload)} />
          </View>
        ) : !permission?.granted ? (
          <Card>
            <View style={styles.permBox}>
              <View style={styles.permIcon}><Icon name="camera-outline" size={28} color={colors.ink} /></View>
              <Text style={styles.permTitle}>Cần quyền Camera để quét mã</Text>
              <Text style={styles.permSub}>App chỉ dùng camera để đọc mã QR offline trên máy, không lưu hình ảnh.</Text>
              <Action label="Cho phép mở Camera" icon="camera-outline" onPress={() => void requestPermission()} />
            </View>
          </Card>
        ) : (
          <View style={styles.cameraCard}>
            <CameraView
              style={styles.camera}
              facing="back"
              enableTorch={torch}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcodeScanned}
            />
            <View pointerEvents="none" style={styles.cameraOverlay}>
              <View style={styles.scanFrame} />
              <View style={styles.scanHintPill}>
                <Text style={styles.scanHintText}>Đưa mã QR vào khung</Text>
              </View>
            </View>
          </View>
        )}

        <ErrorNote error={scanError} />

        <Card>
          <SectionTitle>Hoặc mở nhanh app ngân hàng</SectionTitle>
          <BankSelectBox selectedBank={selectedBank} onSelect={selectBank} />
          <Action label={`Mở ${selectedBank.name} & Ghi chi tiêu`} icon="open-outline" loading={busy}
            onPress={() => void openBankAndRecord(null)} />
          <Action label="Bỏ qua · Chỉ ghi chi tiêu" tone="light"
            onPress={() => onContinueToEntry({ preferredAccountKind: 'bank' })} />
        </Card>
      </FadeSlide> : <FadeSlide offset={10} style={{ gap: 14 }}>
        <Card>
          <View style={styles.qrResultHead}>
            <View style={styles.qrBadge}><Icon name="checkmark-circle" size={22} color="#16a34a" /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.qrBankName}>{scanned.bankName}</Text>
              {Boolean(scanned.recipientName) && <Text style={styles.qrRecipient}>{scanned.recipientName}</Text>}
            </View>
            <Pressable accessibilityRole="button" onPress={() => { setScanned(null); setScanError(''); }} style={styles.rescanBtn}>
              <Icon name="scan-outline" size={16} color={colors.ink} />
              <Text style={styles.rescanText}>Quét lại</Text>
            </Pressable>
          </View>
          <View style={styles.accountRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.accountLabel}>Số tài khoản nhận</Text>
              <Text selectable style={styles.accountNumber}>{scanned.accountNumber}</Text>
            </View>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Sao chép số tài khoản"
              onPress={() => void copyText(scanned.accountNumber, 'số tài khoản')} scaleTo={0.94} style={styles.copyBtn}>
              <Icon name="copy-outline" size={16} color={colors.ink} />
              <Text style={styles.copyText}>Copy</Text>
            </MotionPressable>
          </View>
          <Field label="Số tiền (VNĐ)" value={amountInput} onChangeText={setAmountInput}
            keyboardType="numeric" placeholder="Nhập số tiền nếu QR chưa có sẵn" maxLength={20} />
          {parsedPreviewAmount && (
            <Text style={styles.amountPreview}>= {formatMoney(parsedPreviewAmount)}</Text>
          )}
          <Field label="Nội dung chuyển khoản" value={noteInput} onChangeText={setNoteInput}
            placeholder="Ví dụ Thanh toán ăn trưa" maxLength={250} />
        </Card>

        <Card>
          <SectionTitle>Mở bằng app ngân hàng</SectionTitle>
          <BankSelectBox selectedBank={selectedBank} onSelect={selectBank} />
          <ErrorNote error={scanError} />
          <Action label={`Mở ${selectedBank.name} & Ghi chi tiêu`} icon="open-outline" loading={busy}
            onPress={() => void openBankAndRecord(scanned)} />
          <Action label="Chỉ điền vào Ghi chép" tone="light" icon="create-outline"
            onPress={() => onContinueToEntry({
              preferredAccountKind: 'bank',
              amount: parsedPreviewAmount ?? (scanned.amount || undefined),
              note: noteInput.trim() || undefined,
            })} />
        </Card>
      </FadeSlide>}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 12, backgroundColor: colors.paper },
  header: { minHeight: 62, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', ...glassPillSurface },
  headerBtnActive: { ...glassDarkSurface },
  headerSpacer: { width: 46, height: 46 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  body: { padding: 16, paddingTop: 6, paddingBottom: 112, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  cameraCard: { height: 300, borderRadius: 24, overflow: 'hidden', backgroundColor: '#09090b', position: 'relative' },
  camera: { flex: 1 },
  cameraOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', gap: 14 },
  scanFrame: { width: 196, height: 196, borderRadius: 24, borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.9)', backgroundColor: 'transparent' },
  scanHintPill: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(9,9,11,0.72)' },
  scanHintText: { color: colors.white, fontSize: 12, fontWeight: '600' },
  webScannerBox: { borderRadius: 24, padding: 20, gap: 14, ...glassSurface },
  viewfinderFrame: { alignItems: 'center', justifyContent: 'center', paddingVertical: 22, paddingHorizontal: 16, gap: 8,
    borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, backgroundColor: colors.light },
  webScannerTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  webScannerSub: { fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 18 },
  permBox: { alignItems: 'center', gap: 10, paddingVertical: 10 },
  permIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.light, alignItems: 'center', justifyContent: 'center' },
  permTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  permSub: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 18 },
  bankSelectWrap: { gap: 8 },
  bankSelectTrigger: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14,
    borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  bankSelectValue: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.ink },
  bankSelectCode: { fontSize: 12, fontWeight: '600', color: colors.muted },
  bankSelectMenu: { borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, overflow: 'hidden' },
  bankSearchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 44,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline, backgroundColor: colors.light },
  bankSearchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 8 },
  bankSearchClear: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  bankList: { maxHeight: 220 },
  bankOption: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 14,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  bankOptionActive: { backgroundColor: colors.light },
  bankOptionName: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.ink },
  bankOptionCode: { fontSize: 12, color: colors.muted },
  bankEmpty: { padding: 14, textAlign: 'center', fontSize: 13, color: colors.muted },
  bankDot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  qrResultHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qrBadge: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#eaf7f0', alignItems: 'center', justifyContent: 'center' },
  qrBankName: { fontSize: 16, fontWeight: '700', color: colors.ink },
  qrRecipient: { fontSize: 12, fontWeight: '500', color: colors.muted },
  rescanBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7,
    borderRadius: radius.pill, backgroundColor: colors.light },
  rescanText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: colors.light },
  accountLabel: { fontSize: 11, color: colors.muted, fontWeight: '500' },
  accountNumber: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: 0.4 },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  copyText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  amountPreview: { fontSize: 13, fontWeight: '700', color: colors.ink, marginTop: -space.xs },
});
