import * as Location from 'expo-location';
import type { HomeLocation } from '../types';
import { calculateHaversineKm } from '../utils/flightMath';
import { LocalStorage } from '../storage/mmkv';

const AUTO_UPDATE_DISTANCE_KM = 25;

/**
 * Requests GPS permission, reads current coordinates, and resolves city name via Reverse Geocoding.
 */
export async function detectCurrentHomeLocation(): Promise<HomeLocation> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== Location.PermissionStatus.GRANTED) {
    throw new Error(
      'إذن الموقع مطلوب لتحديد مدينتك تلقائياً وحساب مدة السفر الدراسية إلى أي دولة على الكوكب.'
    );
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  const { latitude: lat, longitude: lng } = position.coords;
  let city = 'مدينتك الحالية';

  try {
    const geocoded = await Location.reverseGeocodeAsync({
      latitude: lat,
      longitude: lng,
    });
    const place = geocoded[0];
    if (place) {
      city =
        place.city ||
        place.subregion ||
        place.region ||
        place.country ||
        'مدينتك الحالية';
    }
  } catch {
    // Keep fallback city label if offline reverse geocoder fails
  }

  const resolved: HomeLocation = {
    lat,
    lng,
    city,
    updatedAt: Date.now(),
  };

  LocalStorage.saveHomeLocation(resolved);
  return resolved;
}

/**
 * Silently checks if the student traveled to another city (> 25 km away)
 * and returns the updated location if changed.
 */
export async function refreshLocationIfTraveled(
  currentHome: HomeLocation | null
): Promise<HomeLocation | null> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== Location.PermissionStatus.GRANTED) return null;

    const lastPos = await Location.getLastKnownPositionAsync();
    const coords =
      lastPos?.coords ??
      (
        await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Low,
        })
      ).coords;

    if (currentHome) {
      const movedKm = calculateHaversineKm(
        currentHome.lat,
        currentHome.lng,
        coords.latitude,
        coords.longitude
      );
      if (movedKm < AUTO_UPDATE_DISTANCE_KM) {
        return null;
      }
    }

    let city = currentHome?.city ?? 'مدينتك الحالية';
    try {
      const geocoded = await Location.reverseGeocodeAsync({
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      const place = geocoded[0];
      if (place) {
        city = place.city || place.subregion || place.region || city;
      }
    } catch {
      // Offline fallback
    }

    const updated: HomeLocation = {
      lat: coords.latitude,
      lng: coords.longitude,
      city,
      updatedAt: Date.now(),
    };
    LocalStorage.saveHomeLocation(updated);
    return updated;
  } catch {
    return null;
  }
}
