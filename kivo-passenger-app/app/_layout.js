// app/_layout.js — PASSENGER app root layout
// Full file with splash, onboarding, routing, and language wrapper.
// Save as: kivo-passenger-app/app/_layout.js (overwrite)

import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { theme } from '../theme/colors';
import { LanguageProvider } from '../lib/i18n';
import CustomSplash from '../components/CustomSplash';
import OnboardingCarousel from '../components/OnboardingCarousel';

// Hold the native splash so our custom one can take over
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [splashDone, setSplashDone] = useState(false);
  const [onboardingSeen, setOnboardingSeen] = useState(null);
  const router = useRouter();
  const segments = useSegments();

  // Load onboarding flag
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

  // Hide the native splash
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Routing — wait for splash + session + onboarding
  useEffect(() => {
    if (sessionLoading || !splashDone || onboardingSeen === null) return;
    if (onboardingSeen === false) return;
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
    <LanguageProvider>
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.bg },
          }}
        />

        {/* Splash overlay */}
        {!splashDone && (
          <CustomSplash
            minDurationMs={5000}
            onDone={() => setSplashDone(true)}
          />
        )}

        {/* Onboarding overlay — first launch only */}
        {splashDone && onboardingSeen === false && (
          <OnboardingCarousel onDone={handleOnboardingDone} />
        )}
      </View>
    </LanguageProvider>
  );
}