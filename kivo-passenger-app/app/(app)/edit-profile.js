import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { supabase } from "../../lib/supabase";
import { useTranslation } from "../../lib/i18n";
import { theme } from "../../theme/colors";

export default function EditProfileScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  const [photoUrl, setPhotoUrl] = useState(null);
  const [newPhoto, setNewPhoto] = useState(null);
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      const { data: p } = await supabase
        .from("passengers")
        .select("full_name, profile_photo_url")
        .eq("user_id", user.id)
        .maybeSingle();
      const parts = (p?.full_name || "").trim().split(/\s+/);
      setFirstName(parts[0] || "");
      setSecondName(parts.slice(1).join(" ") || "");
      setPhotoUrl(p?.profile_photo_url || null);
      setLoading(false);
    })();
  }, []);

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t("common.permission"), t("profile.permissionPhotoMsg"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets?.[0])
      setNewPhoto(result.assets[0].uri);
  };

  const uploadPhoto = async (uri) => {
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const path = `${userId}/profile.jpg`;
    const { error } = await supabase.storage
      .from("driver-documents")
      .upload(path, bytes, { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error(error.message);
    const {
      data: { publicUrl },
    } = supabase.storage.from("driver-documents").getPublicUrl(path);
    return `${publicUrl}?t=${Date.now()}`;
  };

  const save = async () => {
    if (!firstName.trim()) {
      Alert.alert(t("profile.nameRequiredTitle"), t("profile.nameRequiredMsg"));
      return;
    }
    setSaving(true);
    try {
      const fullName = [firstName.trim(), secondName.trim()]
        .filter(Boolean)
        .join(" ");
      const updates = { full_name: fullName };
      if (newPhoto) updates.profile_photo_url = await uploadPhoto(newPhoto);
      const { error } = await supabase
        .from("passengers")
        .update(updates)
        .eq("user_id", userId);
      if (error) throw error;
      Alert.alert(t("profile.savedTitle"), t("profile.savedMsg"), [
        { text: t("common.ok"), onPress: () => router.back() },
      ]);
    } catch (err) {
      Alert.alert(t("common.failed"), err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </SafeAreaView>
    );

  const displayPhoto = newPhoto || photoUrl;
  const initials =
    [firstName, secondName]
      .map((n) => n[0])
      .filter(Boolean)
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?";

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="chevron-back" size={26} color={theme.text} />
          </TouchableOpacity>
          <Text style={styles.title}>{t("menu.editProfile")}</Text>
          <View style={{ width: 26 }} />
        </View>

        <TouchableOpacity style={styles.photoWrap} onPress={pickPhoto}>
          {displayPhoto ? (
            <Image source={{ uri: displayPhoto }} style={styles.photo} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Text style={styles.photoInitials}>{initials}</Text>
            </View>
          )}
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={16} color="#000" />
          </View>
        </TouchableOpacity>
        <Text style={styles.photoHint}>{t("profile.photoHint")}</Text>

        <View style={styles.field}>
          <Text style={styles.label}>{t("profile.firstNameLabel")}</Text>
          <TextInput
            style={styles.input}
            value={firstName}
            onChangeText={setFirstName}
            placeholder={t("profile.firstNamePlaceholder")}
            placeholderTextColor={theme.textFaint}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t("profile.secondNameLabel")}</Text>
          <TextInput
            style={styles.input}
            value={secondName}
            onChangeText={setSecondName}
            placeholder={t("profile.secondNamePlaceholder")}
            placeholderTextColor={theme.textFaint}
          />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          onPress={save}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.saveText}>{t("profile.saveChanges")}</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  scroll: { padding: 20, paddingBottom: 40 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  title: { fontSize: 18, fontWeight: "800", color: theme.text },
  photoWrap: { alignSelf: "center", position: "relative" },
  photo: { width: 100, height: 100, borderRadius: 50 },
  photoPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  photoInitials: { color: "#000", fontWeight: "800", fontSize: 36 },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.primary,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: theme.bg,
  },
  photoHint: {
    textAlign: "center",
    color: theme.textMuted,
    fontSize: 12,
    marginTop: 10,
    marginBottom: 28,
  },
  field: { marginBottom: 20 },
  label: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.textMuted,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    borderRadius: 12,
    padding: 16,
    color: theme.text,
    fontSize: 15,
  },
  saveBtn: {
    backgroundColor: theme.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  saveText: { color: "#000", fontSize: 15, fontWeight: "700" },
});
