// app/(app)/_layout.js — DRIVER tabs layout with translated titles + AppHeader

import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "../../theme/colors";
import AppHeader from "../../components/AppHeader";
import { useTranslation } from "../../lib/i18n";

const DRIVER_MENU = [
  {
    icon: "person-outline",
    labelKey: "menu.editProfile",
    to: "/(app)/edit-profile",
  },
  { icon: "language-outline", labelKey: "menu.language", showLanguage: true },
  {
    icon: "information-circle-outline",
    labelKey: "menu.aboutKivo",
    showAbout: true,
  },
  { icon: "star-outline", labelKey: "menu.rateApp", showRate: true },
  {
    icon: "log-out-outline",
    labelKey: "menu.logout",
    logout: true,
    danger: true,
  },
];

export default function AppTabsLayout() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader menuItems={DRIVER_MENU} />,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.bg,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 64 + insets.bottom,
          paddingBottom: 8 + insets.bottom,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("tabs.home"),
          tabBarIcon: ({ color, focused }) => (
            <Icon name={focused ? "home" : "home-outline"} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="trip"
        options={{
          title: t("tabs.active"),
          tabBarIcon: ({ color, focused }) => (
            <Icon
              name={focused ? "car-sport" : "car-sport-outline"}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t("tabs.history"),
          tabBarIcon: ({ color, focused }) => (
            <Icon name={focused ? "time" : "time-outline"} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t("tabs.profile"),
          tabBarIcon: ({ color, focused }) => (
            <Icon name={focused ? "person" : "person-outline"} color={color} />
          ),
        }}
      />
      <Tabs.Screen name="edit-profile" options={{ href: null }} />
    </Tabs>
  );
}

function Icon({ name, color }) {
  return (
    <View
      style={{ alignItems: "center", justifyContent: "center", height: 28 }}
    >
      <Ionicons name={name} size={22} color={color} />
    </View>
  );
}
