import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useAgent } from '@/context/AgentContext';

type PermStatus = 'idle' | 'granted' | 'denied';

export default function SetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { state, setDeviceId, setDeviceName, requestAllPermissions } = useAgent();

  const [locationStatus, setLocationStatus] = useState<PermStatus>('idle');
  const [cameraStatus, setCameraStatus] = useState<PermStatus>('idle');
  const [mediaStatus, setMediaStatus] = useState<PermStatus>('idle');
  const [setupRunning, setSetupRunning] = useState(false);
  const [editingId, setEditingId] = useState(false);
  const [tempId, setTempId] = useState(state.deviceId);
  const [tempName, setTempName] = useState(state.deviceName);
  const topPad = Platform.OS === 'web' ? 67 : 0;

  // ── One-tap sequential permission setup ────────────────────────────────
  const handleSetupAll = async () => {
    setSetupRunning(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

    // 1. Location
    const locPerm = await Location.requestForegroundPermissionsAsync();
    setLocationStatus(locPerm.status === 'granted' ? 'granted' : 'denied');
    await sleep(300);

    // 2. Camera
    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    setCameraStatus(camPerm.status === 'granted' ? 'granted' : 'denied');
    await sleep(300);

    // 3. Media library
    const mediaPerm = await MediaLibrary.requestPermissionsAsync();
    setMediaStatus(mediaPerm.status === 'granted' ? 'granted' : 'denied');
    await sleep(300);

    const allGranted =
      locPerm.status === 'granted' &&
      camPerm.status === 'granted' &&
      mediaPerm.status === 'granted';

    Haptics.notificationAsync(
      allGranted
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Error
    );
    setSetupRunning(false);

    if (!allGranted) {
      Alert.alert(
        'Some Permissions Denied',
        'SafeGuard needs all permissions to monitor this device. Tap "Open Settings" to grant them manually.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
    }
  };

  const handleSaveIds = async () => {
    if (!tempId.trim()) {
      Alert.alert('Device ID Required', 'Enter a Device ID matching the Parent App pairing ID.');
      return;
    }
    await setDeviceId(tempId.trim());
    await setDeviceName(tempName.trim() || 'Child Device');
    setEditingId(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const nativeInstructions = [
    {
      icon: 'shield-outline' as const,
      title: 'Device Administrator',
      detail: 'Enables remote lock + blocks unauthorized uninstall.\n\n' +
        'After building APK:\n' +
        '1. Settings → Security → Device Admin Apps\n' +
        '2. Enable "SafeGuard Agent"\n\n' +
        'See native/android/DeviceAdminReceiver.java',
    },
    {
      icon: 'eye-outline' as const,
      title: 'Accessibility Service',
      detail: 'Required for app blocking enforcement.\n\n' +
        'Settings → Accessibility → SafeGuard → Enable\n\n' +
        'See native/android/GuardAccessibilityService.java',
    },
    {
      icon: 'layers-outline' as const,
      title: 'Draw Over Apps',
      detail: 'Shows floating banners above any running app.\n\n' +
        'Settings → Apps → SafeGuard → Display over other apps → Allow\n\n' +
        'Permissions: SYSTEM_ALERT_WINDOW\n' +
        'See native/android/OverlayModule.java',
    },
    {
      icon: 'chatbubble-outline' as const,
      title: 'SMS Guard (Offline)',
      detail: 'Processes encrypted offline commands via SMS — works without internet.\n\n' +
        'Requires: RECEIVE_SMS, READ_SMS in AndroidManifest.xml\n' +
        'See native/android/SmsCommandReceiver.java',
    },
  ];

  const allRuntimeGranted =
    locationStatus === 'granted' &&
    cameraStatus === 'granted' &&
    mediaStatus === 'granted';

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 16) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* ── One-tap Setup ──────────────────────────────────────────── */}
      <View style={[styles.setupCard, {
        backgroundColor: allRuntimeGranted ? `${colors.success}15` : colors.card,
        borderColor: allRuntimeGranted ? `${colors.success}55` : colors.primary,
      }]}>
        <View style={styles.setupCardHeader}>
          <Ionicons
            name={allRuntimeGranted ? 'checkmark-circle' : 'shield-outline'}
            size={28}
            color={allRuntimeGranted ? colors.success : colors.primary}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.setupCardTitle, { color: colors.foreground }]}>
              {allRuntimeGranted ? 'Permissions Granted' : 'One-Tap Permission Setup'}
            </Text>
            <Text style={[styles.setupCardSub, { color: colors.mutedForeground }]}>
              {allRuntimeGranted
                ? 'All runtime permissions are active'
                : 'Grant location, camera & media with a single tap'}
            </Text>
          </View>
        </View>

        {/* Permission status rows */}
        <View style={styles.permRows}>
          <PermRow label="Location" status={locationStatus} colors={colors} />
          <PermRow label="Camera" status={cameraStatus} colors={colors} />
          <PermRow label="Media Library" status={mediaStatus} colors={colors} />
        </View>

        {!allRuntimeGranted && (
          <TouchableOpacity
            onPress={handleSetupAll}
            disabled={setupRunning}
            style={[styles.setupAllBtn, { backgroundColor: setupRunning ? colors.secondary : colors.primary }]}
          >
            {setupRunning
              ? <ActivityIndicator color="#fff" size="small" />
              : <Ionicons name="flash" size={18} color="#fff" />
            }
            <Text style={styles.setupAllBtnText}>
              {setupRunning ? 'Requesting Permissions…' : 'Setup All Permissions'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Device Pairing ─────────────────────────────────────────── */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>DEVICE IDENTITY & PAIRING</Text>
      <View style={[styles.pairingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {editingId ? (
          <View style={styles.editForm}>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Device ID</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.input, color: colors.foreground, borderColor: colors.border }]}
                value={tempId}
                onChangeText={setTempId}
                placeholder="e.g. alex-phone-01"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={[styles.inputHint, { color: colors.mutedForeground }]}>
                Must match the ID entered in the Parent App.
              </Text>
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Device Name</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.input, color: colors.foreground, borderColor: colors.border }]}
                value={tempName}
                onChangeText={setTempName}
                placeholder="e.g. Alex's Samsung"
                placeholderTextColor={colors.mutedForeground}
              />
            </View>
            <View style={styles.btnRow}>
              <TouchableOpacity onPress={() => setEditingId(false)} style={[styles.cancelBtn, { borderColor: colors.border }]}>
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveIds} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.saveBtnText}>Save & Pair</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity onPress={() => { setTempId(state.deviceId); setTempName(state.deviceName); setEditingId(true); }}>
            <View style={styles.pairingRow}>
              <View style={[styles.pairingIcon, {
                backgroundColor: state.isPaired ? `${colors.success}22` : `${colors.warning}22`,
              }]}>
                <Ionicons name={state.isPaired ? 'checkmark-circle' : 'link-outline'} size={24}
                  color={state.isPaired ? colors.success : colors.warning} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.pairingName, { color: colors.foreground }]}>
                  {state.isPaired ? state.deviceName : 'Not Paired'}
                </Text>
                <Text style={[styles.pairingId, { color: colors.mutedForeground }]}>
                  {state.isPaired ? `ID: ${state.deviceId}` : 'Tap to set Device ID'}
                </Text>
              </View>
              <Ionicons name="create-outline" size={18} color={colors.mutedForeground} />
            </View>
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity
        onPress={() => router.push('/(tabs)/pairing')}
        style={[styles.qrBtn, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}44` }]}
      >
        <Ionicons name="qr-code-outline" size={18} color={colors.primary} />
        <Text style={[styles.qrBtnText, { color: colors.primary }]}>Show QR Code for Parent to Scan</Text>
      </TouchableOpacity>

      {/* ── Native Features ─────────────────────────────────────────── */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>NATIVE ANDROID FEATURES</Text>
      <View style={[styles.nativeNote, { backgroundColor: `${colors.warning}15`, borderColor: `${colors.warning}44` }]}>
        <Ionicons name="construct-outline" size={14} color={colors.warning} />
        <Text style={[styles.nativeNoteText, { color: colors.warning }]}>
          Require a bare React Native APK build. Source Java files are in native/android/.
        </Text>
      </View>

      <View style={styles.nativeList}>
        {nativeInstructions.map((item) => (
          <TouchableOpacity
            key={item.title}
            onPress={() => Alert.alert(item.title, item.detail, [{ text: 'OK' }])}
            style={[styles.nativeItem, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.nativeIcon, { backgroundColor: `${colors.warning}22` }]}>
              <Ionicons name={item.icon} size={20} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.nativeTitle, { color: colors.foreground }]}>{item.title}</Text>
              <Text style={[styles.nativeSub, { color: colors.mutedForeground }]}>Tap for setup instructions</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>
        ))}
      </View>

      {/* ── Firebase Status ─────────────────────────────────────────── */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>FIREBASE CONNECTION</Text>
      <View style={[styles.firebaseCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.firebaseDot, {
          backgroundColor: state.isFirebaseLive ? colors.success : colors.warning,
        }]} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.firebaseTitle, { color: colors.foreground }]}>
            {state.isFirebaseLive ? 'Firebase Connected' : 'Demo Mode'}
          </Text>
          <Text style={[styles.firebaseSub, { color: colors.mutedForeground }]}>
            {state.isFirebaseLive
              ? `Last sync: ${state.lastSyncAt ? state.lastSyncAt.toLocaleTimeString() : 'Never'}`
              : 'Set EXPO_PUBLIC_FIREBASE_* secrets to enable real-time sync'}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

function PermRow({ label, status, colors }: { label: string; status: PermStatus; colors: any }) {
  const color = status === 'granted' ? colors.success : status === 'denied' ? colors.danger : colors.mutedForeground;
  const icon = status === 'granted' ? 'checkmark-circle' : status === 'denied' ? 'close-circle' : 'ellipse-outline';
  return (
    <View style={styles.permRow}>
      <Ionicons name={icon as any} size={16} color={color} />
      <Text style={[styles.permLabel, { color: colors.foreground }]}>{label}</Text>
      <Text style={[styles.permStatus, { color }]}>
        {status === 'granted' ? 'Granted' : status === 'denied' ? 'Denied' : 'Not requested'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  sectionLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 1, marginTop: 4, marginBottom: -4 },
  setupCard: { borderRadius: 16, borderWidth: 1.5, padding: 16, gap: 14 },
  setupCardHeader: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  setupCardTitle: { fontFamily: 'Inter_700Bold', fontSize: 17 },
  setupCardSub: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  permRows: { gap: 8 },
  permRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  permLabel: { fontFamily: 'Inter_500Medium', fontSize: 14, flex: 1 },
  permStatus: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  setupAllBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16, borderRadius: 12 },
  setupAllBtnText: { fontFamily: 'Inter_700Bold', fontSize: 15, color: '#fff' },
  pairingCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  editForm: { gap: 12 },
  inputGroup: { gap: 6 },
  inputLabel: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  input: { borderRadius: 10, borderWidth: 1, padding: 12, fontFamily: 'Inter_400Regular', fontSize: 15 },
  inputHint: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 16 },
  btnRow: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, borderWidth: 1, borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  saveBtn: { flex: 2, borderRadius: 10, padding: 14, alignItems: 'center' },
  saveBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff' },
  pairingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pairingIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pairingName: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  pairingId: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  qrBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderRadius: 12, borderWidth: 1 },
  qrBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  nativeNote: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: 10, borderWidth: 1, alignItems: 'flex-start' },
  nativeNoteText: { fontFamily: 'Inter_500Medium', fontSize: 12, flex: 1, lineHeight: 18 },
  nativeList: { gap: 8 },
  nativeItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  nativeIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nativeTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  nativeSub: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  firebaseCard: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  firebaseDot: { width: 10, height: 10, borderRadius: 5 },
  firebaseTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  firebaseSub: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
});
