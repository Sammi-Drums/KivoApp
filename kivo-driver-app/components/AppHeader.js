// components/AppHeader.js
// Black top bar + translated menu + language picker modal.
// Expects to be inside a <LanguageProvider>.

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
import { useTranslation } from '../lib/i18n';

// Default passenger menu. Each item references a labelKey (translated at render).
// Driver app can pass its own menuItems prop to customize.
const DEFAULT_MENU_ITEMS = [
  { icon: 'person-outline',            labelKey: 'menu.editProfile', to: '/(app)/edit-profile' },
  { icon: 'language-outline',          labelKey: 'menu.language',    showLanguage: true },
  { icon: 'information-circle-outline',labelKey: 'menu.aboutKivo',   showAbout: true },
  { icon: 'star-outline',              labelKey: 'menu.rateApp',     showRate: true },
  { icon: 'log-out-outline',           labelKey: 'menu.logout',      logout: true, danger: true },
];

export default function AppHeader({ menuItems }) {
  const insets = useSafeAreaInsets();
  const { t, lang, setLang, availableLanguages } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);

  // Use provided items or default; each gets the translated label resolved at render
  const items = (menuItems || DEFAULT_MENU_ITEMS).map((item) => ({
    ...item,
    label: item.labelKey ? t(item.labelKey) : item.label,
  }));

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
    } else if (item.showLanguage) {
      setTimeout(() => setLanguageOpen(true), 180);
    } else if (item.showRate) {
      Alert.alert(t('about.rateTitle'), t('about.rateMessage'));
    } else if (item.to) {
      router.push(item.to);
    }
  };

  const pickLang = async (code) => {
    await setLang(code);
    setLanguageOpen(false);
  };

  return (
    <>
      <StatusBar backgroundColor="#000" barStyle="light-content" />

      {/* Top header bar */}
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
              <Text style={styles.drawerTitle}>{t('menu.title')}</Text>
              <TouchableOpacity onPress={closeMenu} hitSlop={10}>
                <Ionicons name="close" size={28} color="#1a3a6b" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }}>
              {items.map((item, i) => (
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
                    style={[styles.itemText, item.danger && { color: '#c0392b' }]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.footer}>{t('about.footer')}</Text>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* About popup */}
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
            <Text style={styles.aboutTitle}>{t('about.title')}</Text>
            <Text style={styles.aboutVersion}>{t('about.version')}</Text>
            <Text style={styles.aboutText}>{t('about.description')}</Text>
            <TouchableOpacity
              style={styles.aboutClose}
              onPress={() => setAboutOpen(false)}
            >
              <Text style={styles.aboutCloseText}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Language picker */}
      <Modal
        visible={languageOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLanguageOpen(false)}
      >
        <TouchableOpacity
          style={styles.aboutBackdrop}
          activeOpacity={1}
          onPress={() => setLanguageOpen(false)}
        >
          <View style={styles.langBox}>
            <Text style={styles.langTitle}>{t('language.select')}</Text>
            <Text style={styles.langSubtitle}>{t('language.selectSubtitle')}</Text>

            {availableLanguages.map((code) => {
              const label = code === 'fr' ? t('language.french') : t('language.english');
              const selected = lang === code;
              return (
                <TouchableOpacity
                  key={code}
                  style={[styles.langRow, selected && styles.langRowSelected]}
                  onPress={() => pickLang(code)}
                >
                  <Text
                    style={[
                      styles.langLabel,
                      selected && styles.langLabelSelected,
                    ]}
                  >
                    {label}
                  </Text>
                  {selected && (
                    <Ionicons name="checkmark" size={22} color="#fff" />
                  )}
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.aboutClose}
              onPress={() => setLanguageOpen(false)}
            >
              <Text style={styles.aboutCloseText}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  headerWrap: { backgroundColor: '#000' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1a1a1a',
    backgroundColor: '#000',
  },
  logo: { width: 110, height: 43 },
  menuBtn: { padding: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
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
  drawerTitle: { fontSize: 18, fontWeight: '700', color: '#1a3a6b' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    gap: 15,
  },
  itemText: { fontSize: 16, color: '#1a3a6b' },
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
  aboutBox: { backgroundColor: '#fff', padding: 25, borderRadius: 16, alignItems: 'center' },
  aboutLogo: { width: 80, height: 50, marginBottom: 10 },
  aboutTitle: { fontSize: 22, fontWeight: '700', color: '#1a3a6b', marginBottom: 4 },
  aboutVersion: { fontSize: 13, color: '#888', marginBottom: 15 },
  aboutText: { fontSize: 14, color: '#333', textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  aboutClose: {
    backgroundColor: '#1a3a6b',
    paddingHorizontal: 30,
    paddingVertical: 10,
    borderRadius: 8,
  },
  aboutCloseText: { color: '#fff', fontWeight: '600' },

  // Language picker
  langBox: { backgroundColor: '#fff', padding: 25, borderRadius: 16 },
  langTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a3a6b',
    marginBottom: 4,
    textAlign: 'center',
  },
  langSubtitle: {
    fontSize: 13,
    color: '#888',
    marginBottom: 20,
    textAlign: 'center',
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#eee',
    borderRadius: 10,
    marginBottom: 10,
  },
  langRowSelected: {
    backgroundColor: '#1a3a6b',
    borderColor: '#1a3a6b',
  },
  langLabel: { fontSize: 16, color: '#1a3a6b', fontWeight: '600' },
  langLabelSelected: { color: '#fff' },
});