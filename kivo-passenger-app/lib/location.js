// lib/location.js — v3
// =====================================================================
// LOCATION HELPERS (PASSENGER APP)
//
// v3 restores the original API your book.js expects:
//   searchPlaces(text)              → [{ name, fullName, latitude, longitude }]
//   getCurrentLocation()            → { latitude, longitude, error? }
//   reverseGeocode(lat, lng)        → address string | null
//   getRoute(lat1, lng1, lat2, lng2) → { distanceKm, durationMin, coordinates }
//   haversineKm(lat1, lng1, lat2, lng2) → number
//
// And ALSO adds the 4-second timeout so the Supabase landmark fetch
// never leaves the search spinner turning forever: on timeout, falls
// back instantly to the hardcoded Bamenda landmarks list.
// =====================================================================

import * as Location from "expo-location";
import { supabase } from "./supabase";

const GOOGLE_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;

// -------------------------------------------------------------------
// FALLBACK LANDMARKS — always available even offline
// -------------------------------------------------------------------
const FALLBACK_LANDMARKS = [
  {
    name: "Commercial Avenue, Bamenda",
    latitude: 5.9597,
    longitude: 10.1467,
    category: "junction",
  },
  {
    name: "Hospital Roundabout, Bamenda",
    latitude: 5.963,
    longitude: 10.1481,
    category: "junction",
  },
  {
    name: "Food Market, Bamenda",
    latitude: 5.9611,
    longitude: 10.1452,
    category: "market",
  },
  {
    name: "City Chemist Roundabout",
    latitude: 5.9586,
    longitude: 10.15,
    category: "junction",
  },
  {
    name: "Finance Junction, Bamenda",
    latitude: 5.957,
    longitude: 10.151,
    category: "junction",
  },
  {
    name: "Governor's Office, Bamenda",
    latitude: 5.9643,
    longitude: 10.1437,
    category: "landmark",
  },
  {
    name: "Regional Hospital Bamenda",
    latitude: 5.9632,
    longitude: 10.1484,
    category: "hospital",
  },
  {
    name: "Bamenda Up Station",
    latitude: 5.9698,
    longitude: 10.1521,
    category: "quarter",
  },
  {
    name: "Nkwen, Bamenda",
    latitude: 5.945,
    longitude: 10.168,
    category: "quarter",
  },
  {
    name: "Mile 4 Nkwen",
    latitude: 5.94,
    longitude: 10.172,
    category: "junction",
  },
  {
    name: "Ntamulung, Bamenda",
    latitude: 5.983,
    longitude: 10.132,
    category: "quarter",
  },
  {
    name: "Old Town, Bamenda",
    latitude: 5.957,
    longitude: 10.139,
    category: "quarter",
  },
  {
    name: "Mankon, Bamenda",
    latitude: 5.968,
    longitude: 10.124,
    category: "quarter",
  },
  {
    name: "Mulang, Bamenda",
    latitude: 5.974,
    longitude: 10.162,
    category: "quarter",
  },
  {
    name: "Azire, Bamenda",
    latitude: 5.951,
    longitude: 10.142,
    category: "quarter",
  },
  {
    name: "Mile 2 Nkwen",
    latitude: 5.948,
    longitude: 10.162,
    category: "junction",
  },
  {
    name: "Mile 3 Nkwen",
    latitude: 5.944,
    longitude: 10.166,
    category: "junction",
  },
  {
    name: "Ngomgham, Bamenda",
    latitude: 5.9365,
    longitude: 10.155,
    category: "quarter",
  },
  {
    name: "Tribal Secretariat Junction",
    latitude: 5.9615,
    longitude: 10.151,
    category: "junction",
  },
  {
    name: "T-Junction, Bamenda",
    latitude: 5.9555,
    longitude: 10.1465,
    category: "junction",
  },
];

// -------------------------------------------------------------------
// IN-MEMORY LANDMARK CACHE
// -------------------------------------------------------------------
let landmarkCache = null;
let landmarkCacheExpiry = 0;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min cache on successful DB fetch
const QUERY_TIMEOUT_MS = 4000; // hard timeout so search never hangs

export function invalidateLandmarkCache() {
  landmarkCache = null;
  landmarkCacheExpiry = 0;
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("landmark_fetch_timeout")), ms),
    ),
  ]);
}

async function loadLandmarks() {
  const now = Date.now();
  if (landmarkCache && now < landmarkCacheExpiry) return landmarkCache;

  try {
    const query = supabase
      .from("landmarks")
      .select("name, name_fr, latitude, longitude, category")
      .eq("is_active", true)
      .order("name");

    const { data, error } = await withTimeout(query, QUERY_TIMEOUT_MS);

    if (error) {
      console.warn("[location] Supabase landmark fetch failed:", error.message);
      landmarkCache = FALLBACK_LANDMARKS;
    } else if (!data || data.length === 0) {
      console.warn("[location] No landmarks in DB, using fallback");
      landmarkCache = FALLBACK_LANDMARKS;
    } else {
      landmarkCache = data;
    }
  } catch (err) {
    console.warn(
      "[location] Landmark load timed out — using fallback:",
      err?.message || err,
    );
    landmarkCache = FALLBACK_LANDMARKS;
  }

  landmarkCacheExpiry = now + CACHE_TTL_MS;
  return landmarkCache;
}

// -------------------------------------------------------------------
// searchPlaces(text)
// -------------------------------------------------------------------
// This is the function your book.js imports.
// Returns [{ name, fullName, latitude, longitude, category }].
// Never throws — on error returns an empty array.
// -------------------------------------------------------------------
export async function searchPlaces(query) {
  if (!query || !query.trim()) return [];

  try {
    const landmarks = await loadLandmarks();
    const q = query.trim().toLowerCase();

    return landmarks
      .filter((l) => {
        if (l.name && l.name.toLowerCase().includes(q)) return true;
        if (l.name_fr && l.name_fr.toLowerCase().includes(q)) return true;
        return false;
      })
      .slice(0, 10)
      .map((l) => ({
        name: l.name,
        fullName: l.name, // book.js renders item.fullName
        latitude: l.latitude,
        longitude: l.longitude,
        category: l.category || null,
      }));
  } catch (err) {
    console.warn("[location] searchPlaces failed:", err?.message || err);
    return [];
  }
}

// Backwards-compat alias — if anything else imports searchLandmarks
export const searchLandmarks = searchPlaces;

// =====================================================================
// GPS + GEOCODING
// =====================================================================

// Returns { latitude, longitude } on success, { error: '<reason>' } on failure.
// Never throws — book.js checks res.error.
export async function getCurrentLocation() {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      return { error: "permission_denied" };
    }
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  } catch (err) {
    console.warn("[location] getCurrentLocation failed:", err?.message || err);
    return { error: err?.message || "location_failed" };
  }
}

export async function reverseGeocode(latitude, longitude) {
  try {
    const results = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (results && results[0]) {
      const r = results[0];
      return [r.street, r.city].filter(Boolean).join(", ") || null;
    }
    return null;
  } catch (err) {
    console.warn("[location] Reverse geocode failed:", err?.message || err);
    return null;
  }
}

// -------------------------------------------------------------------
// getRoute(originLat, originLng, destLat, destLng)
// -------------------------------------------------------------------
// Positional signature (matches your book.js call).
// Returns { distanceKm, durationMin, coordinates } on success, null on failure.
// `coordinates` is an array of {latitude, longitude} ready for <Polyline>.
// -------------------------------------------------------------------
export async function getRoute(originLat, originLng, destLat, destLng) {
  if (!GOOGLE_API_KEY) {
    console.warn("[location] Missing EXPO_PUBLIC_GOOGLE_MAPS_KEY");
    return null;
  }

  const url =
    `https://maps.googleapis.com/maps/api/directions/json` +
    `?origin=${originLat},${originLng}` +
    `&destination=${destLat},${destLng}` +
    `&mode=driving&key=${GOOGLE_API_KEY}`;

  try {
    const res = await fetch(url);
    const json = await res.json();
    if (json.status !== "OK" || !json.routes || !json.routes[0]) {
      console.warn("[location] Directions status:", json.status);
      return null;
    }
    const route = json.routes[0];
    const leg = route.legs[0];
    return {
      distanceKm: leg.distance.value / 1000,
      distanceText: leg.distance.text,
      durationMin: Math.round(leg.duration.value / 60),
      durationText: leg.duration.text,
      coordinates: decodePolyline(route.overview_polyline.points),
    };
  } catch (err) {
    console.warn("[location] Directions fetch failed:", err?.message || err);
    return null;
  }
}

// Decode a Google-encoded polyline to an array of {latitude, longitude}
function decodePolyline(encoded) {
  const points = [];
  let index = 0,
    lat = 0,
    lng = 0;
  while (index < encoded.length) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;
    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;
    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

// -------------------------------------------------------------------
// haversineKm — straight-line distance between two GPS points in km
// -------------------------------------------------------------------
export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
4