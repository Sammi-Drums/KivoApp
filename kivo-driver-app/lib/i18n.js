// lib/i18n.js
// Translation system with {param} interpolation.
//
// Use:
//   const { t, lang, setLang } = useTranslation();
//   t('menu.editProfile')
//   t('home.helloName', { name: 'Marie' })
//   t('trip.distanceToPickup', { km: 2.1, min: 5 })

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import en from "./translations/en";
import fr from "./translations/fr";

const LANGUAGES = { en, fr };
const DEFAULT_LANG = "en";
const STORAGE_KEY = "app_language";

const LanguageContext = createContext({
  lang: DEFAULT_LANG,
  t: (key) => key,
  setLang: async () => {},
  availableLanguages: ["en", "fr"],
});

function resolveKey(dict, key) {
  if (!dict || !key) return undefined;
  const parts = key.split(".");
  let value = dict;
  for (const part of parts) {
    if (value == null) return undefined;
    value = value[part];
  }
  return value;
}

function interpolate(str, params) {
  if (!params || typeof str !== "string") return str;
  return str.replace(/\{(\w+)\}/g, (_, k) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`,
  );
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(DEFAULT_LANG);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved && LANGUAGES[saved]) setLangState(saved);
      })
      .catch(() => {});
  }, []);

  const setLang = useCallback(async (newLang) => {
    if (!LANGUAGES[newLang]) return;
    setLangState(newLang);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, newLang);
    } catch (e) {}
  }, []);

  const t = useCallback(
    (key, paramsOrFallback) => {
      let params = null;
      let fallback = null;
      if (typeof paramsOrFallback === "string") {
        fallback = paramsOrFallback;
      } else if (paramsOrFallback && typeof paramsOrFallback === "object") {
        params = paramsOrFallback;
      }

      let value = resolveKey(LANGUAGES[lang], key);
      if (typeof value !== "string") {
        value = resolveKey(LANGUAGES.en, key);
      }
      if (typeof value !== "string") {
        value = fallback != null ? fallback : key;
      }
      return interpolate(value, params);
    },
    [lang],
  );

  return (
    <LanguageContext.Provider
      value={{
        lang,
        t,
        setLang,
        availableLanguages: Object.keys(LANGUAGES),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}
