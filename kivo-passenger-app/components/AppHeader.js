// components/AppHeader.js
// Black top bar matching the app body, white hamburger icon.
// Drawer respects safe-area insets so it doesn't extend into the system gesture strip.

import React, { useState } from 'react';
import {
  View,
  Image,
  TouchableOpacity,
  Modal,
  Text,
  StyleSheet,
  Alert,
  StatusBar,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';

// Default menu for passenger. Pass `menuItems` prop in driver app to customize.
const DEFAULT_MENU = [
  { icon: 'person-outline', label: 'Edit Profile', to: '/(app)/edit-profile' },
  { icon: 'information-circle-outline', label: 'About Kivo', showAbout: true },
  { icon: 'star-outline', label: 'Rate the App', showRate: true },
  { icon: 'log-out-outline', label: 'Logout', logout: true, danger: true },
];

export default function AppHeader({ menuItems = DEFAULT_MENU }) {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  const handlePress = async (item) => {
    closeMenu();
    if (item.logout) {
      try {
        await supabase.auth.signOut();
      } catch (e) {}
      router.replace('/(auth)/login');
    } else if (item.showAbout) {
      setTimeout(() => setAboutOpen(true), 180);
    } else if (item.showRate) {
      Alert.alert(
        'Rate Kivo',
        'Thank you for using Kivo! The app store rating link will be available in the next update.'
      );
    } else if (item.to) {
      router.push(item.to);
    }
  };

  return (
    <>
      <StatusBar backgroundColor="#000" barStyle="light-content" />

      {/* Top header bar — now BLACK with WHITE hamburger */}
      <View style={[styles.headerWrap, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <TouchableOpacity
            onPress={() => setMenuOpen(true)}
            style={styles.menuBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="menu" size={30} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Hamburger drawer — now respects safe-area insets so it doesn't overshoot */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={closeMenu}
      >
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={closeMenu}
        >
          <View
            style={[
              styles.drawer,
              {
                paddingTop: insets.top + 10,
                paddingBottom: insets.bottom + 10,
              },
            ]}
          >
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Menu</Text>
              <TouchableOpacity onPress={closeMenu} hitSlop={10}>
                <Ionicons name="close" size={28} color="#1a3a6b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }}>
              {menuItems.map((item, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.item}
                  onPress={() => handlePress(item)}
                >
                  <Ionicons
                    name={item.icon}
                    size={22}
                    color={item.danger ? '#c0392b' : '#1a3a6b'}
                  />
                  <Text
                    style={[
                      styles.itemText,
                      item.danger && { color: '#c0392b' },
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.footer}>Kivo Rides · v1.0</Text>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* About Kivo popup */}
      <Modal
        visible={aboutOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAboutOpen(false)}
      >
        <TouchableOpacity
          style={styles.aboutBackdrop}
          activeOpacity={1}
          onPress={() => setAboutOpen(false)}
        >
          <View style={styles.aboutBox}>
            <Image
              source={require('../assets/logo.png')}
              style={styles.aboutLogo}
              resizeMode="contain"
            />
            <Text style={styles.aboutTitle}>Kivo Rides</Text>
            <Text style={styles.aboutVersion}>Version 1.0</Text>
            <Text style={styles.aboutText}>
              Your trusted ride-hailing service in Bamenda.{'\n\n'}
              Book a ride, track your driver in real-time, and travel safely
              across the city.
            </Text>
            <TouchableOpacity
              style={styles.aboutClose}
              onPress={() => setAboutOpen(false)}
            >
              <Text style={styles.aboutCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    backgroundColor: '#000', // BLACK — matches app body
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a', // subtle dark divider, barely visible
    backgroundColor: '#000',
  },
  logo: {
    width: 110,
    height: 36,
  },
  menuBtn: {
    padding: 4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '78%',
    backgroundColor: '#fff',
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    marginBottom: 10,
  },
  drawerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a3a6b',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    gap: 15,
  },
  itemText: {
    fontSize: 16,
    color: '#1a3a6b',
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    color: '#aaa',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  aboutBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 30,
  },
  aboutBox: {
    backgroundColor: '#fff',
    padding: 25,
    borderRadius: 16,
    alignItems: 'center',
  },
  aboutLogo: {
    width: 80,
    height: 50,
    marginBottom: 10,
  },
  aboutTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1a3a6b',
    marginBottom: 4,
  },
  aboutVersion: {
    fontSize: 13,
    color: '#888',
    marginBottom: 15,
  },
  aboutText: {
    fontSize: 14,
    color: '#333',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  aboutClose: {
    backgroundColor: '#1a3a6b',
    paddingHorizontal: 30,
    paddingVertical: 10,
    borderRadius: 8,
  },
  aboutCloseText: {
    color: '#fff',
    fontWeight: '600',
  },
});