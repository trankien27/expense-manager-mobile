import { fetch as nativeFetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const sessionName = '__Host-ChiTieu';
const antiforgeryName = '__Host-ChiTieuCsrf';
const storeKey = 'expense_manager_session_v1';
const configured = (process.env.EXPO_PUBLIC_API_ORIGIN ?? 'https://expense-manager-be.fly.dev').trim();
const configuredOrigin = new URL(configured);
if (configuredOrigin.protocol !== 'https:' || configuredOrigin.pathname !== '/' ||
    configuredOrigin.username || configuredOrigin.password || configuredOrigin.search || configuredOrigin.hash) {
  throw new Error('EXPO_PUBLIC_API_ORIGIN phải là origin HTTPS của API.');
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

let session: string | null = null;
let antiCookie: string | null = null;
let csrfToken: string | undefined;
let csrfRequest: Promise<string> | undefined;
let restoreRequest: Promise<void> | undefined;

function restoreSession() {
  if (Platform.OS === 'web') return Promise.resolve();
  restoreRequest ??= SecureStore.getItemAsync(storeKey).then(value => {
    if (value) {
      const cookie = JSON.parse(value) as { origin?: string; value?: string };
      if (cookie.origin === configuredOrigin.origin && typeof cookie.value === 'string') session = cookie.value;
    }
  }).catch(() => {});
  return restoreRequest;
}

function cookieUpdates(headers: Headers) {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const all = getSetCookie?.call(headers);
  const cookies = all?.length ? all : [headers.get('set-cookie') ?? ''];
  return cookies.flatMap(value => value.split(/,(?=\s*[^=;,\s]+=)/)).map(value => value.trim());
}

async function rememberCookies(headers: Headers) {
  for (const cookie of cookieUpdates(headers)) {
    const pair = cookie.split(';', 1)[0];
    const index = pair.indexOf('=');
    if (index < 0) continue;
    const name = pair.slice(0, index);
    const value = pair.slice(index + 1);
    if (name === antiforgeryName) antiCookie = value || null;
    if (name === sessionName && value !== session) {
      session = value || null;
      if (session) await SecureStore.setItemAsync(storeKey, JSON.stringify({ origin: configuredOrigin.origin, value: session }));
      else await SecureStore.deleteItemAsync(storeKey);
    }
  }
}

function resetCsrf() {
  csrfToken = undefined;
  csrfRequest = undefined;
}

export async function clearSession() {
  await restoreSession();
  resetCsrf();
  session = null;
  antiCookie = null;
  if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(storeKey);
}

async function send<T>(path: string, method: string, body?: unknown, version?: number, token?: string): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (version !== undefined) headers['If-Match'] = `"${version}"`;
  if (token) headers['X-CSRF-Token'] = token;
  const isWeb = Platform.OS === 'web';
  if (!isWeb) {
    const cookies = [session && `${sessionName}=${session}`, antiCookie && `${antiforgeryName}=${antiCookie}`].filter(Boolean);
    if (cookies.length) headers.Cookie = cookies.join('; ');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const url = `${isWeb ? '' : configuredOrigin.origin}/api/v1${path}`;
    const transport = isWeb ? globalThis.fetch : nativeFetch;
    const response = await transport(url, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      credentials: isWeb ? 'same-origin' : 'omit', redirect: 'error', signal: controller.signal,
    });
    if (!isWeb) await rememberCookies(response.headers);
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new ApiError(response.status, error?.code ?? 'http_error', error?.message ?? 'Máy chủ chưa sẵn sàng. Thử lại sau.');
    }
    return response.status === 204 ? undefined as T : response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new Error('Không thể kết nối với máy chủ. Kiểm tra mạng rồi thử lại.');
  } finally {
    clearTimeout(timeout);
  }
}

function getCsrf() {
  if (csrfToken) return Promise.resolve(csrfToken);
  csrfRequest ??= send<{ token: string }>('/auth/csrf', 'GET').then(response => {
    csrfToken = response.token;
    return response.token;
  }).finally(() => { csrfRequest = undefined; });
  return csrfRequest;
}

export async function api<T>(path: string, method = 'GET', body?: unknown, version?: number): Promise<T> {
  await restoreSession();
  if (method === 'GET') return send<T>(path, method);
  const token = await getCsrf();
  try {
    const result = await send<T>(path, method, body, version, token);
    if (path === '/auth/login' || path === '/auth/logout') resetCsrf();
    return result;
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'csrf_invalid') throw error;
    resetCsrf();
    const result = await send<T>(path, method, body, version, await getCsrf());
    if (path === '/auth/login' || path === '/auth/logout') resetCsrf();
    return result;
  }
}
