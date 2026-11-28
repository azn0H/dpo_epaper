import { DepartureItem, GeoPosition, UserAddress, WalkInfo } from '../types';

export const DEPARTED_GRACE_SEC = -30;

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function computeWalkInfo(
  userAddress: UserAddress | null,
  stopGeo?: GeoPosition | null
): WalkInfo | null {
  if (!userAddress || !stopGeo?.lat) return null;
  const lon = stopGeo.lon ?? stopGeo.lng;
  if (lon === undefined) return null;

  const straightM = haversineMeters(userAddress.lat, userAddress.lon, stopGeo.lat, lon);
  const walkMeters = Math.round(straightM * 1.3);
  const walkSeconds = Math.max(30, Math.round(walkMeters / 1.33));
  return { meters: walkMeters, seconds: walkSeconds };
}

export function isDepartureExpired(
  dep: DepartureItem,
  nowSec: number = Math.floor(Date.now() / 1000)
): boolean {
  const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;
  if (!targetTs) return false;
  return targetTs - nowSec < DEPARTED_GRACE_SEC;
}

export function extractPlatformNumber(stopId?: string | null): string | null {
  const match = String(stopId || '').match(/S(\d+)$/i);
  return match ? match[1] : null;
}

export function slugifyStopName(name?: string | null): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildStopUrl(groupName: string, stopId: string): string {
  const slug = slugifyStopName(groupName);
  if (!slug) return '/';
  const platNum = extractPlatformNumber(stopId);
  return platNum ? `/${slug}/platform_${platNum}` : `/${slug}`;
}

export function parseStopUrl(pathname: string): { stopSlug: string; platformNum: string | null } | null {
  const parts = String(pathname || '')
    .split('/')
    .filter(Boolean);
  if (parts.length === 0) return null;

  const stopSlug = decodeURIComponent(parts[0]).toLowerCase();
  let platformNum: string | null = null;
  if (parts[1]) {
    const m = String(parts[1]).match(/^(?:platform_)?(\d+)$/i);
    if (m) platformNum = m[1];
  }
  return { stopSlug, platformNum };
}
