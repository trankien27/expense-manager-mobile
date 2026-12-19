import { useEffect, useMemo, useState } from 'react';
import { Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatMoney } from './domain';
import {
  DEFAULT_AMOUNT_BOX,
  DEFAULT_NOTE_BOX,
  isReceiptOcrSupported,
  loadReceiptTemplates,
  pickReceiptImage,
  saveReceiptTemplates,
  scanReceiptImage,
} from './receipt-ocr';
import type { NormalizedRect, PickedReceiptImage, ReceiptTemplate } from './receipt-ocr';
import { radius, space } from './design';
import { useTheme } from './theme';
import { Action, colors, ErrorNote, Field, Icon, Sheet } from './ui';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function DraggableRoiBox({
  box,
  stageWidth,
  stageHeight,
  color,
  label,
  onChange,
}: {
  box: NormalizedRect;
  stageWidth: number;
  stageHeight: number;
  color: string;
  label: string;
  onChange: (next: NormalizedRect) => void;
}) {
  const moveResponder = useMemo(() => {
    const start = box;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        const sw = Math.max(1, stageWidth);
        const sh = Math.max(1, stageHeight);
        const nx = clamp(start.x + g.dx / sw, 0, 1 - start.w);
        const ny = clamp(start.y + g.dy / sh, 0, 1 - start.h);
        onChange({ ...start, x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)) });
      },
    });
  }, [box, onChange, stageHeight, stageWidth]);

  const resizeResponder = useMemo(() => {
    const start = box;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        const sw = Math.max(1, stageWidth);
        const sh = Math.max(1, stageHeight);
        const nw = clamp(start.w + g.dx / sw, 0.16, 1 - start.x);
        const nh = clamp(start.h + g.dy / sh, 0.06, 1 - start.y);
        onChange({ ...start, w: Number(nw.toFixed(3)), h: Number(nh.toFixed(3)) });
      },
    });
  }, [box, onChange, stageHeight, stageWidth]);

  return (
    <View
      {...moveResponder.panHandlers}
      style={[
        styles.roiBox,
        {
          left: box.x * stageWidth,
          top: box.y * stageHeight,
          width: box.w * stageWidth,
          height: box.h * stageHeight,
          borderColor: color,
          backgroundColor: `${color}22`,
        },
      ]}
    >
      <View style={[styles.roiTag, { backgroundColor: color }]}>
        <Text style={styles.roiTagText}>{label}</Text>
      </View>
      <View {...resizeResponder.panHandlers} style={[styles.roiHandle, { borderColor: color }]} />
    </View>
  );
}

export function ReceiptTemplateManagerSheet({
  close,
  onSaved,
}: {
  close: () => void;
  onSaved?: (msg: string) => void;
}) {
  const { palette } = useTheme();
  const [templates, setTemplates] = useState<ReceiptTemplate[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [amountBox, setAmountBox] = useState<NormalizedRect>(DEFAULT_AMOUNT_BOX);
  const [noteBox, setNoteBox] = useState<NormalizedRect>(DEFAULT_NOTE_BOX);
  const [sample, setSample] = useState<PickedReceiptImage | null>(null);
  const [stageWidth, setStageWidth] = useState(290);
  const [testResult, setTestResult] = useState<{ amount: string; note: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadReceiptTemplates().then(data => {
      setTemplates(data.templates);
      setActiveId(data.activeId);
      const first = data.templates.find(t => t.id === data.activeId) ?? data.templates[0];
      if (first) {
        setEditingId(first.id);
        setName(first.name);
        setAmountBox(first.amountBox);
        setNoteBox(first.noteBox);
      }
    });
  }, []);

  const aspect = sample && sample.width > 0 && sample.height > 0 ? sample.height / sample.width : 1.75;
  const stageHeight = Math.round(clamp(stageWidth * aspect, 280, 440));

  async function chooseSampleImage() {
    setError('');
    setTestResult(null);
    try {
      const picked = await pickReceiptImage();
      if (picked) setSample(picked);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không chọn được ảnh biên lai');
    }
  }

  async function runTestOcr() {
    if (!sample) {
      setError('Hãy chọn 1 ảnh biên lai mẫu trước để thử nhận diện.');
      return;
    }
    setTesting(true);
    setError('');
    try {
      const res = await scanReceiptImage(sample.uri, {
        id: editingId ?? 'draft',
        name: name.trim() || 'Mẫu nháp',
        amountBox,
        noteBox,
      });
      setTestResult({ amount: res.amount, note: res.note });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không đọc được chữ từ ảnh');
    } finally {
      setTesting(false);
    }
  }

  async function saveCurrentTemplate() {
    const cleanName = name.trim() || `Ngân hàng ${templates.length + 1}`;
    const id = editingId ?? `tpl_${Date.now()}`;
    const nextItem: ReceiptTemplate = { id, name: cleanName, amountBox, noteBox };
    const exists = templates.some(t => t.id === id);
    const nextList = exists
      ? templates.map(t => (t.id === id ? nextItem : t))
      : [...templates, nextItem];
    setTemplates(nextList);
    setActiveId(id);
    setEditingId(id);
    setName(cleanName);
    await saveReceiptTemplates(nextList, id);
    onSaved?.(`Đã lưu mẫu quét "${cleanName}" làm mặc định`);
    close();
  }

  async function selectTemplate(tpl: ReceiptTemplate) {
    setEditingId(tpl.id);
    setActiveId(tpl.id);
    setName(tpl.name);
    setAmountBox(tpl.amountBox);
    setNoteBox(tpl.noteBox);
    setTestResult(null);
    await saveReceiptTemplates(templates, tpl.id);
  }

  async function removeTemplate(id: string) {
    const nextList = templates.filter(t => t.id !== id);
    const nextActive = activeId === id ? (nextList[0]?.id ?? null) : activeId;
    setTemplates(nextList);
    setActiveId(nextActive);
    if (editingId === id) {
      const fallback = nextList[0];
      setEditingId(fallback?.id ?? null);
      setName(fallback?.name ?? '');
      setAmountBox(fallback?.amountBox ?? DEFAULT_AMOUNT_BOX);
      setNoteBox(fallback?.noteBox ?? DEFAULT_NOTE_BOX);
    }
    await saveReceiptTemplates(nextList, nextActive);
  }

  function startNewTemplate() {
    setEditingId(null);
    setName('');
    setAmountBox(DEFAULT_AMOUNT_BOX);
    setNoteBox(DEFAULT_NOTE_BOX);
    setTestResult(null);
  }

  return (
    <Sheet title="Cấu hình mẫu quét biên lai" close={close}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 14 }}>
        <Text style={[styles.hint, { color: palette.muted }]}>
          Chọn 1 ảnh biên lai ngân hàng bạn hay dùng, kéo 2 khung vào đúng vị trí Số tiền và Nội dung rồi lưu. Từ lần sau bấm Quét biên lai trên Widget là tự điền thẳng vào màn Ghi tiền!
        </Text>

        {templates.length > 0 && (
          <View style={styles.chipWrap}>
            {templates.map(tpl => {
              const isSelected = tpl.id === editingId;
              return (
                <View key={tpl.id} style={[styles.tplChip, isSelected && { borderColor: palette.accent, backgroundColor: palette.light }]}>
                  <Pressable onPress={() => void selectTemplate(tpl)} style={styles.tplChipMain}>
                    <Text style={[styles.tplChipText, { color: isSelected ? palette.accent : palette.ink }]}>
                      {tpl.id === activeId ? '★ ' : ''}{tpl.name}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => void removeTemplate(tpl.id)} hitSlop={8}>
                    <Icon name="close-circle" size={16} color={palette.muted} />
                  </Pressable>
                </View>
              );
            })}
            <Pressable onPress={startNewTemplate} style={[styles.tplChip, { borderStyle: 'dashed', borderColor: palette.border }]}>
              <Text style={[styles.tplChipText, { color: palette.accent }]}>+ Mẫu mới</Text>
            </Pressable>
          </View>
        )}

        <Field
          label="Tên ngân hàng / mẫu"
          value={name}
          onChangeText={setName}
          placeholder="Ví dụ: MB Bank, Vietcombank, MoMo..."
        />

        <Action
          label={sample ? 'Đổi ảnh biên lai mẫu' : 'Chọn ảnh biên lai mẫu từ máy'}
          icon="image-outline"
          tone="light"
          onPress={() => void chooseSampleImage()}
          disabled={!isReceiptOcrSupported()}
        />

        <View
          style={[styles.stage, { height: stageHeight, borderColor: palette.border }]}
          onLayout={e => {
            const w = Math.floor(e.nativeEvent.layout.width);
            if (w > 120 && Math.abs(w - stageWidth) > 2) setStageWidth(w);
          }}
        >
          {sample ? (
            <Image source={{ uri: sample.uri }} style={{ width: stageWidth, height: stageHeight }} resizeMode="contain" />
          ) : (
            <View style={styles.emptyStage}>
              <Icon name="scan-outline" size={32} color={palette.muted} />
              <Text style={[styles.emptyStageText, { color: palette.muted }]}>
                Chọn ảnh biên lai để kéo căn chỉnh 2 khung chuẩn nhất{'\n'}(hoặc kéo trực tiếp theo tỷ lệ màn hình)
              </Text>
            </View>
          )}
          <DraggableRoiBox
            box={amountBox}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            color="#10B981"
            label="Số tiền"
            onChange={setAmountBox}
          />
          <DraggableRoiBox
            box={noteBox}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            color="#3B82F6"
            label="Nội dung CK"
            onChange={setNoteBox}
          />
        </View>

        {sample && (
          <Action
            label={testing ? 'Đang quét thử...' : 'Thử nhận diện 2 vùng đã khoanh'}
            icon="sparkles-outline"
            tone="light"
            loading={testing}
            onPress={() => void runTestOcr()}
          />
        )}

        {testResult && (
          <View style={[styles.resultBox, { backgroundColor: palette.light, borderColor: palette.border }]}>
            <Text style={[styles.resultRow, { color: palette.ink }]}>
              Số tiền: <Text style={{ fontWeight: '800', color: palette.danger }}>
                {testResult.amount ? formatMoney(testResult.amount) : 'Chưa thấy số tiền'}
              </Text>
            </Text>
            <Text style={[styles.resultRow, { color: palette.ink }]}>
              Nội dung: <Text style={{ fontWeight: '700' }}>{testResult.note || 'Chưa thấy nội dung'}</Text>
            </Text>
          </View>
        )}

        <ErrorNote error={error} />

        <Action
          label="Lưu mẫu & đặt làm mặc định"
          icon="checkmark-circle-outline"
          tone="primary"
          onPress={() => void saveCurrentTemplate()}
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12.5, lineHeight: 18 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tplChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.white,
  },
  tplChipMain: { paddingRight: 2 },
  tplChipText: { fontSize: 12, fontWeight: '700' },
  stage: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1.5,
    backgroundColor: '#F4F7FB',
    overflow: 'hidden',
    position: 'relative',
  },
  emptyStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  emptyStageText: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  roiBox: {
    position: 'absolute',
    borderWidth: 2.5,
    borderRadius: 10,
  },
  roiTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderBottomRightRadius: 8,
    borderTopLeftRadius: 6,
  },
  roiTagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  roiHandle: {
    position: 'absolute',
    right: -7,
    bottom: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
  },
  resultBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: space.sm,
    gap: 4,
  },
  resultRow: { fontSize: 12.5 },
});
