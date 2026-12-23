import { Platform } from 'react-native';
import * as Location from 'expo-location';

export interface ResolvedLocation {
  locationName: string;
  latitude: number;
  longitude: number;
}

const NOMINATIM_TIMEOUT_MS = 6500;

function joinUniqueParts(parts: Array<string | null | undefined>): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const raw of parts) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
  }

  return cleaned.join(', ');
}

function formatFromNativeGeocode(place?: Location.LocationGeocodedAddress): string {
  if (!place) return '';
  // Intentionally omit streetNumber to avoid exposing exact home address to friends
  const street = place.street?.trim();
  const district = (place.subregion || place.district)?.trim();
  const city = (place.city || place.region)?.trim();

  return joinUniqueParts([street, district, city]);
}

async function reverseGeocodeViaNominatim(
  latitude: number,
  longitude: number
): Promise<string> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), NOMINATIM_TIMEOUT_MS)
    : null;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      latitude
    )}&lon=${encodeURIComponent(longitude)}&accept-language=vi&zoom=17`;

    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SnapLifeApp/1.0',
      },
      signal: controller?.signal,
    });

    if (!res.ok) return '';
    const data = (await res.json()) as {
      address?: {
        road?: string;
        pedestrian?: string;
        neighbourhood?: string;
        quarter?: string;
        suburb?: string;
        city_district?: string;
        county?: string;
        district?: string;
        town?: string;
        city?: string;
        state?: string;
      };
    };

    const addr = data?.address;
    if (!addr) return '';

    // Omit house_number intentionally so friends never see an exact private residence number
    const street = addr.road || addr.pedestrian || addr.neighbourhood || addr.quarter;
    const district = addr.city_district || addr.district || addr.county || addr.suburb;
    const city = addr.city || addr.town || addr.state;

    return joinUniqueParts([street, district, city]);
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function getCurrentCoordinatesWeb(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Trình duyệt không hỗ trợ định vị vị trí.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Bạn đã từ chối quyền truy cập vị trí.'));
        } else {
          reject(new Error('Không thể lấy vị trí hiện tại. Vui lòng thử lại.'));
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 12_000,
        maximumAge: 30_000,
      }
    );
  });
}

export async function getCurrentLocationWithAddress(): Promise<ResolvedLocation> {
  let latitude: number;
  let longitude: number;
  let locationName = '';

  if (Platform.OS === 'web') {
    const coords = await getCurrentCoordinatesWeb();
    latitude = coords.latitude;
    longitude = coords.longitude;
    locationName = await reverseGeocodeViaNominatim(latitude, longitude);
  } else {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      throw new Error('Vui lòng cấp quyền vị trí để chọn nhanh địa điểm hiện tại.');
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    latitude = position.coords.latitude;
    longitude = position.coords.longitude;

    try {
      const geocoded = await Location.reverseGeocodeAsync({ latitude, longitude });
      locationName = formatFromNativeGeocode(geocoded?.[0]);
    } catch {
      locationName = '';
    }

    if (!locationName) {
      locationName = await reverseGeocodeViaNominatim(latitude, longitude);
    }
  }

  const roundedLat = Number(latitude.toFixed(6));
  const roundedLng = Number(longitude.toFixed(6));
  const fallbackName = `${roundedLat.toFixed(4)}, ${roundedLng.toFixed(4)}`;

  return {
    locationName: locationName || fallbackName,
    latitude: roundedLat,
    longitude: roundedLng,
  };
}
