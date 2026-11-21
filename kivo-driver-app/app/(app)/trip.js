import { useEffect, useState, useCallback, useRef } from "react";
import {
  startLocationBroadcast,
  stopLocationBroadcast,
} from "../../lib/driverLocation";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import * as Location from "expo-location";
import { supabase } from "../../lib/supabase";
import { useTranslation } from "../../lib/i18n";
import { theme } from "../../theme/colors";
import { TIER_LABELS } from "../../lib/tiers";

export default function TripScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [trip, setTrip] = useState(null);
  const [passenger, setPassenger] = useState(null);
  const [driverLoc, setDriverLoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const iCancelled = useRef(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data: driver } = await supabase
      .from("drivers")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!driver) {
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("trips")
      .select("*, passenger:passengers(full_name, user:users(phone_number))")
      .eq("driver_id", driver.id)
      .in("trip_status", ["accepted", "ongoing"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setTrip(data);
    if (
      data &&
      (data.trip_status === "accepted" || data.trip_status === "ongoing")
    ) {
      startLocationBroadcast(driver.id);
    }
    setPassenger(data?.passenger || null);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      iCancelled.current = false;
      load();
    }, [load]),
  );

  useEffect(() => {
    return () => {
      stopLocationBroadcast();
    };
  }, []);

  // --- Watch own GPS location locally for the live map marker
  useEffect(() => {
    if (!trip) return;
    let sub;
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        // Prime with one quick read
        const first = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!cancelled) {
          setDriverLoc({
            latitude: first.coords.latitude,
            longitude: first.coords.longitude,
          });
        }
        // Then watch for updates (every ~20m or 5s, whichever first)
        sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 20,
            timeInterval: 5000,
          },
          (loc) => {
            if (cancelled) return;
            setDriverLoc({
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
            });
          },
        );
      } catch (e) {}
    })();
    return () => {
      cancelled = true;
      if (sub && sub.remove) sub.remove();
    };
  }, [trip?.id]);

  // --- Real-time: passenger-initiated cancel + trip updates
  useEffect(() => {
    if (!trip?.id) return;
    const chan = supabase
      .channel(`drv-trip-${trip.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "trips",
          filter: `id=eq.${trip.id}`,
        },
        (payload) => {
          const nt = payload.new;
          if (nt.trip_status === "cancelled") {
            stopLocationBroadcast();
            if (iCancelled.current) {
              setTrip(null);
              router.replace("/(app)");
            } else {
              Alert.alert(
                t("driver.passengerCancelledTitle"),
                t("driver.passengerCancelledMsg"),
                [
                  {
                    text: t("common.ok"),
                    onPress: () => {
                      setTrip(null);
                      router.replace("/(app)");
                    },
                  },
                ],
              );
            }
            return;
          }
          if (nt.trip_status === "completed") {
            setTrip(null);
            router.replace("/(app)");
            return;
          }
          setTrip((prev) => ({ ...prev, ...nt }));
        },
      )
      .subscribe();
    return () => supabase.removeChannel(chan);
  }, [trip?.id, router, t]);

  const updateStatus = async (newStatus, tsField) => {
    if (!trip) return;
    if (newStatus === "cancelled") iCancelled.current = true;
    setUpdating(true);
    const updates = { trip_status: newStatus };
    if (tsField) updates[tsField] = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from("trips")
      .update(updates)
      .eq("id", trip.id)
      .select()
      .single();
    if (error || !updated) {
      iCancelled.current = false;
      Alert.alert(
        t("driver.updateFailed"),
        error?.message || t("driver.updateFailedMsg"),
      );
      setUpdating(false);
      return;
    }
    if (newStatus === "completed") {
      stopLocationBroadcast();
      await supabase
        .from("payments")
        .update({
          payment_status: "successful",
          paid_at: new Date().toISOString(),
        })
        .eq("trip_id", trip.id);
      Alert.alert(
        t("driver.tripCompletedTitle"),
        t("driver.tripCompletedMsg"),
        [
          {
            text: t("common.ok"),
            onPress: () => {
              setTrip(null);
              router.replace("/(app)");
            },
          },
        ],
      );
    } else if (newStatus === "cancelled") {
      stopLocationBroadcast();
      Alert.alert(
        t("driver.tripCancelledTitle"),
        t("driver.tripCancelledMsg"),
        [
          {
            text: t("common.ok"),
            onPress: () => {
              setTrip(null);
              router.replace("/(app)");
            },
          },
        ],
      );
    } else {
      await load();
    }
    setUpdating(false);
  };

  const callPassenger = () => {
    const phone = passenger?.user?.phone_number;
    if (phone) Linking.openURL(`tel:${phone}`);
  };

  // --- Open Google Maps for turn-by-turn directions to the current target
  const openNavigation = () => {
    if (!trip) return;
    const isAccepted = trip.trip_status === "accepted";
    const destLat = isAccepted ? trip.pickup_latitude : trip.dropoff_latitude;
    const destLng = isAccepted ? trip.pickup_longitude : trip.dropoff_longitude;
    if (!destLat || !destLng) {
      Alert.alert(
        t("common.error"),
        t(
          "driver.navNoCoords",
          "No coordinates available for this destination.",
        ),
      );
      return;
    }
    // Universal Google Maps directions URL — opens Google Maps app on Android,
    // Google Maps app on iOS if installed, otherwise browser.
    const url = `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=driving`;
    Linking.openURL(url).catch(() => {
      Alert.alert(
        t("common.error"),
        t("driver.navCantOpen", "Could not open Google Maps."),
      );
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </SafeAreaView>
    );
  }
  if (!trip) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Ionicons name="car-outline" size={40} color={theme.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>{t("driver.noActiveTrip")}</Text>
          <Text style={styles.emptySub}>{t("driver.acceptedRidesAppear")}</Text>
          <TouchableOpacity
            style={styles.goHome}
            onPress={() => router.replace("/(app)")}
          >
            <Text style={styles.goHomeText}>{t("driver.goToHome")}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }
  const isAccepted = trip.trip_status === "accepted";

  // --- Map region: center between driver and current target (pickup or dropoff)
  const destLat = isAccepted ? trip.pickup_latitude : trip.dropoff_latitude;
  const destLng = isAccepted ? trip.pickup_longitude : trip.dropoff_longitude;

  const mapRegion =
    driverLoc && destLat
      ? {
          latitude: (driverLoc.latitude + destLat) / 2,
          longitude: (driverLoc.longitude + destLng) / 2,
          latitudeDelta: Math.abs(driverLoc.latitude - destLat) * 2 + 0.02,
          longitudeDelta: Math.abs(driverLoc.longitude - destLng) * 2 + 0.02,
        }
      : destLat
        ? {
            latitude: destLat,
            longitude: destLng,
            latitudeDelta: 0.02,
            longitudeDelta: 0.02,
          }
        : driverLoc
          ? {
              latitude: driverLoc.latitude,
              longitude: driverLoc.longitude,
              latitudeDelta: 0.02,
              longitudeDelta: 0.02,
            }
          : {
              latitude: 5.9631,
              longitude: 10.1591,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* --- Map at the top --- */}
        <View style={styles.mapCard}>
          <MapView
            provider={PROVIDER_GOOGLE}
            style={styles.map}
            region={mapRegion}
          >
            {trip.pickup_latitude && (
              <Marker
                coordinate={{
                  latitude: trip.pickup_latitude,
                  longitude: trip.pickup_longitude,
                }}
                title={t("trip.pickupLabel", "Pickup")}
                pinColor="green"
              />
            )}
            {trip.dropoff_latitude && (
              <Marker
                coordinate={{
                  latitude: trip.dropoff_latitude,
                  longitude: trip.dropoff_longitude,
                }}
                title={t("trip.dropoffLabel", "Drop-off")}
                pinColor="red"
              />
            )}
            {driverLoc && (
              <Marker
                coordinate={driverLoc}
                title={t("driver.youMarker", "You")}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
              >
                <View style={styles.driverMarker}>
                  <Ionicons name="car-sport" size={18} color="#000" />
                </View>
              </Marker>
            )}
          </MapView>

          {/* Navigate button pinned on map */}
          <TouchableOpacity
            style={styles.navFab}
            onPress={openNavigation}
            activeOpacity={0.85}
          >
            <Ionicons name="navigate" size={18} color="#000" />
            <Text style={styles.navFabText}>
              {t("driver.navigateBtn", "Navigate")}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statusBanner}>
          <View style={styles.statusIcon}>
            <Ionicons
              name={isAccepted ? "navigate" : "car-sport"}
              size={22}
              color={theme.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>
              {isAccepted
                ? t("driver.headToPickup")
                : t("driver.tripInProgressTitle2")}
            </Text>
            <Text style={styles.statusSub}>
              {trip.trip_code} · {TIER_LABELS[trip.ride_tier] || trip.ride_tier}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>{t("driver.passengerLabel")}</Text>
          <View style={styles.passRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(passenger?.full_name || "?")
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .slice(0, 2)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.passName}>
                {passenger?.full_name || t("driver.passengerDefault")}
              </Text>
              <Text style={styles.passPhone}>
                {passenger?.user?.phone_number || "—"}
              </Text>
            </View>
            <TouchableOpacity style={styles.callBtn} onPress={callPassenger}>
              <Ionicons name="call" size={20} color={theme.primary} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>{t("driver.routeLabel")}</Text>
          <View style={styles.routeRow}>
            <View style={[styles.dot, { backgroundColor: theme.primary }]} />
            <Text style={styles.routeText}>{trip.pickup_location}</Text>
          </View>
          <View style={styles.line} />
          <View style={styles.routeRow}>
            <View style={[styles.dot, { backgroundColor: theme.danger }]} />
            <Text style={styles.routeText}>{trip.dropoff_location}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>{t("driver.distanceRow")}</Text>
            <Text style={styles.sumValue}>{trip.distance_km || "—"} km</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>{t("driver.fareRow")}</Text>
            <Text style={styles.sumValue}>
              {Number(trip.fare || 0).toLocaleString()} FCFA
            </Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>{t("driver.yourEarnings85")}</Text>
            <Text style={[styles.sumValue, { color: theme.primary }]}>
              {Math.round(Number(trip.fare || 0) * 0.85).toLocaleString()} FCFA
            </Text>
          </View>
        </View>

        {isAccepted ? (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => updateStatus("ongoing", "started_at")}
            disabled={updating}
          >
            {updating ? (
              <ActivityIndicator color="#000" />
            ) : (
              <>
                <Ionicons name="play" size={18} color="#000" />
                <Text style={styles.primaryText}>{t("driver.startTrip")}</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => updateStatus("completed", "completed_at")}
            disabled={updating}
          >
            {updating ? (
              <ActivityIndicator color="#000" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={18} color="#000" />
                <Text style={styles.primaryText}>
                  {t("driver.completeTrip")}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() =>
            Alert.alert(
              t("driver.cancelTripTitle"),
              t("driver.cancelTripMsg"),
              [
                { text: t("common.no"), style: "cancel" },
                {
                  text: t("driver.yesCancelTrip"),
                  style: "destructive",
                  onPress: () => updateStatus("cancelled", "cancelled_at"),
                },
              ],
            )
          }
          disabled={updating}
        >
          <Text style={styles.cancelText}>{t("driver.cancelTrip")}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  scroll: { padding: 20, paddingBottom: 40 },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.05)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.text,
    marginBottom: 6,
  },
  emptySub: { fontSize: 14, color: theme.textMuted, marginBottom: 20 },
  goHome: {
    backgroundColor: theme.primaryFaint,
    borderWidth: 1,
    borderColor: theme.primaryBorder,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  goHomeText: { color: theme.primary, fontWeight: "700" },

  // --- Map
  mapCard: {
    height: 280,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.border,
    position: "relative",
  },
  map: { flex: 1 },
  driverMarker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  navFab: {
    position: "absolute",
    bottom: 14,
    right: 14,
    backgroundColor: theme.primary,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  navFabText: { color: "#000", fontSize: 14, fontWeight: "700" },

  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.primaryBorder,
    marginBottom: 14,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.primaryFaint,
    justifyContent: "center",
    alignItems: "center",
  },
  statusTitle: { fontSize: 16, fontWeight: "800", color: theme.primary },
  statusSub: { fontSize: 12, color: theme.textMuted, marginTop: 2 },
  card: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 14,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.textMuted,
    letterSpacing: 1,
    marginBottom: 12,
  },
  passRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { color: "#000", fontWeight: "800", fontSize: 16 },
  passName: { fontSize: 16, fontWeight: "700", color: theme.text },
  passPhone: { fontSize: 13, color: theme.textMuted, marginTop: 2 },
  callBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.primaryFaint,
    borderWidth: 1,
    borderColor: theme.primaryBorder,
    justifyContent: "center",
    alignItems: "center",
  },
  routeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { width: 2, height: 14, backgroundColor: theme.border, marginLeft: 4 },
  routeText: { color: theme.text, fontSize: 14, flex: 1 },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  sumLabel: { fontSize: 14, color: theme.textMuted },
  sumValue: { fontSize: 14, fontWeight: "700", color: theme.text },
  primaryBtn: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.primary,
    padding: 16,
    borderRadius: 12,
    marginTop: 6,
  },
  primaryText: { color: "#000", fontSize: 15, fontWeight: "700" },
  cancelBtn: { alignItems: "center", padding: 14, marginTop: 8 },
  cancelText: { color: theme.danger, fontSize: 14, fontWeight: "600" },
});
