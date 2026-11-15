// components/NearbyDriversLayer.js
// Renders online approved drivers as car/bike icons on the map, near the pickup point.
// Polls every 10 seconds. Caps at 50 drivers to keep map performant.
//
// USAGE: place as a child of <MapView> in book.js:
//
//   <MapView ...>
//     <Marker coordinate={pickup} ... />
//     <NearbyDriversLayer pickup={pickup} />
//   </MapView>

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Marker } from 'react-native-maps';
import { supabase } from '../lib/supabase';
import { haversineKm } from '../lib/location';

const RADIUS_KM = 5;
const POLL_MS = 10000; // 10 seconds
const MAX_MARKERS = 50;

// Icon per driver category. Change these to match your brand if needed.
const CATEGORY_ICON = {
  bike: '🏍️',
  economy: '🚗',
  comfort: '🚙',
};

export default function NearbyDriversLayer({ pickup, categoryFilter = null }) {
  const [drivers, setDrivers] = useState([]);

  const fetchDrivers = async () => {
    if (!pickup?.latitude || !pickup?.longitude) {
      setDrivers([]);
      return;
    }

    try {
      let query = supabase
        .from('drivers')
        .select('id, current_latitude, current_longitude, driver_category')
        .eq('is_online', true)
        .eq('approval_status', 'approved')
        .eq('driver_status', 'active')
        .not('current_latitude', 'is', null)
        .not('current_longitude', 'is', null);

      if (categoryFilter && categoryFilter.length > 0) {
        query = query.in('driver_category', categoryFilter);
      }

      const { data, error } = await query.limit(MAX_MARKERS * 4); // over-fetch; haversine filters

      if (error || !Array.isArray(data)) {
        setDrivers([]);
        return;
      }

      const inRange = data
        .filter((d) => {
          const km = haversineKm(
            d.current_latitude,
            d.current_longitude,
            pickup.latitude,
            pickup.longitude
          );
          return km <= RADIUS_KM;
        })
        .slice(0, MAX_MARKERS);

      setDrivers(inRange);
    } catch (e) {
      // Network blip — keep last known drivers
    }
  };

  useEffect(() => {
    if (!pickup) {
      setDrivers([]);
      return;
    }

    fetchDrivers();
    const timer = setInterval(fetchDrivers, POLL_MS);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    pickup?.latitude,
    pickup?.longitude,
    categoryFilter ? categoryFilter.join(',') : null,
  ]);

  if (!drivers || drivers.length === 0) return null;

  return (
    <>
      {drivers.map((d) => (
        <Marker
          key={d.id}
          coordinate={{
            latitude: Number(d.current_latitude),
            longitude: Number(d.current_longitude),
          }}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={false}
          flat
        >
          <View style={styles.markerWrap}>
            <Text style={styles.markerIcon}>
              {CATEGORY_ICON[d.driver_category] || '🚗'}
            </Text>
          </View>
        </Marker>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  markerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    // Android emoji rendering needs a wrapper with a fixed size or they get clipped
    width: 36,
    height: 36,
  },
  markerIcon: {
    fontSize: Platform.OS === 'android' ? 26 : 30,
    textAlign: 'center',
  },
});
