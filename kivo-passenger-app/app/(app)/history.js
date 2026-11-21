import { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../lib/supabase";
import { useTranslation } from "../../lib/i18n";
import { theme } from "../../theme/colors";
import RatingModal from "../../components/RatingModal";

export default function HistoryScreen() {
  const { t } = useTranslation();

  const STATUS_META = {
    requested: { color: theme.warn, icon: "hourglass-outline" },
    accepted: { color: theme.info, icon: "checkmark-outline" },
    ongoing: { color: theme.info, icon: "car-outline" },
    completed: { color: theme.primary, icon: "checkmark-circle-outline" },
    cancelled: { color: theme.danger, icon: "close-circle-outline" },
  };

  const [trips, setTrips] = useState([]);
  const [passengerId, setPassengerId] = useState(null);
  const [ratedTripIds, setRatedTripIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ratingTrip, setRatingTrip] = useState(null);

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
    if (passenger) {
      setPassengerId(passenger.id);
      const { data } = await supabase
        .from("trips")
        .select("*, driver:drivers(full_name)")
        .eq("passenger_id", passenger.id)
        .order("created_at", { ascending: false });
      setTrips(data || []);
      const { data: rated } = await supabase
        .from("ratings")
        .select("trip_id")
        .eq("passenger_id", passenger.id);
      setRatedTripIds(new Set((rated || []).map((r) => r.trip_id)));
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const onRefresh = () => {
    setRefreshing(true);
    load();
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

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        }
      >
        <Text style={styles.title}>{t("trip.tripHistory")}</Text>
        <Text style={styles.subtitle}>
          {t(trips.length === 1 ? "trip.tripsCount" : "trip.tripsCountPlural", {
            count: trips.length,
          })}
        </Text>

        {trips.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="time-outline" size={40} color={theme.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>{t("trip.noTripsYet")}</Text>
            <Text style={styles.emptySub}>{t("trip.ridesAppearHere")}</Text>
          </View>
        ) : (
          trips.map((trip) => {
            const meta = STATUS_META[trip.trip_status] || STATUS_META.requested;
            const statusLabel = t(
              `trip.status.${trip.trip_status}`,
              trip.trip_status,
            );
            const canRate =
              trip.trip_status === "completed" &&
              trip.driver_id &&
              !ratedTripIds.has(trip.id);
            const alreadyRated = ratedTripIds.has(trip.id);
            return (
              <View key={trip.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.code}>{trip.trip_code}</Text>
                  <View
                    style={[
                      styles.pill,
                      { backgroundColor: meta.color + "22" },
                    ]}
                  >
                    <Ionicons name={meta.icon} size={12} color={meta.color} />
                    <Text style={[styles.pillText, { color: meta.color }]}>
                      {statusLabel}
                    </Text>
                  </View>
                </View>
                <View style={styles.route}>
                  <View style={styles.routeRow}>
                    <View
                      style={[styles.dot, { backgroundColor: theme.primary }]}
                    />
                    <Text style={styles.routeText} numberOfLines={1}>
                      {trip.pickup_location}
                    </Text>
                  </View>
                  <View style={styles.line} />
                  <View style={styles.routeRow}>
                    <View
                      style={[styles.dot, { backgroundColor: theme.danger }]}
                    />
                    <Text style={styles.routeText} numberOfLines={1}>
                      {trip.dropoff_location}
                    </Text>
                  </View>
                </View>
                <View style={styles.footer}>
                  <Text style={styles.meta}>
                    {trip.driver?.full_name || t("trip.awaitingDriver")}
                  </Text>
                  <Text style={styles.fare}>
                    {Number(trip.fare || 0).toLocaleString()} FCFA
                  </Text>
                </View>
                <Text style={styles.date}>
                  {new Date(trip.created_at).toLocaleDateString("en-US", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Text>

                {canRate && (
                  <TouchableOpacity
                    style={styles.rateBtn}
                    onPress={() => setRatingTrip(trip)}
                  >
                    <Ionicons name="star" size={16} color={theme.warn} />
                    <Text style={styles.rateText}>
                      {t("trip.rateThisTrip")}
                    </Text>
                  </TouchableOpacity>
                )}
                {alreadyRated && (
                  <View style={styles.ratedTag}>
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={theme.primary}
                    />
                    <Text style={styles.ratedText}>{t("trip.rated")}</Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      <RatingModal
        visible={!!ratingTrip}
        trip={ratingTrip}
        passengerId={passengerId}
        onClose={() => setRatingTrip(null)}
        onRated={() => load()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  scroll: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: "800", color: theme.text, marginTop: 8 },
  subtitle: {
    fontSize: 13,
    color: theme.textMuted,
    marginTop: 4,
    marginBottom: 20,
  },
  empty: { alignItems: "center", paddingVertical: 60 },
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
  emptySub: { fontSize: 14, color: theme.textMuted },
  card: {
    backgroundColor: theme.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  code: { fontSize: 13, fontWeight: "700", color: theme.textMuted },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pillText: { fontSize: 11, fontWeight: "700" },
  route: { marginBottom: 14 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  line: { width: 2, height: 12, backgroundColor: theme.border, marginLeft: 3 },
  routeText: { fontSize: 14, color: theme.text, flex: 1 },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.divider,
  },
  meta: { fontSize: 12, color: theme.textMuted },
  fare: { fontSize: 15, fontWeight: "800", color: theme.primary },
  date: { fontSize: 11, color: theme.textFaint, marginTop: 8 },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: theme.warnFaint,
    borderWidth: 1,
    borderColor: "rgba(255,184,0,0.25)",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  rateText: { color: theme.warn, fontSize: 14, fontWeight: "700" },
  ratedTag: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
  },
  ratedText: { color: theme.primary, fontSize: 13, fontWeight: "600" },
});
