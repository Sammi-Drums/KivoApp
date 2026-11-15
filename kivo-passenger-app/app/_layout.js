// app/_layout.js — ROOT layout
// Handles: native splash hand-off, custom splash, onboarding (first launch only), auth routing

import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/colors';
import CustomSplash from '../components/CustomSplash';
import OnboardingCarousel from '../components/OnboardingCarousel';

// Hold the native splash so our custom one can take over
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [splashDone, setSplashDone] = useState(false);
  const [onboardingSeen, setOnboardingSeen] = useState(null); // null = loading, false = need to show, true = done
  const router = useRouter();
  const segments = useSegments();

  // Load onboarding flag from device storage (fires once at launch)
  useEffect(() => {
    AsyncStorage.getItem('hasSeenOnboarding')
      .then((v) => setOnboardingSeen(v === 'true'))
      .catch(() => setOnboardingSeen(false));
  }, []);

  // Supabase session
  useEffect(() => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) setSessionLoading(false);
    }, 4000);
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        done = true;
        clearTimeout(timer);
        setSession(session);
        setSessionLoading(false);
      })
      .catch(() => {
        done = true;
        clearTimeout(timer);
        setSessionLoading(false);
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => {
      subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  // Hide the native splash immediately so our custom splash is visible
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Routing: wait until splash finishes, session is loaded, AND (if onboarding needed) it has been completed
  useEffect(() => {
    if (sessionLoading || !splashDone || onboardingSeen === null) return;
    if (onboardingSeen === false) return; // onboarding still showing — don't route yet
    const inAuth = segments[0] === '(auth)';
    if (!session && !inAuth) router.replace('/(auth)/login');
    else if (session && inAuth) router.replace('/(app)');
  }, [session, sessionLoading, splashDone, onboardingSeen, segments]);

  const handleOnboardingDone = async () => {
    try {
      await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    } catch (e) {}
    setOnboardingSeen(true);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      />

      {/* Overlay 1: custom splash — plays the MP4, fades to app after 5s minimum */}
      {!splashDone && (
        <CustomSplash
          minDurationMs={5000}
          onDone={() => setSplashDone(true)}
        />
      )}

      {/* Overlay 2: onboarding carousel — shown ONLY on first launch ever */}
      {splashDone && onboardingSeen === false && (
        <OnboardingCarousel onDone={handleOnboardingDone} />
      )}
    </View>
  );
}