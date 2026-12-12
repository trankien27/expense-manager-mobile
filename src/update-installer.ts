import * as Application from 'expo-application';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import type { UpdateCheck } from './updates';

type InstallPhase = 'idle' | 'downloading' | 'ready' | 'opening' | 'error';
export type InstallState = { phase: InstallPhase; percent: number | null; version?: string; error?: string };

let state: InstallState = { phase: 'idle', percent: null };
let fileUri: string | null = null;
const listeners = new Set<() => void>();

function publish(next: InstallState) {
  state = next;
  listeners.forEach(listener => listener());
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getInstallState() { return state; }

export async function openInstaller() {
  if (Platform.OS !== 'android' || !fileUri || !state.version) return;
  const version = state.version;
  publish({ phase: 'opening', percent: 100, version });
  try {
    const contentUri = await FileSystem.getContentUriAsync(fileUri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri, type: 'application/vnd.android.package-archive', flags: 1,
    });
    // Android may terminate this process while replacing the APK. If the user cancels,
    // keep the downloaded file so they can retry without another network request.
    publish({ phase: 'ready', percent: 100, version });
  } catch (error) {
    publish({ phase: 'ready', percent: 100, version,
      error: error instanceof Error ? error.message : 'Không mở được trình cài đặt Android.' });
  }
}

export async function openInstallPermissionSettings() {
  if (Platform.OS !== 'android') return;
  const packageName = Application.applicationId;
  await IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
    data: packageName ? `package:${packageName}` : undefined,
  });
}

export async function downloadAndInstall(update: UpdateCheck) {
  if (Platform.OS !== 'android' || update.status !== 'update' || !update.apkUrl || !update.latestVersion) return;
  if (state.phase === 'downloading' || state.phase === 'opening') return;
  const prefix = 'https://github.com/trankien27/expense-manager-mobile/releases/download/';
  if (!update.apkUrl.startsWith(prefix) || !/^\d+\.\d+\.\d+$/.test(update.latestVersion)) {
    publish({ phase: 'error', percent: null, error: 'Đường dẫn bản cập nhật không hợp lệ.' });
    return;
  }
  const destination = FileSystem.documentDirectory;
  if (!destination) {
    publish({ phase: 'error', percent: null, error: 'Không truy cập được bộ nhớ của app.' });
    return;
  }
  const target = `${destination}chi-tieu-update.apk`;
  fileUri = null;
  publish({ phase: 'downloading', percent: 0, version: update.latestVersion });
  try {
    await FileSystem.deleteAsync(target, { idempotent: true });
    const transfer = FileSystem.createDownloadResumable(update.apkUrl, target, {}, progress => {
      const total = update.apkSize ?? progress.totalBytesExpectedToWrite;
      const percent = total > 0 ? Math.min(99, Math.floor(progress.totalBytesWritten / total * 100)) : null;
      if (percent !== state.percent) publish({ phase: 'downloading', percent, version: update.latestVersion });
    });
    const result = await transfer.downloadAsync();
    if (!result || result.status !== 200) throw new Error(`Tải APK không thành công (HTTP ${result?.status ?? 'không rõ'}).`);
    const info = await FileSystem.getInfoAsync(target);
    if (!info.exists || info.isDirectory || info.size < 1024 * 1024 ||
      (update.apkSize && info.size !== update.apkSize)) throw new Error('File APK tải về không đầy đủ.');
    const signature = await FileSystem.readAsStringAsync(target, { encoding: FileSystem.EncodingType.Base64, position: 0, length: 4 });
    if (signature !== 'UEsDBA==') throw new Error('File tải về không phải APK hợp lệ.');
    fileUri = target;
    publish({ phase: 'ready', percent: 100, version: update.latestVersion });
    await openInstaller();
  } catch (error) {
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
    publish({ phase: 'error', percent: null, version: update.latestVersion,
      error: error instanceof Error ? error.message : 'Không tải được bản cập nhật.' });
  }
}
