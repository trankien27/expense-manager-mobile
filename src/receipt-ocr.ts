import * as SecureStore from 'expo-secure-store';
import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

export type NormalizedRect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type ReceiptTemplate = {
  id: string;
  name: string;
  amountBox: NormalizedRect;
  noteBox: NormalizedRect;
};

export type PickedReceiptImage = {
  uri: string;
  width: number;
  height: number;
};

export type ReceiptScanResult = {
  amount: string;
  note: string;
  rawText: string;
  usedTemplate: boolean;
  templateName?: string;
};

type NativeReceiptOcr = {
  pickImage?: () => Promise<PickedReceiptImage | null>;
  recognizeReceipt?: (
    uri: string,
    amountBoxJson: string | null,
    noteBoxJson: string | null
  ) => Promise<{ amount: string; note: string; rawText: string; usedTemplate: boolean }>;
  consumePendingAction?: () => Promise<string | null>;
};

const TEMPLATES_KEY = 'chi_tieu_receipt_templates_v1';
const ACTIVE_TEMPLATE_KEY = 'chi_tieu_receipt_active_template_v1';

export const DEFAULT_AMOUNT_BOX: NormalizedRect = { x: 0.14, y: 0.26, w: 0.72, h: 0.13 };
export const DEFAULT_NOTE_BOX: NormalizedRect = { x: 0.08, y: 0.64, w: 0.84, h: 0.14 };

function getNativeOcr(): NativeReceiptOcr | null {
  if (Platform.OS !== 'android') return null;
  const mod = (NativeModules as { ChiTieuReceiptOcr?: NativeReceiptOcr }).ChiTieuReceiptOcr;
  return mod ?? null;
}

export function isReceiptOcrSupported(): boolean {
  return Boolean(getNativeOcr()?.recognizeReceipt);
}

async function readStore(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
  }
  try { return await SecureStore.getItemAsync(key); } catch { return null; }
}

async function writeStore(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try { globalThis.localStorage?.setItem(key, value); } catch { /* ignore */ }
    return;
  }
  try { await SecureStore.setItemAsync(key, value); } catch { /* ignore */ }
}

export async function loadReceiptTemplates(): Promise<{
  templates: ReceiptTemplate[];
  activeId: string | null;
}> {
  const [raw, activeId] = await Promise.all([readStore(TEMPLATES_KEY), readStore(ACTIVE_TEMPLATE_KEY)]);
  let templates: ReceiptTemplate[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        templates = parsed.filter(
          (item): item is ReceiptTemplate =>
            Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.amountBox && item.noteBox)
        );
      }
    } catch {
      templates = [];
    }
  }
  const resolvedActive = activeId && templates.some(t => t.id === activeId)
    ? activeId
    : (templates[0]?.id ?? null);
  return { templates, activeId: resolvedActive };
}

export async function saveReceiptTemplates(templates: ReceiptTemplate[], activeId: string | null): Promise<void> {
  await Promise.all([
    writeStore(TEMPLATES_KEY, JSON.stringify(templates)),
    writeStore(ACTIVE_TEMPLATE_KEY, activeId ?? ''),
  ]);
}

export async function pickReceiptImage(): Promise<PickedReceiptImage | null> {
  const mod = getNativeOcr();
  if (!mod?.pickImage) return null;
  return mod.pickImage();
}

export async function scanReceiptImage(
  uri: string,
  template?: ReceiptTemplate | null
): Promise<ReceiptScanResult> {
  const mod = getNativeOcr();
  if (!mod?.recognizeReceipt) {
    throw new Error('Tính năng quét biên lai offline hiện hỗ trợ trên app Android.');
  }
  const raw = await mod.recognizeReceipt(
    uri,
    template ? JSON.stringify(template.amountBox) : null,
    template ? JSON.stringify(template.noteBox) : null
  );
  return {
    amount: raw.amount || '',
    note: raw.note || '',
    rawText: raw.rawText || '',
    usedTemplate: Boolean(raw.usedTemplate),
    templateName: template?.name,
  };
}

export async function consumePendingWidgetAction(): Promise<string | null> {
  const mod = getNativeOcr();
  if (!mod?.consumePendingAction) return null;
  try {
    return await mod.consumePendingAction();
  } catch {
    return null;
  }
}

export function subscribeWidgetAction(listener: (action: string) => void): () => void {
  if (Platform.OS !== 'android') return () => {};
  const sub = DeviceEventEmitter.addListener('ChiTieuWidgetAction', (action: string) => {
    if (typeof action === 'string' && action) listener(action);
  });
  return () => sub.remove();
}
