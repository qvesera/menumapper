'use client';

const KEY = 'dishlog_v1_device_id';

/**
 * Anonymous device identity for guest table joins. Not an auth secret:
 * it only lets the same browser rejoin a table it already sits at.
 */
export function getDeviceId(): string {
  if (typeof window === 'undefined') return '';
  let id = window.localStorage.getItem(KEY);
  if (!id) {
    id = `dev-${crypto.randomUUID()}`;
    window.localStorage.setItem(KEY, id);
  }
  return id;
}
