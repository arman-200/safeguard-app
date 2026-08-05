import React, { useState } from 'react';
import {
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
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useAgent } from '@/context/AgentContext';

interface SetupItemProps {
  icon: string;
  title: string;
  description: string;
  status: 'granted' | 'pending' | 'native';
  onAction: () => void;
  actionLabel: string;
  colors: ReturnType<typeof useColors>;
}

function SetupItem({ icon, title, description, status, onAction, actionLabel, colors }: SetupItemProps) {
  const statusColor =
    status === 'granted' ? colors.success : status === 'native' ? colors.warning : colors.primary;

  return (
    <View style={[styles.item, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.itemIcon, { backgroundColor: `${statusColor}22` }]}>
        <Ionicons name={icon as any} size={22} color={statusColor} />
      </View>
      <View style={styles.itemInfo}>
        <Text style={[styles.itemTitle, { color: colors.foreground }]}>{title}</Text>
        <Text style={[styles.itemDesc, { color: colors.mutedForeground }]}>{description}</Text>
      </View>
      <TouchableOpacity
        onPress={onAction}
        style={[
          styles.itemBtn,
          {
            backgroundColor: status === 'granted' ? `${colors.success}22` : `${statusColor}22`,
            borderColor: `${statusColor}55`,
          },
        ]}
      >
        <Text style={[styles.itemBtnText, { color: statusColor }]}>
          {status === 'granted' ? 'Granted' : actionLabel}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function SetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { state, setDeviceId, setDeviceName } = useAgent();
  const [locationGranted, setLocationGranted] = useState(false);
  const [editingId, setEditingId] = useState(false);
  const [tempId, setTempId] = useState(state.deviceId);
  const [tempName, setTempName] = useState(state.deviceName);
  const topPad = Platform.OS === 'web' ? 67 : 0;

  const handleLocationPermission = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      setLocationGranted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Alert.alert(
        'Location Required',
        'Location permission is required for GPS tracking. Please enable it in Settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
    }
  };

  const handleSaveIds = async () => {
    if (!tempId.trim()) {
      Alert.alert('Device ID Required', 'Please enter a Device ID. This must match the Parent App pairing ID.');
      return;
    }
    await setDeviceId(tempId.trim());
    await setDeviceName(tempName.trim() || 'Child Device');
    setEditingId(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Saved', 'Device paired successfully. The Parent App can now monitor this device.');
  };

  const openDeviceAdminInstructions = () => {
    Alert.alert(
      'Device Administrator Setup',
      'To enable Device Admin in a bare React Native project:\n\n' +
        '1. Create DeviceAdminReceiver.java extending DeviceAdminReceiver\n' +
        '2. Register in AndroidManifest.xml with BIND_DEVICE_ADMIN permission\n' +
        '3. Call DevicePolicyManager.addUserRestriction() to prevent uninstall\n' +
        '4. Use DevicePolicyManager.lockNow() for remote lock\n\n' +
        'See native/android/ folder for ready-to-use Java source files.',
      [{ text: 'OK' }]
    );
  };

  const openAccessibilityInstructions = () => {
    Alert.alert(
      'Accessibility Service Setup',
      'To enable App Blocking via Accessibility Service:\n\n' +
        '1. Create GuardAccessibilityService.java extending AccessibilityService\n' +
        '2. Register in AndroidManifest.xml with BIND_ACCESSIBILITY_SERVICE\n' +
        '3. Monitor TYPE_WINDOW_STATE_CHANGED events\n' +
        '4. Use ActivityManager to detect & return home from blocked apps\n\n' +
        'See native/android/ folder for source files.',
      [{ text: 'OK' }]
    );
  };

  const openOverlayInstructions = () => {
    Alert.alert(
      'Draw Over Apps (System Overlay)',
      'To show banners over any running app:\n\n' +
        '1. Request SYSTEM_ALERT_WINDOW permission\n' +
        '2. Use WindowManager.addView() with TYPE_APPLICATION_OVERLAY\n' +
        '3. Create a native React Native module to bridge this\n\n' +
        'In demo mode, a Modal is used as a substitute.',
      [{ text: 'OK' }]
    );
  };

  const openSmsInstructions = () => {
    Alert.alert(
      'SMS Guard (Offline Commands)',
      'To process encrypted SMS commands silently:\n\n' +
        '1. Create SmsCommandReceiver.java extending BroadcastReceiver\n' +
        '2. Register for android.provider.Telephony.SMS_RECEIVED\n' +
        '3. Decrypt received SMS using the shared XOR key\n' +
        '4. Execute the decoded command silently\n\n' +
        'See native/android/ folder for source files.',
      [{ text: 'OK' }]
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: topPad + 16,
          paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 0) + 16,
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Device Identity */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>DEVICE IDENTITY & PAIRING</Text>
      <View style={[styles.pairingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {editingId ? (
          <>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>Device ID</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.input, color: colors.foreground, borderColor: colors.border }]}
                value={tempId}
                onChangeText={setTempId}
                placeholder="e.g. alex-phone-001"
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={[styles.inputHint, { color: colors.mutedForeground }]}>
                Must match the Device ID entered in the Parent App pairing screen.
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
              <TouchableOpacity
                onPress={() => setEditingId(false)}
                style={[styles.cancelBtn, { borderColor: colors.border }]}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveIds} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Text style={styles.saveBtnText}>Save & Pair</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <TouchableOpacity onPress={() => { setTempId(state.deviceId); setTempName(state.deviceName); setEditingId(true); }}>
            <View style={styles.pairingStatus}>
              <View style={[styles.pairingIcon, { backgroundColor: state.isPaired ? `${colors.success}22` : `${colors.warning}22` }]}>
                <Ionicons
                  name={state.isPaired ? 'checkmark-circle' : 'link-outline'}
                  size={24}
                  color={state.isPaired ? colors.success : colors.warning}
                />
              </View>
              <View style={styles.pairingInfo}>
                <Text style={[styles.pairingTitle, { color: colors.foreground }]}>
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
        style={[styles.qrBtn, { backgroundColor: `${colors.primary}22`, borderColor: `${colors.primary}55` }]}
      >
        <Ionicons name="qr-code-outline" size={18} color={colors.primary} />
        <Text style={[styles.qrBtnText, { color: colors.primary }]}>Generate QR Code for Parent to Scan</Text>
      </TouchableOpacity>

      {/* Runtime Permissions */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>RUNTIME PERMISSIONS</Text>
      <View style={styles.itemList}>
        <SetupItem
          icon="location-outline"
          title="Location Access"
          description="Required for GPS tracking. Enable background location for continuous monitoring."
          status={locationGranted ? 'granted' : 'pending'}
          onAction={handleLocationPermission}
          actionLabel="Grant"
          colors={colors}
        />
        <SetupItem
          icon="battery-charging-outline"
          title="Battery Optimization"
          description="Disable battery optimization to allow background GPS and Firebase sync."
          status="pending"
          onAction={() => Linking.openSettings()}
          actionLabel="Configure"
          colors={colors}
        />
      </View>

      {/* Native Android Features */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>NATIVE ANDROID FEATURES</Text>
      <View style={[styles.nativeNote, { backgroundColor: `${colors.warning}15`, borderColor: `${colors.warning}44` }]}>
        <Ionicons name="construct-outline" size={14} color={colors.warning} />
        <Text style={[styles.nativeNoteText, { color: colors.warning }]}>
          These require a bare React Native build (eject from Expo). Source files are in native/android/.
        </Text>
      </View>
      <View style={styles.itemList}>
        <SetupItem
          icon="shield-outline"
          title="Device Administrator"
          description="Enables remote lock and blocks unauthorized uninstallation."
          status="native"
          onAction={openDeviceAdminInstructions}
          actionLabel="Instructions"
          colors={colors}
        />
        <SetupItem
          icon="eye-outline"
          title="Accessibility Service"
          description="Monitors app launches to block restricted apps."
          status="native"
          onAction={openAccessibilityInstructions}
          actionLabel="Instructions"
          colors={colors}
        />
        <SetupItem
          icon="layers-outline"
          title="Draw Over Apps"
          description="Shows floating banners and lock screen over all apps."
          status="native"
          onAction={openOverlayInstructions}
          actionLabel="Instructions"
          colors={colors}
        />
        <SetupItem
          icon="chatbubble-outline"
          title="SMS Guard"
          description="Processes encrypted offline commands received via SMS."
          status="native"
          onAction={openSmsInstructions}
          actionLabel="Instructions"
          colors={colors}
        />
      </View>

      {/* Firebase Config */}
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>FIREBASE CONFIGURATION</Text>
      <View style={[styles.firebaseCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name="flame-outline" size={20} color={colors.accent} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.firebaseTitle, { color: colors.foreground }]}>
            {Boolean(process.env.EXPO_PUBLIC_FIREBASE_API_KEY) ? 'Firebase Connected' : 'Firebase Not Configured'}
          </Text>
          <Text style={[styles.firebaseDesc, { color: colors.mutedForeground }]}>
            Set EXPO_PUBLIC_FIREBASE_* environment variables to connect to your Firebase project. Both Parent and Child apps must use the same Firebase project.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  sectionLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 1, marginTop: 4, marginBottom: -4 },
  pairingCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12 },
  pairingStatus: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pairingIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pairingInfo: { flex: 1 },
  pairingTitle: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  pairingId: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  inputGroup: { gap: 6 },
  inputLabel: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  input: { borderRadius: 10, borderWidth: 1, padding: 12, fontFamily: 'Inter_400Regular', fontSize: 15 },
  inputHint: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 16 },
  btnRow: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, borderWidth: 1, borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  saveBtn: { flex: 2, borderRadius: 10, padding: 14, alignItems: 'center' },
  saveBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff' },
  qrBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, padding: 14, borderRadius: 12, borderWidth: 1,
  },
  qrBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  itemList: { gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  itemIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1, gap: 3 },
  itemTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  itemDesc: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 16 },
  itemBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1 },
  itemBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  nativeNote: { flexDirection: 'row', gap: 8, padding: 10, borderRadius: 10, borderWidth: 1, alignItems: 'flex-start' },
  nativeNoteText: { fontFamily: 'Inter_500Medium', fontSize: 12, flex: 1, lineHeight: 18 },
  firebaseCard: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, alignItems: 'flex-start' },
  firebaseTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  firebaseDesc: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18 },
});
