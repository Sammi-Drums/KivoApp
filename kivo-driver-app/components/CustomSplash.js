// components/CustomSplash.js
// Plays Kivo.mp4 on launch, then fades to the app.
// Uses expo-video (NOT expo-av — that is deprecated and crashes on modern Expo SDKs).
//
// Behavior:
//   - Minimum display time 5 seconds (client spec)
//   - If MP4 shorter than 5s, last frame holds until the minimum elapses
//   - If MP4 longer than 5s, we wait for the video to finish naturally
//   - Safety net: if the video never ends for some reason, fade out at 10s anyway

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Dimensions,
  Animated,
} from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';

const { width, height } = Dimensions.get('window');

export default function CustomSplash({ onDone, minDurationMs = 5000 }) {
  const [videoFinished, setVideoFinished] = useState(false);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const doneCalledRef = useRef(false);

  // Create the video player — plays once, muted, no loop
  const player = useVideoPlayer(require('../assets/Kivo.mp4'), (p) => {
    p.loop = false;
    p.muted = true;
    p.play();
  });

  // Listen for when video reaches the end
  useEffect(() => {
    if (!player) return;
    const sub = player.addListener('playToEnd', () => {
      setVideoFinished(true);
    });
    return () => {
      try {
        sub?.remove();
      } catch (e) {}
    };
  }, [player]);

  // Track the minimum display floor (5 seconds)
  useEffect(() => {
    const t = setTimeout(() => setMinTimeElapsed(true), minDurationMs);
    return () => clearTimeout(t);
  }, [minDurationMs]);

  // When BOTH the video has ended AND the minimum time has passed, fade out
  useEffect(() => {
    if (videoFinished && minTimeElapsed && !doneCalledRef.current) {
      doneCalledRef.current = true;
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }).start(() => {
        if (onDone) onDone();
      });
    }
  }, [videoFinished, minTimeElapsed]);

  // Safety net — if nothing else fires, dismiss after 10 seconds
  useEffect(() => {
    const safety = setTimeout(() => {
      if (!doneCalledRef.current) {
        doneCalledRef.current = true;
        if (onDone) onDone();
      }
    }, 10000);
    return () => clearTimeout(safety);
  }, []);

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls={false}
        allowsFullscreen={false}
        allowsPictureInPicture={false}
      />
    </Animated.View>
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
    zIndex: 10000,
    alignItems: 'center',
    justifyContent: 'center',
  },
  video: {
    width,
    height,
  },
});