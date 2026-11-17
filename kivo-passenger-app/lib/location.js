// lib/location.js
// Complete replacement — overwrites your existing file.
//
// Changes vs the previous version:
//   1. searchPlaces now restricted to Cameroon, biased to Bamenda
//   2. Hardcoded Bamenda landmarks shown instantly for common queries
//   3. Returns up to 20 results instead of 5
//   4. reverseGeocode and getCurrentLocation unchanged
//   5. getRoute (OSRM) and haversineKm unchanged — kept exactly as you had them
//
// IMPORTANT for production launch:
//   Nominatim's usage policy requires a real contact email in the User-Agent.
//   Before shipping, change the UA constant below to include your support email.
//   See https://operations.osmfoundation.org/policies/nominatim/

import * as Location from "expo-location";

// --- Config ---

// User-Agent for Nominatim requests. REPLACE with a real contact email before launch.
const UA = "KivoRides/1.0";

// Bounding box around Bamenda to bias (not restrict) Nominatim results
// Format: west_lng, north_lat, east_lng, south_lat
const BAMENDA_VIEWBOX = "10.08,6.05,10.30,5.85";

// Popular Bamenda landmarks — shown instantly without a network call.
// Coordinates are estimates; field-verify before launch and adjust.
// To add more, append objects with { name, latitude, longitude }.
const BAMENDA_LANDMARKS = [
  { name: "Commercial Avenue, Bamenda",       latitude: 5.9597, longitude: 10.1467 },
  { name: "Main Market, Bamenda",             latitude: 5.9585, longitude: 10.1459 },
  { name: "Food Market, Bamenda",             latitude: 5.9607, longitude: 10.1483 },
  { name: "Mile 2, Nkwen, Bamenda",           latitude: 5.9762, longitude: 10.1665 },
  { name: "Mile 3, Nkwen, Bamenda",           latitude: 5.9795, longitude: 10.1712 },
  { name: "Mile 4, Nkwen, Bamenda",           latitude: 5.9838, longitude: 10.1769 },
  { name: "Mile 8, Mankon, Bamenda",          latitude: 5.9365, longitude: 10.1201 },
  { name: "Hospital Roundabout, Bamenda",     latitude: 5.9612, longitude: 10.1486 },
  { name: "GRA, Bamenda",                     latitude: 5.9548, longitude: 10.1536 },
  { name: "Up Station, Bamenda",              latitude: 5.9693, longitude: 10.1420 },
  { name: "Hospital Junction, Bamenda",       latitude: 5.9620, longitude: 10.1490 },
  { name: "Finance Junction, Bamenda",        latitude: 5.9574, longitude: 10.1522 },
  { name: "Veterinary Junction, Bamenda",     latitude: 5.9602, longitude: 10.1508 },
  { name: "Nkwen Market, Bamenda",            latitude: 5.9718, longitude: 10.1634 },
  { name: "Bambui, Tubah",                    latitude: 6.0159, longitude: 10.2456 },
  { name: "Bambili, Tubah",                   latitude: 5.9977, longitude: 10.2694 },
  { name: "City Chemist Roundabout, Bamenda", latitude: 5.9589, longitude: 10.1498 },
  { name: "Mobile Nkwen, Bamenda",            latitude: 5.9750, longitude: 10.1645 },
  { name: "Ntarikon Park, Bamenda",           latitude: 5.9651, longitude: 10.1389 },
  { name: "Governor's Office, Bamenda",       latitude: 5.9557, longitude: 10.1541 },
];

// --- Device location ---

export async function getCurrentLocation() {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return { error: "permission_denied" };
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  } catch (err) {
    return { error: err.message || "unknown" };
  }
}

// --- Reverse geocode: coords -> readable address ---

export async function reverseGeocode(lat, lon) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=16&accept-language=en`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
    });
    const data = await res.json();
    if (data.display_name)
      return data.display_name
        .split(",")
        .map((s) => s.trim())
        .slice(0, 3)
        .join(", ");
    return null;
  } catch {
    return null;
  }
}

// --- Search places ---
// Returns objects matching your existing consumer shape:
//   { latitude, longitude, name, fullName }
// Landmark matches appear first (instant). Nominatim results fill the rest.

export async function searchPlaces(query) {
  if (!query || query.trim().length < 2) return [];

  const q = query.trim().toLowerCase();

  // Step 1: landmark matches first — always available, zero network
  const landmarkMatches = BAMENDA_LANDMARKS.filter((l) =>
    l.name.toLowerCase().includes(q)
  ).map((l) => ({
    latitude: l.latitude,
    longitude: l.longitude,
    name: l.name,
    fullName: l.name,
  }));

  // Step 2: Nominatim query, Cameroon-only, Bamenda-biased
  let apiMatches = [];
  try {
    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "15",
      countrycodes: "cm",        // restrict to Cameroon
      viewbox: BAMENDA_VIEWBOX,  // bias toward Bamenda
      bounded: "0",              // 0 = soft bias (recommended); "1" = strict
      "accept-language": "en",
    });
    const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
    });
    const data = await res.json();
    apiMatches = (data || []).map((item) => ({
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
      name: item.display_name.split(",").slice(0, 2).join(", "),
      fullName: item.display_name,
    }));
  } catch {
    // Network blip — landmarks alone still give useful results
  }

  // Step 3: merge, dedupe by name (keep landmarks first)
  const seen = new Set(landmarkMatches.map((m) => m.name.toLowerCase()));
  const merged = [...landmarkMatches];
  for (const item of apiMatches) {
    const key = item.name.toLowerCase();
    if (!seen.has(key)) {
      merged.push(item);
      seen.add(key);
    }
  }

  return merged.slice(0, 20);
}

// --- Routing (OSRM, free, no key) ---
// Returns { distanceKm, durationMin, coordinates: [{latitude, longitude}, ...] }

export async function getRoute(fromLat, fromLon, toLat, toLon) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.routes && data.routes[0]) {
      const route = data.routes[0];
      const coordinates = route.geometry.coordinates.map(([lon, lat]) => ({
        latitude: lat,
        longitude: lon,
      }));
      return {
        distanceKm: Math.round((route.distance / 1000) * 10) / 10,
        durationMin: Math.round(route.duration / 60),
        coordinates,
      };
    }
    return null;
  } catch {
    return null;
  }
}

// --- Straight-line fallback distance (uses 1.4x road-distance approximation) ---

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1),
    dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return (
    Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.4 * 10) /
    10
  );
}