// The mobile SQLite snapshot is intentionally device-only.
export async function prepareLocalData(_hasCredentials: boolean) {}
export function cached<T>(_path: string): T | undefined { return undefined; }
export async function remember<T>(_path: string, _payload: T) {}
export async function setLocalUser(_userId: string) {}
export async function clearLocalUser() {}
export async function recordMutation(_path: string, _method: string, _result: unknown) {}
