// app/_layout.js — DRIVER app root layout
// Same approval routing as before, PLUS CustomSplash overlay and expo-splash-screen hand-off.

import {
  useEffect,
  useState,
  createContext,
  useContext,
  useCallback,
} from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { supabase } from "../lib/supabase";
import { registerForPushNotifications } from "../lib/notifications";
import { theme } from "../theme/colors";
import CustomSplash from "../components/CustomSplash";

// Hold the native Expo splash so our custom MP4 splash can take over
SplashScreen.preventAutoHideAsync().catch(() => {});

const ApprovalContext = createContext(null);
export function useApproval() {
  return useContext(ApprovalContext);
}

export default function RootLayout() {
  const [session, setSession] = useState(null);
  const [approvalStatus, setApprovalStatus] = useState(null);
  const [hasDriverRecord, setHasDriverRecord] = useState(null);
  const [driverId, setDriverId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [splashDone, setSplashDone] = useState(false);
  const router = useRouter();
  const segments = useSegments();

  const checkApproval = useCallback(async (userId) => {
    if (!userId) return;
    const { data, error } = await supabase
      .from("drivers")
      .select("id, approval_status")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) {
      setHasDriverRecord(false);
      setDriverId(null);
      setApprovalStatus(null);
      return;
    }
    setHasDriverRecord(true);
    setDriverId(data.id);
    setApprovalStatus(data.approval_status);
  }, []);

  const refreshApproval = useCallback(async () => {
    if (session?.user?.id) await checkApproval(session.user.id);
  }, [session, checkApproval]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      if (session?.user) await checkApproval(session.user.id);
      setLoading(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_e, session) => {
      setSession(session);
      if (session?.user) await checkApproval(session.user.id);
      else {
        setApprovalStatus(null);
        setDriverId(null);
        setHasDriverRecord(null);
      }
    });
    return () => subscription.unsubscribe();
  }, [checkApproval]);

  // Hide the native Expo splash immediately so our custom splash video is visible
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Register for push notifications once we have an approved driver
  useEffect(() => {
    if (driverId && approvalStatus === "approved") {
      registerForPushNotifications(driverId);
    }
  }, [driverId, approvalStatus]);

  // Real-time: auto-transition when admin approves
  useEffect(() => {
    if (!driverId) return;
    const channel = supabase
      .channel(`driver-approval-${driverId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "drivers",
          filter: `id=eq.${driverId}`,
        },
        (payload) => {
          if (payload.new?.approval_status)
            setApprovalStatus(payload.new.approval_status);
        },
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [driverId]);

  // 3-state routing — wait until BOTH session has loaded AND splash is done
  useEffect(() => {
    if (loading || !splashDone) return;
    const inAuth = segments[0] === "(auth)";
    const inPending = segments[0] === "(pending)";
    const inApp = segments[0] === "(app)";

    if (!session) {
      if (!inAuth) router.replace("/(auth)/login");
      return;
    }
    if (hasDriverRecord === false) {
      supabase.auth.signOut();
      return;
    }
    if (approvalStatus === "approved") {
      if (!inApp) router.replace("/(app)");
      return;
    }
    if (approvalStatus === "pending" || approvalStatus === "rejected") {
      if (!inPending) router.replace("/(pending)");
      return;
    }
  }, [
    session,
    hasDriverRecord,
    approvalStatus,
    loading,
    splashDone,
    segments,
  ]);

  return (
    <ApprovalContext.Provider value={{ approvalStatus, refreshApproval }}>
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.bg },
          }}
        />
        {/* Custom splash overlay — plays MP4 for 5s minimum, then fades to app */}
        {!splashDone && (
          <CustomSplash
            minDurationMs={5000}
            onDone={() => setSplashDone(true)}
          />
        )}
      </View>
    </ApprovalContext.Provider>
  );
}