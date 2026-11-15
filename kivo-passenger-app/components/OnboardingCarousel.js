// components/OnboardingCarousel.js
// Full-screen 4-slide tour, shown ONCE per device on first launch (before login).
// Uses lowercase logo.png to match the rest of the app.

import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  FlatList,
  TouchableOpacity,
  StatusBar,
  Platform,
  Image,
} from 'react-native';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    key: '1',
    icon: '🚗',
    title: 'Book a ride in seconds',
    description:
      'Open Kivo, pick your destination, and get a driver within minutes — anywhere in Bamenda.',
  },
  {
    key: '2',
    icon: '📍',
    title: 'Track your driver live',
    description:
      'See exactly where your driver is and know when they will arrive, on every single ride.',
  },
  {
    key: '3',
    icon: '💳',
    title: 'Pay how you want',
    description:
      'Cash or mobile money. Fair fares, no hidden charges, every single time.',
  },
  {
    key: '4',
    icon: '⭐',
    title: 'Safe and reliable',
    description:
      'All our drivers are verified and rated. Your safety and comfort come first.',
  },
];

export default function OnboardingCarousel({ onDone }) {
  const [index, setIndex] = useState(0);
  const flatListRef = useRef(null);

  const goNext = () => {
    if (index < SLIDES.length - 1) {
      const next = index + 1;
      flatListRef.current?.scrollToIndex({ index: next, animated: true });
      setIndex(next);
    } else {
      onDone?.();
    }
  };

  const skip = () => onDone?.();

  const onMomentumScrollEnd = (e) => {
    const newIndex = Math.round(e.nativeEvent.contentOffset.x / width);
    if (newIndex !== index) setIndex(newIndex);
  };

  const renderSlide = ({ item }) => (
    <View style={styles.slide}>
      <View style={styles.iconWrap}>
        <Text style={styles.icon}>{item.icon}</Text>
      </View>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.description}>{item.description}</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar backgroundColor="#1a3a6b" barStyle="light-content" />

      <View style={styles.topRow}>
        <Image
          source={require('../assets/logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <TouchableOpacity style={styles.skipBtn} onPress={skip}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatListRef}
        data={SLIDES}
        renderItem={renderSlide}
        keyExtractor={(item) => item.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumScrollEnd}
        getItemLayout={(_, i) => ({
          length: width,
          offset: width * i,
          index: i,
        })}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, index === i && styles.dotActive]}
            />
          ))}
        </View>

        <TouchableOpacity style={styles.nextBtn} onPress={goNext}>
          <Text style={styles.nextText}>
            {index === SLIDES.length - 1 ? 'Get Started' : 'Next'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#1a3a6b',
    zIndex: 9999,
    paddingTop: Platform.OS === 'android' ? 30 : 55,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  logo: {
    width: 100,
    height: 32,
    tintColor: '#fff',
  },
  skipBtn: {
    padding: 10,
  },
  skipText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    opacity: 0.85,
  },
  slide: {
    width,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  iconWrap: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 45,
  },
  icon: {
    fontSize: 85,
  },
  title: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '700',
    marginBottom: 14,
    textAlign: 'center',
  },
  description: {
    color: '#fff',
    fontSize: 15,
    textAlign: 'center',
    opacity: 0.85,
    lineHeight: 23,
    paddingHorizontal: 15,
  },
  footer: {
    paddingHorizontal: 30,
    paddingBottom: Platform.OS === 'android' ? 30 : 45,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 22,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.35)',
    marginHorizontal: 4,
  },
  dotActive: {
    backgroundColor: '#fff',
    width: 26,
  },
  nextBtn: {
    backgroundColor: '#fff',
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  nextText: {
    color: '#1a3a6b',
    fontSize: 16,
    fontWeight: '700',
  },
});
