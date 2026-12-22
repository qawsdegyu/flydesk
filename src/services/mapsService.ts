import { Linking } from 'react-native';
import * as Location from 'expo-location';
import type { Country } from '../types';
import { calculateFlightMinutes, calculateHaversineKm } from '../utils/flightMath';

export type LocationConsentState = 'granted' | 'denied' | 'undetermined';

export async function getLocationConsentStatus(): Promise<LocationConsentState> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === Location.PermissionStatus.GRANTED) return 'granted';
    if (status === Location.PermissionStatus.DENIED) return 'denied';
    return 'undetermined';
  } catch {
    return 'undetermined';
  }
}

export function buildGoogleMapsRouteUrl(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${originLat.toFixed(5)},${originLng.toFixed(5)}&destination=${destLat.toFixed(5)},${destLng.toFixed(5)}`;
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

/**
 * Opens Google Maps showing the exact path between the student's real GPS location
 * and the destination country they are flying to.
 */
export async function openRouteInGoogleMaps(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): Promise<void> {
  const url = buildGoogleMapsRouteUrl(originLat, originLng, destLat, destLng);
  await Linking.openURL(url);
}

/**
 * Opens Google Maps directly on the student's current GPS coordinates.
 */
export async function openMyLocationInGoogleMaps(
  lat: number,
  lng: number
): Promise<void> {
  const url = buildGoogleMapsPinUrl(lat, lng);
  await Linking.openURL(url);
}

/**
 * Computes compass direction in Arabic from origin to destination.
 */
export function computeCompassDirectionAr(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): string {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

  if (brng >= 337.5 || brng < 22.5) return 'شمالاً ↑';
  if (brng < 67.5) return 'شمال شرق ↗';
  if (brng < 112.5) return 'شرقاً →';
  if (brng < 157.5) return 'جنوب شرق ↘';
  if (brng < 202.5) return 'جنوباً ↓';
  if (brng < 247.5) return 'جنوب غرب ↙';
  if (brng < 292.5) return 'غرباً ←';
  return 'شمال غرب ↖';
}

export function computeGoogleMapsRouteSummary(
  originLat: number,
  originLng: number,
  country: Country
) {
  const distanceKm = calculateHaversineKm(
    originLat,
    originLng,
    country.lat,
    country.lng
  );
  const distanceMiles = Math.round(distanceKm * 0.621371);
  const estimatedFlightMinutes = calculateFlightMinutes(distanceKm);
  const directionAr = computeCompassDirectionAr(
    originLat,
    originLng,
    country.lat,
    country.lng
  );
  const mapsRouteUrl = buildGoogleMapsRouteUrl(
    originLat,
    originLng,
    country.lat,
    country.lng
  );

  return {
    distanceKm,
    distanceMiles,
    estimatedFlightMinutes,
    directionAr,
    mapsRouteUrl,
  };
}
