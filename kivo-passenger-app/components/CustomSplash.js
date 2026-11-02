import { useEffect, useRef } from 'react';
import { View, Image, Animated, StyleSheet, Text } from 'react-native';
import { theme } from '../theme/colors';

// Custom splash: Kivo logo centered on black, progress bar at the bottom.
// Fades out after `minDurationMs` and then calls onDone().
export default function CustomSplash({ onDone, minDurationMs = 5000 }) {
  const progress = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: minDurationMs,
      useNativeDriver: false,
    }).start(() => {
      Animated.timing(fade, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start(() => {
        onDone?.();
      });
    });
  }, []);

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View style={[styles.container, { opacity: fade }]} pointerEvents="auto">
      <Image
        source={require('../assets/logo.png')}
        style={styles.logo}
        resizeMode="contain"
      />
      <Text style={styles.tagline}>Your ride, your way</Text>
      <View style={styles.barWrap}>
        <Animated.View style={[styles.bar, { width: barWidth }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  logo: { width: 220, height: 94, marginBottom: 24 },
  tagline: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 1,
  },
  barWrap: {
    position: 'absolute',
    bottom: 80,
    left: 50,
    right: 50,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    backgroundColor: theme?.primary || '#00D46A',
    borderRadius: 2,
  },
});
