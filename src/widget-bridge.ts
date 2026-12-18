import { NativeModules, Platform } from 'react-native';
import { formatMoney, monthLabel } from './domain';
import type { Category, Monthly, Summary } from './domain';
import type { ThemePalette } from './theme';

type NativeWidgetBridge = {
  updateWidgetData?: (payloadJson: string) => void;
  requestPinWidget?: () => Promise<boolean>;
  openWidgetPermissionSettings?: () => Promise<boolean>;
};

function getNativeBridge(): NativeWidgetBridge | null {
  if (Platform.OS !== 'android') return null;
  const mod = (NativeModules as { ChiTieuWidget?: NativeWidgetBridge }).ChiTieuWidget;
  return mod ?? null;
}

export type WidgetCategorySlice = {
  name: string;
  percent: number;
  color: string;
};

export function syncHomeWidget({
  fundName,
  month,
  summary,
  monthly,
  categories,
  palette,
}: {
  fundName: string;
  month: string;
  summary?: Summary;
  monthly?: Monthly;
  categories: Category[];
  palette: ThemePalette;
}) {
  const bridge = getNativeBridge();
  if (!bridge?.updateWidgetData || !summary) return;

  // Group expense by root category so the widget donut & 4-row legend stay crisp.
  const rootMap = new Map<string, { name: string; amount: bigint }>();
  const categoryById = new Map(categories.map(item => [item.id, item]));
  const totalExpense = BigInt(monthly?.totalExpense ?? '0');

  for (const row of monthly?.expenseByCategory ?? []) {
    const amount = BigInt(row.amount || '0');
    if (amount <= 0n) continue;
    const rootId = row.parentId || row.categoryId || '__uncategorized__';
    const rootName = row.parentId
      ? (categoryById.get(row.parentId)?.name ?? row.name)
      : row.name;
    const prev = rootMap.get(rootId);
    rootMap.set(rootId, { name: rootName, amount: (prev?.amount ?? 0n) + amount });
  }

  const sorted = [...rootMap.values()].sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));
  const topSlices: WidgetCategorySlice[] = [];

  if (totalExpense > 0n && sorted.length > 0) {
    const primary = sorted.slice(0, 3);
    const rest = sorted.slice(3);
    primary.forEach((item, index) => {
      const pct = Math.max(1, Math.round(Number((item.amount * 100n) / totalExpense)));
      topSlices.push({
        name: item.name,
        percent: pct,
        color: palette.chartPalette[index % palette.chartPalette.length],
      });
    });
    if (rest.length === 1) {
      const pct = Math.max(1, Math.round(Number((rest[0].amount * 100n) / totalExpense)));
      topSlices.push({
        name: rest[0].name,
        percent: pct,
        color: palette.chartPalette[3 % palette.chartPalette.length],
      });
    } else if (rest.length > 1) {
      const restTotal = rest.reduce((acc, item) => acc + item.amount, 0n);
      const pct = Math.max(1, Math.round(Number((restTotal * 100n) / totalExpense)));
      topSlices.push({
        name: 'Khác',
        percent: pct,
        color: palette.chartPalette[7 % palette.chartPalette.length],
      });
    }
  }

  const now = new Date();
  const updatedAt = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const payload = {
    fundName,
    monthLabel: monthLabel(month),
    totalBalance: formatMoney(summary.totalBalance),
    totalExpense: formatMoney(monthly?.totalExpense ?? '0'),
    accentColor: palette.accent,
    inkColor: palette.ink,
    dangerColor: palette.danger,
    updatedAt,
    categories: topSlices,
  };

  try {
    bridge.updateWidgetData(JSON.stringify(payload));
  } catch {
    // Non-fatal widget update failure.
  }
}

export async function requestPinHomeWidget(): Promise<'pinned' | 'unsupported'> {
  const bridge = getNativeBridge();
  if (!bridge?.requestPinWidget) return 'unsupported';
  try {
    const ok = await bridge.requestPinWidget();
    return ok ? 'pinned' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export async function openWidgetPermissionSettings(): Promise<boolean> {
  const bridge = getNativeBridge();
  if (!bridge?.openWidgetPermissionSettings) return false;
  try {
    return await bridge.openWidgetPermissionSettings();
  } catch {
    return false;
  }
}
