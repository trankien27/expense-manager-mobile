// The mobile SQLite snapshot is device-only; web keeps a lightweight in-memory cache and pending queue.
import type { Category } from './domain';
import { applyPendingOverlay } from './overlay';
import type { PendingMutation } from './overlay';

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

export async function prepareLocalData(_hasCredentials: boolean) {}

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
  if (path.startsWith('/auth/csrf')) return;
  values.set(path, payload);
}

export async function setLocalUser(userId: string) {
  currentUser = userId;
}

export async function clearLocalUser() {
  currentUser = null;
  values.clear();
  pendingList = [];
  emitPending();
}

export async function savePendingMutation(mutation: PendingMutation) {
  const index = pendingList.findIndex(item => item.id === mutation.id);
  if (index >= 0) pendingList[index] = mutation;
  else pendingList.push(mutation);
  emitPending();
}

export async function removePendingMutation(id: string) {
  const before = pendingList.length;
  pendingList = pendingList.filter(item => item.id !== id);
  if (pendingList.length !== before) emitPending();
}

export async function recordMutation(_path: string, _method: string, _result: unknown) {}
