import { fetch as nativeFetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { cached, clearLocalUser, prepareLocalData, recordMutation, remember, setLocalUser, withPendingOverlay } from './local-data';
import { demoApi } from './demo-api';

const sessionName = '__Host-ChiTieu';
const antiforgeryName = '__Host-ChiTieuCsrf';
const storeKey = 'expense_manager_session_v1';
const refreshStoreKey = 'expense_manager_refresh_v1';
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
let refreshToken: string | null = null;
let antiCookie: string | null = null;
let csrfToken: string | undefined;
let csrfRequest: Promise<string> | undefined;
let restoreRequest: Promise<void> | undefined;
let refreshRequest: Promise<void> | undefined;

function restoreSession() {
  if (Platform.OS === 'web') return Promise.resolve();
  restoreRequest ??= Promise.all([SecureStore.getItemAsync(storeKey), SecureStore.getItemAsync(refreshStoreKey)])
    .then(([cookieValue, tokenValue]) => {
      if (cookieValue) {
        try {
          const cookie = JSON.parse(cookieValue) as { origin?: string; value?: string };
          if (cookie.origin === configuredOrigin.origin && typeof cookie.value === 'string') session = cookie.value;
        } catch { /* Ignore a damaged old cookie and try the refresh token. */ }
      }
      if (tokenValue) {
        try {
          const token = JSON.parse(tokenValue) as { origin?: string; value?: string };
          if (token.origin === configuredOrigin.origin && typeof token.value === 'string') refreshToken = token.value;
        } catch { /* A damaged token requires signing in again. */ }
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

async function rememberRefreshToken(value: string | null) {
  refreshToken = value;
  if (Platform.OS === 'web') return;
  if (value) await SecureStore.setItemAsync(refreshStoreKey, JSON.stringify({ origin: configuredOrigin.origin, value }));
  else await SecureStore.deleteItemAsync(refreshStoreKey);
}

export async function clearSession() {
  await restoreSession();
  resetCsrf();
  session = null;
  antiCookie = null;
  refreshToken = null;
  if (Platform.OS !== 'web') await Promise.all([
    SecureStore.deleteItemAsync(storeKey), SecureStore.deleteItemAsync(refreshStoreKey),
  ]);
  try { await clearLocalUser(); } catch { /* Session removal must still succeed if the local database is unavailable. */ }
}

export async function prepareOfflineData() {
  await restoreSession();
  await prepareLocalData(Boolean(session || refreshToken));
}

export { cached };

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

async function refreshSession() {
  if (Platform.OS === 'web' || !refreshToken) throw new ApiError(401, 'refresh_missing', 'Vui lòng đăng nhập lại.');
  refreshRequest ??= (async () => {
    const current = refreshToken;
    try {
      let response: { refreshToken: string };
      try { response = await send('/auth/mobile/refresh', 'POST', { refreshToken: current }, undefined, await getCsrf()); }
      catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'csrf_invalid') throw error;
        resetCsrf();
        response = await send('/auth/mobile/refresh', 'POST', { refreshToken: current }, undefined, await getCsrf());
      }
      await rememberRefreshToken(response.refreshToken);
      resetCsrf();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await clearSession();
      throw error;
    }
  })().finally(() => { refreshRequest = undefined; });
  return refreshRequest;
}

async function sendAuthenticated<T>(path: string, method: string, body?: unknown, version?: number, token?: string): Promise<T> {
  try { return await send<T>(path, method, body, version, token); }
  catch (error) {
    if (Platform.OS === 'web' || path.startsWith('/auth/mobile/') || path === '/auth/login' ||
      !(error instanceof ApiError) || error.status !== 401 || !refreshToken) throw error;
    await refreshSession();
    return send<T>(path, method, body, version, token);
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, version?: number): Promise<T> {
  if (process.env.EXPO_PUBLIC_DEMO === '1') return demoApi<T>(path, method);
  await restoreSession();
  if (method === 'GET') {
    try {
      const result = await sendAuthenticated<T>(path, method);
      try {
        if (path === '/auth/me' && result && typeof result === 'object' && 'id' in result)
          await setLocalUser(String(result.id));
        await remember(path, result);
      } catch { /* A cache failure must not hide a successful API response. */ }
      return withPendingOverlay(path, result);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status >= 500) {
        const local = cached<T>(path);
        if (local !== undefined) return local;
      }
      throw error;
    }
  }
  const token = await getCsrf();
  try {
    const result = await sendAuthenticated<T>(path, method, body, version, token);
    if (path === '/auth/login' || path === '/auth/logout' || path === '/auth/mobile/login' || path === '/auth/mobile/logout') resetCsrf();
    try { await recordMutation(path, method, result); } catch { /* Server write already succeeded. */ }
    return result;
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'csrf_invalid') throw error;
    resetCsrf();
    const result = await sendAuthenticated<T>(path, method, body, version, await getCsrf());
    if (path === '/auth/login' || path === '/auth/logout' || path === '/auth/mobile/login' || path === '/auth/mobile/logout') resetCsrf();
    try { await recordMutation(path, method, result); } catch { /* Server write already succeeded. */ }
    return result;
  }
}

export async function login(username: string, password: string) {
  if (Platform.OS === 'web') return api('/auth/login', 'POST', { username, password });
  const result = await api<{ refreshToken: string }>('/auth/mobile/login', 'POST', { username, password });
  try { await clearLocalUser(); } catch { /* Login already succeeded. */ }
  await rememberRefreshToken(result.refreshToken);
}

export async function enrollRefreshToken() {
  await restoreSession();
  if (Platform.OS === 'web' || refreshToken) return;
  const result = await api<{ refreshToken: string }>('/auth/mobile/enroll', 'POST');
  await rememberRefreshToken(result.refreshToken);
}

export async function logout() {
  await restoreSession();
  if (Platform.OS !== 'web' && refreshToken)
    await api('/auth/mobile/logout', 'POST', { refreshToken });
  else await api('/auth/logout', 'POST');
}
