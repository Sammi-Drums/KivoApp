import { useEffect, useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  ScrollView,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { supabase } from "../../lib/supabase";
import { haversineKm } from "../../lib/location";
import { useTranslation } from "../../lib/i18n";
import { theme } from "../../theme/colors";

const TIMEOUT_MIN = 5;

export default function ActiveTripScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const STATUS_META = {
    requested: {
      titleKey: "trip.lookingForDriver",
      color: theme.warn,
      icon: "search",
    },
    accepted: {
      titleKey: "trip.driverOnWay",
      color: theme.info,
      icon: "car-outline",
    },
    ongoing: {
      titleKey: "trip.onYourTrip",
      color: theme.warn,
      icon: "navigate",
    },
  };

  const [trip, setTrip] = useState(null);
  const [driver, setDriver] = useState(null);
  const [vehicle, setVehicle] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const timeoutAlertShown = useRef(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data: passenger } = await supabase
      .from("passengers")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!passenger) {
      setLoading(false);
      return;
    }

    const { data: activeTrip } = await supabase
      .from("trips")
      .select("*")
      .eq("passenger_id", passenger.id)
      .in("trip_status", ["requested", "accepted", "ongoing"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setTrip(activeTrip);

    if (activeTrip?.driver_id) {
      const { data: d } = await supabase
        .from("drivers")
        .select(
          "id, full_name, phone_number, profile_photo_url, rating_average, rating_count, current_latitude, current_longitude, location_updated_at",
        )
        .eq("id", activeTrip.driver_id)
        .maybeSingle();
      setDriver(d);
      if (activeTrip.vehicle_id) {
        const { data: v } = await supabase
          .from("vehicles")
          .select("vehicle_type, plate_number, color, brand, model")
          .eq("id", activeTrip.vehicle_id)
          .maybeSingle();
        setVehicle(v);
      }
    } else {
      setDriver(null);
      setVehicle(null);
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      timeoutAlertShown.current = false;
      load();
    }, [load]),
  );

  useEffect(() => {
    if (!trip || trip.trip_status !== "requested") {
      setElapsedSec(0);
      return;
    }
    const started = new Date(trip.created_at).getTime();
    const tick = () => setElapsedSec(Math.floor((Date.now() - started) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [trip?.id, trip?.trip_status, trip?.created_at]);

  useEffect(() => {
    if (!trip || trip.trip_status !== "requested") return;
    if (elapsedSec < TIMEOUT_MIN * 60) return;
    if (timeoutAlertShown.current) return;
    timeoutAlertShown.current = true;
    Alert.alert(t("trip.stillLookingTitle"), t("trip.stillLookingMsg"), [
      { text: t("trip.keepWaiting"), style: "default" },
      {
        text: t("trip.cancelRide"),
        style: "destructive",
        onPress: () => doCancel(trip.id),
      },
    ]);
  }, [elapsedSec, trip?.trip_status, trip?.id]);

  useEffect(() => {
    if (!trip?.id) return;
    const tripChan = supabase
      .channel(`trip-${trip.id}`)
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
          if (
            nt.trip_status === "completed" ||
            nt.trip_status === "cancelled"
          ) {
            router.replace("/(app)/history");
            return;
          }
          setTrip((prev) => ({ ...prev, ...nt }));
          if (nt.driver_id && (!driver || driver.id !== nt.driver_id)) load();
        },
      )
      .subscribe();

    let drvChan = null;
    if (trip.driver_id) {
      drvChan = supabase
        .channel(`drv-${trip.driver_id}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "drivers",
            filter: `id=eq.${trip.driver_id}`,
          },
          (payload) => {
            if (payload.new?.current_latitude) {
              setDriver((prev) => ({
                ...(prev || {}),
                current_latitude: payload.new.current_latitude,
                current_longitude: payload.new.current_longitude,
                location_updated_at: payload.new.location_updated_at,
              }));
            }
          },
        )
        .subscribe();
    }
    return () => {
      supabase.removeChannel(tripChan);
      if (drvChan) supabase.removeChannel(drvChan);
    };
  }, [trip?.id, trip?.driver_id]);

  const callDriver = () => {
    if (driver?.phone_number) Linking.openURL(`tel:${driver.phone_number}`);
  };

  const doCancel = async (tripId) => {
    setCancelling(true);
    const { error } = await supabase
      .from("trips")
      .update({
        trip_status: "cancelled",
        cancelled_at: new Date().toISOString(),
      })
      .eq("id", tripId);
    setCancelling(false);
    if (error) {
      Alert.alert(t("trip.couldNotCancel"), error.message);
      return;
    }
    router.replace("/(app)/history");
  };

  const confirmCancel = () => {
    if (!trip) return;
    Alert.alert(
      t("trip.cancelConfirmTitle"),
      trip.trip_status === "requested"
        ? t("trip.cancelRequestedMsg")
        : t("trip.cancelAcceptedMsg"),
      [
        { text: t("trip.keepRide"), style: "cancel" },
        {
          text: t("trip.yesCancel"),
          style: "destructive",
          onPress: () => doCancel(trip.id),
        },
      ],
    );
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
          <Text style={styles.emptyTitle}>{t("trip.noActiveTrip")}</Text>
          <Text style={styles.emptySub}>{t("trip.noActiveTripSub")}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const meta = STATUS_META[trip.trip_status] || STATUS_META.requested;
  const mm = String(Math.floor(elapsedSec / 60)).padStart(1, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  if (trip.trip_status === "requested") {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.searchingCard}>
            <View style={styles.pulseWrap}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
            <Text style={styles.searchingTitle}>
              {t("trip.lookingForDriver")}
            </Text>
            <Text style={styles.searchingSub}>
              {t("trip.waitingTime", { time: `${mm}:${ss}` })}
            </Text>
            {elapsedSec >= TIMEOUT_MIN * 60 && (
              <Text style={styles.searchingHint}>
                {t("trip.stillSearching")}
              </Text>
            )}
          </View>

          <View style={styles.card}>
            <View style={styles.routeRow}>
              <View style={[styles.dot, { backgroundColor: theme.primary }]} />
              <Text style={styles.routeText}>{trip.pickup_location}</Text>
            </View>
            <View style={styles.line} />
            <View style={styles.routeRow}>
              <View style={[styles.dot, { backgroundColor: theme.danger }]} />
              <Text style={styles.routeText}>{trip.dropoff_location}</Text>
            </View>
            <View style={styles.fareRow}>
              <Text style={styles.fareLabel}>{t("trip.fareLabel")}</Text>
              <Text style={styles.fareValue}>
                {Number(trip.fare).toLocaleString()} FCFA
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={confirmCancel}
            disabled={cancelling}
          >
            {cancelling ? (
              <ActivityIndicator color={theme.danger} />
            ) : (
              <>
                <Ionicons
                  name="close-circle-outline"
                  size={18}
                  color={theme.danger}
                />
                <Text style={styles.cancelText}>{t("trip.cancelRide")}</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  let etaText = t("trip.locatingDriver");
  if (driver?.current_latitude && trip.pickup_latitude) {
    const km = haversineKm(
      driver.current_latitude,
      driver.current_longitude,
      trip.pickup_latitude,
      trip.pickup_longitude,
    );
    const mins = Math.max(1, Math.round((km / 25) * 60));
    etaText =
      trip.trip_status === "accepted"
        ? t("trip.distanceToPickup", { km: km.toFixed(1), min: mins })
        : t("trip.toDestination");
  }

  const hasDriverLoc = driver?.current_latitude && driver?.current_longitude;
  const region =
    hasDriverLoc && trip.pickup_latitude
      ? {
          latitude: (driver.current_latitude + trip.pickup_latitude) / 2,
          longitude: (driver.current_longitude + trip.pickup_longitude) / 2,
          latitudeDelta:
            Math.abs(driver.current_latitude - trip.pickup_latitude) * 2 + 0.02,
          longitudeDelta:
            Math.abs(driver.current_longitude - trip.pickup_longitude) * 2 +
            0.02,
        }
      : trip.pickup_latitude
        ? {
            latitude: trip.pickup_latitude,
            longitude: trip.pickup_longitude,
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
        <View style={styles.mapCard}>
          <MapView
            provider={PROVIDER_GOOGLE}
            style={styles.map}
            region={region}
          >
            {trip.pickup_latitude && (
              <Marker
                coordinate={{
                  latitude: trip.pickup_latitude,
                  longitude: trip.pickup_longitude,
                }}
                title={t("trip.pickupLabel")}
                pinColor="green"
              />
            )}
            {trip.dropoff_latitude && (
              <Marker
                coordinate={{
                  latitude: trip.dropoff_latitude,
                  longitude: trip.dropoff_longitude,
                }}
                title={t("trip.dropoffLabel")}
                pinColor="red"
              />
            )}
            {hasDriverLoc && (
              <Marker
                coordinate={{
                  latitude: driver.current_latitude,
                  longitude: driver.current_longitude,
                }}
                title={t("trip.yourDriver")}
              >
                <View style={styles.driverMarker}>
                  <Ionicons name="car-sport" size={20} color="#000" />
                </View>
              </Marker>
            )}
          </MapView>
        </View>

        <View style={[styles.statusBanner, { borderColor: meta.color + "40" }]}>
          <View
            style={[styles.statusIcon, { backgroundColor: meta.color + "20" }]}
          >
            <Ionicons name={meta.icon} size={22} color={meta.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.statusTitle, { color: meta.color }]}>
              {t(meta.titleKey)}
            </Text>
            <Text style={styles.etaText}>{etaText}</Text>
          </View>
        </View>

        {driver && (
          <View style={styles.card}>
            <View style={styles.driverRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(driver.full_name || "?")
                    .split(" ")
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.driverName}>{driver.full_name}</Text>
                {driver.rating_count > 0 && (
                  <View style={styles.ratingRow}>
                    <Ionicons name="star" size={13} color={theme.warn} />
                    <Text style={styles.ratingText}>
                      {Number(driver.rating_average).toFixed(1)}
                    </Text>
                  </View>
                )}
              </View>
              <TouchableOpacity style={styles.callBtn} onPress={callDriver}>
                <Ionicons name="call" size={20} color={theme.primary} />
              </TouchableOpacity>
            </View>
            {vehicle && (
              <View style={styles.vehicleRow}>
                <Ionicons name="car" size={16} color={theme.textMuted} />
                <Text style={styles.vehicleText}>
                  {[vehicle.color, vehicle.brand, vehicle.model]
                    .filter(Boolean)
                    .join(" ") || vehicle.vehicle_type}
                </Text>
                <View style={styles.plateChip}>
                  <Text style={styles.plateText}>{vehicle.plate_number}</Text>
                </View>
              </View>
            )}
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.routeRow}>
            <View style={[styles.dot, { backgroundColor: theme.primary }]} />
            <Text style={styles.routeText}>{trip.pickup_location}</Text>
          </View>
          <View style={styles.line} />
          <View style={styles.routeRow}>
            <View style={[styles.dot, { backgroundColor: theme.danger }]} />
            <Text style={styles.routeText}>{trip.dropoff_location}</Text>
          </View>
          <View style={styles.fareRow}>
            <Text style={styles.fareLabel}>{t("trip.fareLabel")}</Text>
            <Text style={styles.fareValue}>
              {Number(trip.fare).toLocaleString()} FCFA
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={confirmCancel}
          disabled={cancelling}
        >
          {cancelling ? (
            <ActivityIndicator color={theme.danger} />
          ) : (
            <>
              <Ionicons
                name="close-circle-outline"
                size={18}
                color={theme.danger}
              />
              <Text style={styles.cancelText}>{t("trip.cancelRide")}</Text>
            </>
          )}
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
  scroll: { padding: 16, paddingBottom: 40 },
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
  emptySub: { fontSize: 14, color: theme.textMuted, textAlign: "center" },
  searchingCard: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: theme.primaryBorder,
    marginBottom: 14,
  },
  pulseWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: theme.primaryFaint,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  searchingTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.text,
    marginBottom: 6,
  },
  searchingSub: { fontSize: 14, color: theme.textMuted },
  searchingHint: {
    fontSize: 12,
    color: theme.warn,
    marginTop: 10,
    textAlign: "center",
  },
  mapCard: {
    height: 280,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.border,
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
  },
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  statusTitle: { fontSize: 16, fontWeight: "800" },
  etaText: { fontSize: 13, color: theme.textMuted, marginTop: 2 },
  card: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 14,
  },
  driverRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { color: "#000", fontWeight: "800", fontSize: 18 },
  driverName: { fontSize: 16, fontWeight: "700", color: theme.text },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  ratingText: { fontSize: 13, color: theme.textMuted, fontWeight: "600" },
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
  vehicleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: theme.divider,
  },
  vehicleText: {
    flex: 1,
    fontSize: 14,
    color: theme.text,
    textTransform: "capitalize",
  },
  plateChip: {
    backgroundColor: theme.primaryFaint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  plateText: {
    fontSize: 12,
    fontWeight: "800",
    color: theme.primary,
    fontFamily: "monospace",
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
  fareRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.divider,
  },
  fareLabel: { color: theme.textMuted, fontSize: 13 },
  fareValue: { color: theme.primary, fontSize: 18, fontWeight: "800" },
  cancelBtn: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.dangerFaint,
    borderWidth: 1,
    borderColor: "rgba(255,71,87,0.25)",
    padding: 16,
    borderRadius: 12,
    marginTop: 4,
  },
  cancelText: { color: theme.danger, fontSize: 15, fontWeight: "700" },
});
