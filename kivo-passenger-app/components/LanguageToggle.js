// components/LanguageToggle.js
// Pre-login / signup language switcher. Shows the OTHER language's name —
// tapping it switches to that language. One tap, no modal.
//
// Usage:
//   <LanguageToggle style={{ position: 'absolute', top: 10, right: 20 }} />

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../lib/i18n';
import { theme } from '../theme/colors';

export default function LanguageToggle({ style }) {
  const { lang, setLang } = useTranslation();

  const otherLang = lang === 'en' ? 'fr' : 'en';
  const otherLabel = otherLang === 'fr' ? 'Français' : 'English';

  return (
    <TouchableOpacity
      style={[styles.toggle, style]}
      onPress={() => setLang(otherLang)}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Ionicons name="language-outline" size={16} color={theme.textMuted} />
      <Text style={styles.label}>{otherLabel}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    backgroundColor: theme.surface,
  },
  label: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '600',
  },
});
