import * as Application from 'expo-application';

const owner = 'trankien27';
const repository = 'expense-manager-mobile';
const apiUrl = `https://api.github.com/repos/${owner}/${repository}/releases/latest`;
const releaseBase = `https://github.com/${owner}/${repository}/releases`;

type ReleaseAsset = { name?: unknown; browser_download_url?: unknown; size?: unknown };
type GithubRelease = { tag_name?: unknown; html_url?: unknown; assets?: unknown };

export type UpdateCheck = {
  status: 'current' | 'update' | 'ahead' | 'no-release' | 'no-apk' | 'invalid-tag';
  installedVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  apkUrl?: string;
  apkSize?: number;
};

function versionParts(value: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim());
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.every(Number.isSafeInteger) ? parts as [number, number, number] : null;
}

export function compareVersions(a: string, b: string): number | null {
  const left = versionParts(a);
  const right = versionParts(b);
  if (!left || !right) return null;
  for (let index = 0; index < 3; index++) {
    if (left[index] !== right[index]) return Math.sign(left[index] - right[index]);
  }
  return 0;
}

export function classifyRelease(installedVersion: string, response: GithubRelease): UpdateCheck {
  const tag = typeof response.tag_name === 'string' ? response.tag_name.trim() : '';
  const releaseUrl = typeof response.html_url === 'string' &&
    response.html_url.startsWith(`${releaseBase}/tag/`) ? response.html_url : undefined;
  const result = compareVersions(tag, installedVersion);
  if (result === null) return { status: 'invalid-tag', installedVersion, latestVersion: tag || undefined, releaseUrl };
  const latestVersion = tag.replace(/^v/, '');
  if (result < 0) return { status: 'ahead', installedVersion, latestVersion, releaseUrl };
  if (result === 0) return { status: 'current', installedVersion, latestVersion, releaseUrl };
  const assets: ReleaseAsset[] = Array.isArray(response.assets) ? response.assets : [];
  const apk = assets.find(asset => typeof asset.name === 'string' && asset.name.toLowerCase().endsWith('.apk') &&
    typeof asset.browser_download_url === 'string' && asset.browser_download_url.startsWith(`${releaseBase}/download/`));
  if (!apk) return { status: 'no-apk', installedVersion, latestVersion, releaseUrl };
  return { status: 'update', installedVersion, latestVersion, releaseUrl, apkUrl: apk.browser_download_url as string,
    apkSize: typeof apk.size === 'number' && Number.isSafeInteger(apk.size) && apk.size > 0 ? apk.size : undefined };
}

export async function checkForUpdates(): Promise<UpdateCheck> {
  const installedVersion = Application.nativeApplicationVersion;
  if (!installedVersion) throw new Error('Không xác định được phiên bản app đang cài.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(apiUrl, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10', 'User-Agent': 'ChiTieuMobile' },
      signal: controller.signal,
    });
    if (response.status === 404) return { status: 'no-release', installedVersion };
    if (!response.ok) throw new Error(`Không kiểm tra được GitHub Releases (HTTP ${response.status}).`);
    return classifyRelease(installedVersion, await response.json() as GithubRelease);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('Kiểm tra cập nhật quá thời gian. Thử lại sau.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
