import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import type { Category } from './domain';
import { applyPendingOverlay } from './overlay';
import type { PendingMutation } from './overlay';

type Row = { path: string; payload: string };
type PendingRow = {
  id: string; user_id: string; fund_id: string; op: string; local_id: string;
  server_id: string | null; version: number | null; request_id: string | null;
  payload: string | null; previous_tx: string | null; status: string;
  error: string | null; created_at: number; updated_at: number;
};

let database: Promise<SQLite.SQLiteDatabase> | undefined;
let currentUser: string | null = null;
const values = new Map<string, unknown>();
let pendingList: PendingMutation[] = [];
const listeners = new Set<() => void>();

function emitPending() {
  pendingList = [...pendingList];
  for (const listener of listeners) listener();
}

export function subscribePending(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getPendingMutations(): PendingMutation[] {
  return pendingList;
}

export function getCurrentLocalUser(): string | null {
  return currentUser;
}

async function db() {
  database ??= SQLite.openDatabaseAsync('expense-manager-local.db').then(async connection => {
    await connection.execAsync(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS local_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS api_snapshot (
        user_id TEXT NOT NULL, path TEXT NOT NULL, payload TEXT NOT NULL,
        PRIMARY KEY (user_id, path)
      );
      CREATE TABLE IF NOT EXISTS pending_mutations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        fund_id TEXT NOT NULL,
        op TEXT NOT NULL,
        local_id TEXT NOT NULL,
        server_id TEXT,
        version INTEGER,
        request_id TEXT,
        payload TEXT,
        previous_tx TEXT,
        status TEXT NOT NULL,
        error TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pending_user_created ON pending_mutations (user_id, created_at);`);
    return connection;
  });
  return database;
}

function fromPendingRow(row: PendingRow): PendingMutation | null {
  try {
    return {
      id: row.id,
      userId: row.user_id,
      fundId: row.fund_id,
      op: row.op as PendingMutation['op'],
      localId: row.local_id,
      serverId: row.server_id,
      version: row.version,
      requestId: row.request_id,
      payload: row.payload ? JSON.parse(row.payload) : null,
      previousTx: row.previous_tx ? JSON.parse(row.previous_tx) : null,
      status: row.status === 'syncing' ? 'pending' : (row.status as PendingMutation['status']),
      error: row.error,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

async function loadUserData(connection: SQLite.SQLiteDatabase, userId: string) {
  values.clear();
  const rows = await connection.getAllAsync<Row>('SELECT path, payload FROM api_snapshot WHERE user_id = ?', userId);
  for (const row of rows) {
    try { values.set(row.path, JSON.parse(row.payload)); } catch { /* Ignore a damaged snapshot. */ }
  }
  await connection.runAsync("UPDATE pending_mutations SET status = 'pending' WHERE user_id = ? AND status = 'syncing'", userId);
  const pendingRows = await connection.getAllAsync<PendingRow>(
    'SELECT * FROM pending_mutations WHERE user_id = ? ORDER BY created_at ASC', userId);
  pendingList = pendingRows.map(fromPendingRow).filter((item): item is PendingMutation => item !== null);
  emitPending();
}

export async function prepareLocalData(hasCredentials: boolean) {
  if (Platform.OS === 'web') return;
  const connection = await db();
  const active = await connection.getFirstAsync<{ value: string }>("SELECT value FROM local_meta WHERE key = 'active_user'");
  currentUser = hasCredentials ? active?.value ?? null : null;
  if (!currentUser) {
    values.clear();
    pendingList = [];
    emitPending();
    return;
  }
  await loadUserData(connection, currentUser);
}

export function withPendingOverlay<T>(path: string, data: T): T {
  return applyPendingOverlay(
    path,
    data,
    pendingList,
    fundId => values.get(`/funds/${fundId}/categories`) as Category[] | undefined,
  );
}

export function cached<T>(path: string): T | undefined {
  const raw = values.get(path) as T | undefined;
  if (raw === undefined) return undefined;
  return withPendingOverlay(path, raw);
}

export function rawCached<T>(path: string): T | undefined {
  return values.get(path) as T | undefined;
}

export function cachedPaths(prefix: string): string[] {
  const result: string[] = [];
  for (const key of values.keys()) {
    if (key.startsWith(prefix)) result.push(key);
  }
  return result;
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
  const connection = await db();
  if (currentUser !== userId) {
    currentUser = userId;
    await loadUserData(connection, userId);
  }
  await connection.runAsync("INSERT OR REPLACE INTO local_meta (key, value) VALUES ('active_user', ?)", userId);
}

export async function clearLocalUser() {
  if (Platform.OS === 'web') return;
  const old = currentUser;
  currentUser = null;
  values.clear();
  pendingList = [];
  emitPending();
  const connection = await db();
  await connection.runAsync("DELETE FROM local_meta WHERE key = 'active_user'");
  if (old) {
    await connection.runAsync('DELETE FROM api_snapshot WHERE user_id = ?', old);
    await connection.runAsync('DELETE FROM pending_mutations WHERE user_id = ?', old);
  }
}

export async function savePendingMutation(mutation: PendingMutation) {
  const index = pendingList.findIndex(item => item.id === mutation.id);
  if (index >= 0) pendingList[index] = mutation;
  else pendingList.push(mutation);
  emitPending();
  if (Platform.OS === 'web') return;
  const connection = await db();
  await connection.runAsync(
    `INSERT OR REPLACE INTO pending_mutations
      (id, user_id, fund_id, op, local_id, server_id, version, request_id, payload, previous_tx, status, error, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    mutation.id,
    mutation.userId,
    mutation.fundId,
    mutation.op,
    mutation.localId,
    mutation.serverId,
    mutation.version,
    mutation.requestId,
    mutation.payload ? JSON.stringify(mutation.payload) : null,
    mutation.previousTx ? JSON.stringify(mutation.previousTx) : null,
    mutation.status,
    mutation.error,
    mutation.createdAt,
    mutation.updatedAt,
  );
}

export async function removePendingMutation(id: string) {
  const before = pendingList.length;
  pendingList = pendingList.filter(item => item.id !== id);
  if (pendingList.length !== before) emitPending();
  if (Platform.OS === 'web') return;
  const connection = await db();
  await connection.runAsync('DELETE FROM pending_mutations WHERE id = ?', id);
}

export async function recordMutation(path: string, method: string, result: unknown) {
  if (Platform.OS === 'web' || !currentUser) return;
  const match = /^\/funds\/([^/]+)\/(accounts|categories|transactions|members|invitations)(?:\/([^/]+))?$/.exec(path);
  if (path === '/funds' && method === 'POST' && result && typeof result === 'object') {
    const rows = rawCached<{ id: string }[]>('/funds');
    if (rows) await remember('/funds', [...rows, result as { id: string }]);
    return;
  }
  if (!match) return;
  const [, fundId, resource, itemId] = match;
  const prefix = `/funds/${fundId}`;
  const listPath = `${prefix}/${resource}`;
  const list = resource === 'transactions' ? undefined : rawCached<{ id: string }[]>(listPath);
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
    const changed = result as { id?: string; kind?: string; occurredOn?: string; accountId?: string; targetAccountId?: string | null; categoryId?: string | null } | null;
    if (method !== 'DELETE' && (!changed?.kind || !changed.occurredOn)) continue;
    const rows = page.items.filter(row => row.id !== itemId && row.id !== changed?.id);
    const params = new URLSearchParams(key.split('?', 2)[1] ?? '');
    const matchesFilter = !params.get('kind') || params.get('kind') === changed?.kind;
    const matchesMonth = !params.get('month') || changed?.occurredOn?.startsWith(params.get('month')!);
    const matchesAccount = !params.get('accountId') || changed?.accountId === params.get('accountId') || changed?.targetAccountId === params.get('accountId');
    const matchesCategory = !params.get('categoryId') || changed?.categoryId === params.get('categoryId');
    if (method !== 'DELETE' && changed?.id && !params.has('cursor') && matchesFilter && matchesMonth && matchesAccount && matchesCategory) {
      rows.unshift(changed as { id: string });
    }
    await remember(key, { ...page, items: rows });
  }
}
