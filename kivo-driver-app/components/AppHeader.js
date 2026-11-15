// components/AppHeader.js
// Shared header component for passenger + driver apps.
// Logo on the top-left, hamburger menu on the top-right.
// Menu items can be customized per app via the menuItems prop.

import React, { useState } from 'react';
import {
  View,
  Image,
  TouchableOpacity,
  Modal,
  Text,
  StyleSheet,
  Alert,
  Platform,
  StatusBar,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';

// Default menu for passenger app. Driver app can pass its own.
const DEFAULT_MENU = [
  { icon: 'person-outline', label: 'Edit Profile', to: '/(app)/edit-profile' },
  { icon: 'information-circle-outline', label: 'About Kivo', showAbout: true },
  { icon: 'star-outline', label: 'Rate the App', showRate: true },
  { icon: 'log-out-outline', label: 'Logout', logout: true, danger: true },
];

export default function AppHeader({ menuItems = DEFAULT_MENU }) {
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
      // small delay so menu closes smoothly before about pops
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
      {/* Top header bar with logo (left) and hamburger (right) */}
      <View style={styles.headerWrap}>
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
            <Ionicons name="menu" size={30} color="#1a3a6b" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Hamburger drawer */}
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
          <View style={styles.drawer}>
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
    backgroundColor: '#fff',
    paddingTop:
      Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 44,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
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
    paddingTop: Platform.OS === 'android' ? 40 : 55,
    paddingBottom: 20,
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
    paddingVertical: 10,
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
