import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

type Row = { path: string; payload: string };
let database: Promise<SQLite.SQLiteDatabase> | undefined;
let currentUser: string | null = null;
const values = new Map<string, unknown>();

async function db() {
  database ??= SQLite.openDatabaseAsync('expense-manager-local.db').then(async connection => {
    await connection.execAsync(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS local_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS api_snapshot (
        user_id TEXT NOT NULL, path TEXT NOT NULL, payload TEXT NOT NULL,
        PRIMARY KEY (user_id, path)
      );`);
    return connection;
  });
  return database;
}

export async function prepareLocalData(hasCredentials: boolean) {
  if (Platform.OS === 'web') return;
  const connection = await db();
  const active = await connection.getFirstAsync<{ value: string }>("SELECT value FROM local_meta WHERE key = 'active_user'");
  currentUser = hasCredentials ? active?.value ?? null : null;
  values.clear();
  if (!currentUser) return;
  const rows = await connection.getAllAsync<Row>('SELECT path, payload FROM api_snapshot WHERE user_id = ?', currentUser);
  for (const row of rows) {
    try { values.set(row.path, JSON.parse(row.payload)); } catch { /* Ignore a damaged snapshot. */ }
  }
}

export function cached<T>(path: string): T | undefined {
  return values.get(path) as T | undefined;
}

export async function remember<T>(path: string, payload: T) {
  if (Platform.OS === 'web' || !currentUser || path.startsWith('/auth/csrf')) return;
  values.set(path, payload);
  const connection = await db();
  await connection.runAsync('INSERT OR REPLACE INTO api_snapshot (user_id, path, payload) VALUES (?, ?, ?)',
    currentUser, path, JSON.stringify(payload));
}

export async function setLocalUser(userId: string) {
  if (Platform.OS === 'web') return;
  if (currentUser !== userId) {
    currentUser = userId;
    values.clear();
    const rows = await (await db()).getAllAsync<Row>('SELECT path, payload FROM api_snapshot WHERE user_id = ?', userId);
    for (const row of rows) {
      try { values.set(row.path, JSON.parse(row.payload)); } catch { /* Ignore a damaged snapshot. */ }
    }
  }
  await (await db()).runAsync("INSERT OR REPLACE INTO local_meta (key, value) VALUES ('active_user', ?)", userId);
}

export async function clearLocalUser() {
  if (Platform.OS === 'web') return;
  const old = currentUser;
  currentUser = null;
  values.clear();
  const connection = await db();
  await connection.runAsync("DELETE FROM local_meta WHERE key = 'active_user'");
  if (old) await connection.runAsync('DELETE FROM api_snapshot WHERE user_id = ?', old);
}

export async function recordMutation(path: string, method: string, result: unknown) {
  if (Platform.OS === 'web' || !currentUser) return;
  const match = /^\/funds\/([^/]+)\/(accounts|categories|transactions|members|invitations)(?:\/([^/]+))?$/.exec(path);
  if (path === '/funds' && method === 'POST' && result && typeof result === 'object') {
    const rows = cached<{ id: string }[]>('/funds');
    if (rows) await remember('/funds', [...rows, result as { id: string }]);
    return;
  }
  if (!match) return;
  const [, fundId, resource, itemId] = match;
  const prefix = `/funds/${fundId}`;
  const listPath = `${prefix}/${resource}`;
  const list = resource === 'transactions' ? undefined : cached<{ id: string }[]>(listPath);
  if (list && result && method !== 'DELETE') {
    const updated = result as { id?: string };
    if (updated.id) await remember(listPath, list.some(row => row.id === updated.id)
      ? list.map(row => row.id === updated.id ? updated as { id: string } : row)
      : [updated as { id: string }, ...list]);
  } else if (list && method === 'DELETE' && itemId) {
    await remember(listPath, list.filter(row => row.id !== itemId));
  }
  if (resource !== 'transactions') return;
  for (const [key, value] of values) {
    if (!key.startsWith(`${prefix}/transactions`) || !value || typeof value !== 'object' || !('items' in value)) continue;
    const page = value as { items: { id: string }[]; nextCursor: string | null };
    const changed = result as { id?: string; kind?: string; occurredOn?: string } | null;
    if (method !== 'DELETE' && (!changed?.kind || !changed.occurredOn)) continue;
    const rows = page.items.filter(row => row.id !== itemId && row.id !== changed?.id);
    const params = new URLSearchParams(key.split('?', 2)[1] ?? '');
    const matchesFilter = !params.get('kind') || params.get('kind') === changed?.kind;
    const matchesMonth = !params.get('month') || changed?.occurredOn?.startsWith(params.get('month')!);
    if (method !== 'DELETE' && changed?.id && !params.has('cursor') && matchesFilter && matchesMonth) {
      rows.unshift(changed as { id: string });
    }
    await remember(key, { ...page, items: rows });
  }
}
