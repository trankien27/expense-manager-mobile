import type { UpdateCheck } from './updates';
import type { InstallState } from './update-installer';

const state: InstallState = { phase: 'idle', percent: null };
export function subscribeInstall(_listener: () => void) { return () => {}; }
export function getInstallState() { return state; }
export async function openInstaller() {}
export async function openInstallPermissionSettings() {}
export async function downloadAndInstall(_update: UpdateCheck) {}
