import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/colors';
import CustomSplash from '../components/CustomSplash';

// Hold the native splash so our custom one can take over
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [splashDone, setSplashDone] = useState(false);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    let done = false;
    const timer = setTimeout(() => { if (!done) setSessionLoading(false); }, 4000);
    supabase.auth.getSession().then(({ data: { session } }) => {
      done = true; clearTimeout(timer); setSession(session); setSessionLoading(false);
    }).catch(() => { done = true; clearTimeout(timer); setSessionLoading(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => { subscription.unsubscribe(); clearTimeout(timer); };
  }, []);

  // Hide the native splash immediately so our custom splash is visible
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (sessionLoading || !splashDone) return;
    const inAuth = segments[0] === '(auth)';
    if (!session && !inAuth) router.replace('/(auth)/login');
    else if (session && inAuth) router.replace('/(app)');
  }, [session, sessionLoading, splashDone, segments]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }} />
      {!splashDone && (
        <CustomSplash minDurationMs={4000} onDone={() => setSplashDone(true)} />
      )}
    </View>
  );
}