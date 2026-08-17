import React, { useRef, useState } from 'react';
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
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useDevice } from '@/context/DeviceContext';
import { CommandButton } from '@/components/CommandButton';
import { generateSmsCommand, SMS_COMMAND_DESCRIPTIONS, type SmsCommandType } from '@/lib/smsCommands';

const SMS_COMMANDS: { type: SmsCommandType; icon: string; label: string }[] = [
  { type: 'LOCK', icon: 'lock-closed', label: 'Lock Device' },
  { type: 'UNLOCK', icon: 'lock-open', label: 'Unlock Device' },
  { type: 'SIREN_ON', icon: 'volume-high', label: 'Siren ON' },
  { type: 'SIREN_OFF', icon: 'volume-mute', label: 'Siren OFF' },
  { type: 'BANNER', icon: 'text', label: 'Text Banner' },
];

export default function ControlsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { device, childDeviceId, setChildDeviceId, sendCommand, sendBanner, isFirebaseLive } = useDevice();
  const [bannerText, setBannerText] = useState('');
  const [smsSectionOpen, setSmsSectionOpen] = useState(false);
  const [selectedSmsCmd, setSelectedSmsCmd] = useState<SmsCommandType>('LOCK');
  const [smsBannerText, setSmsBannerText] = useState('');
  const [generatedSms, setGeneratedSms] = useState('');
  // Pairing state
  const [editingPairing, setEditingPairing] = useState(false);
  const [tempDeviceId, setTempDeviceId] = useState(childDeviceId);
  const [tempDeviceName, setTempDeviceName] = useState(device.name);
  const bannerRef = useRef<TextInput>(null);
  const topPad = Platform.OS === 'web' ? 67 : 0;

  const handleSavePairing = () => {
    if (!tempDeviceId.trim()) {
      Alert.alert('Device ID Required', 'Enter the Device ID from the Child App setup screen.');
      return;
    }
    setChildDeviceId(tempDeviceId.trim());
    setEditingPairing(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Paired', `Now monitoring Device ID: ${tempDeviceId.trim()}`);
  };

  const handleSendBanner = async () => {
    if (!bannerText.trim()) return;
    await sendBanner(bannerText.trim());
    setBannerText('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Banner Sent', `"${bannerText.trim()}" has been sent to ${device.name}.`);
  };

  const handleGenerateSms = () => {
    const payload = selectedSmsCmd === 'BANNER' ? smsBannerText : '';
    setGeneratedSms(generateSmsCommand(selectedSmsCmd, payload));
    Haptics.selectionAsync();
  };

  const handleOpenSmsApp = () => {
    if (!generatedSms) { Alert.alert('Generate First', 'Tap "Generate Command" first.'); return; }
    Linking.openURL(`sms:?body=${encodeURIComponent(generatedSms)}`).catch(() =>
      Alert.alert('Error', 'Could not open SMS app.')
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, {
          paddingTop: topPad + 16,
          paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 0) + 16,
        }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Device Pairing ──────────────────────────────────────── */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>PAIRED DEVICE</Text>
        <View style={[styles.pairingCard, {
          backgroundColor: colors.card,
          borderColor: isFirebaseLive ? `${colors.success}55` : colors.border,
        }]}>
          {editingPairing ? (
            <View style={styles.pairingEdit}>
              <View>
                <Text style={[styles.pairingEditLabel, { color: colors.mutedForeground }]}>Device ID</Text>
                <TextInput
                  style={[styles.pairingInput, { backgroundColor: colors.input, color: colors.foreground, borderColor: colors.border }]}
                  value={tempDeviceId}
                  onChangeText={setTempDeviceId}
                  placeholder="e.g. alex-phone-01"
                  placeholderTextColor={colors.mutedForeground}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Text style={[styles.pairingHint, { color: colors.mutedForeground }]}>
                  Must match the Device ID set in the Child App (SafeGuard Agent → Setup).
                </Text>
              </View>
              <View style={styles.pairingBtns}>
                <TouchableOpacity onPress={() => setEditingPairing(false)}
                  style={[styles.cancelBtn, { borderColor: colors.border }]}>
                  <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSavePairing}
                  style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                  <Text style={styles.saveBtnText}>Connect</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.pairingDisplay}>
              <View style={[styles.pairingDot, {
                backgroundColor: isFirebaseLive ? colors.success : colors.warning,
              }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.pairingName, { color: colors.foreground }]}>
                  {isFirebaseLive ? device.name : 'Demo Device'}
                </Text>
                <Text style={[styles.pairingId, { color: colors.mutedForeground }]}>
                  ID: {childDeviceId} · {isFirebaseLive ? 'Live Firebase' : 'Demo Mode'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => { setTempDeviceId(childDeviceId); setTempDeviceName(device.name); setEditingPairing(true); }}
                style={[styles.changeBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
              >
                <Ionicons name="swap-horizontal-outline" size={14} color={colors.foreground} />
                <Text style={[styles.changeBtnText, { color: colors.foreground }]}>Change</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Remote Commands ─────────────────────────────────────── */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>REMOTE COMMANDS</Text>
        <View style={styles.cmdGrid}>
          <CommandButton
            icon="lock-closed-outline" label="Lock"
            activeIcon="lock-closed" activeLabel="Locked"
            active={device.isLocked} activeColor={colors.danger} color={colors.primary}
            confirmTitle={device.isLocked ? undefined : 'Lock Device?'}
            confirmMessage={`This will lock ${device.name}'s screen immediately.`}
            onPress={() => sendCommand(device.isLocked ? 'UNLOCK' : 'LOCK')}
          />
          <CommandButton
            icon="volume-mute-outline" label="Siren"
            activeIcon="volume-high" activeLabel="STOP SIREN"
            active={device.isSirenActive} activeColor={colors.danger} color={colors.warning}
            confirmTitle={device.isSirenActive ? 'Stop Siren?' : 'Trigger Siren?'}
            confirmMessage={device.isSirenActive
              ? 'Stop the alarm on the child device.'
              : `Play a LOUD alarm on ${device.name}, ignoring silent mode.`}
            onPress={() => sendCommand(device.isSirenActive ? 'SIREN_OFF' : 'SIREN_ON')}
          />
        </View>
        <View style={styles.cmdGrid}>
          <CommandButton
            icon="camera-outline" label="Request Photo"
            color={colors.info}
            onPress={async () => {
              await sendCommand('PHOTO');
              Alert.alert('Photo Requested', `Child device will open camera. Photo will appear in Activity tab.`);
            }}
          />
          <CommandButton
            icon="images-outline" label="Gallery Sync"
            color={colors.success}
            onPress={async () => {
              await sendCommand('GALLERY');
              Alert.alert('Gallery Sync', `Recent photos from ${device.name} will appear in the Activity tab.`);
            }}
          />
        </View>
        <View style={styles.cmdGrid}>
          <CommandButton
            icon="refresh-outline" label="Refresh"
            color={colors.primary}
            onPress={() => sendCommand('REFRESH')}
          />
          <CommandButton
            icon="camera-outline" label="Screenshot"
            color={colors.warning}
            onPress={async () => {
              await sendCommand('SCREENSHOT');
              Alert.alert('Screenshot Requested', 'Requires native APK build (MediaProjection API).');
            }}
          />
        </View>

        {/* ── Live Banner ─────────────────────────────────────────── */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>LIVE OVERLAY BANNER</Text>
        <View style={[styles.bannerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.bannerDesc}>
            <Ionicons name="megaphone-outline" size={18} color={colors.accent} />
            <Text style={[styles.bannerDescText, { color: colors.foreground }]}>
              Message appears as a floating banner on {device.name.split("'")[0]}'s screen.
            </Text>
          </View>
          <TextInput
            ref={bannerRef}
            style={[styles.bannerInput, {
              backgroundColor: colors.input,
              color: colors.foreground,
              borderColor: bannerText ? colors.primary : colors.border,
            }]}
            placeholder="Type a message to display..."
            placeholderTextColor={colors.mutedForeground}
            value={bannerText}
            onChangeText={setBannerText}
            maxLength={140}
            multiline
            returnKeyType="done"
            blurOnSubmit
          />
          <View style={styles.bannerFooter}>
            <Text style={[styles.charCount, { color: colors.mutedForeground }]}>{bannerText.length}/140</Text>
            <TouchableOpacity
              onPress={handleSendBanner}
              disabled={!bannerText.trim()}
              style={[styles.sendBtn, {
                backgroundColor: bannerText.trim() ? colors.accent : colors.secondary,
                opacity: bannerText.trim() ? 1 : 0.5,
              }]}
            >
              <Ionicons name="send" size={16} color="#fff" />
              <Text style={styles.sendBtnText}>Send Banner</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Offline SMS ──────────────────────────────────────────── */}
        <TouchableOpacity
          onPress={() => setSmsSectionOpen((p) => !p)}
          style={[styles.smsHeader, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.smsHeaderLeft}>
            <Ionicons name="chatbubble-outline" size={18} color={colors.primary} />
            <View>
              <Text style={[styles.smsHeaderTitle, { color: colors.foreground }]}>Offline SMS Commands</Text>
              <Text style={[styles.smsHeaderSub, { color: colors.mutedForeground }]}>Works without internet</Text>
            </View>
          </View>
          <Ionicons name={smsSectionOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.mutedForeground} />
        </TouchableOpacity>

        {smsSectionOpen && (
          <View style={[styles.smsPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.smsPanelNote, { color: colors.mutedForeground }]}>
              Generate an encrypted SMS command, then send it from your SMS app to the child device. It processes silently even offline.
            </Text>
            <View style={styles.smsCmdList}>
              {SMS_COMMANDS.map((c) => (
                <TouchableOpacity
                  key={c.type}
                  onPress={() => { setSelectedSmsCmd(c.type); setGeneratedSms(''); Haptics.selectionAsync(); }}
                  style={[styles.smsCmdItem, {
                    backgroundColor: selectedSmsCmd === c.type ? `${colors.primary}22` : colors.secondary,
                    borderColor: selectedSmsCmd === c.type ? colors.primary : colors.border,
                  }]}
                >
                  <Ionicons name={c.icon as any} size={16}
                    color={selectedSmsCmd === c.type ? colors.primary : colors.mutedForeground} />
                  <Text style={[styles.smsCmdLabel, {
                    color: selectedSmsCmd === c.type ? colors.primary : colors.foreground,
                  }]}>{c.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.cmdDescText, { color: colors.mutedForeground }]}>
              {SMS_COMMAND_DESCRIPTIONS[selectedSmsCmd]}
            </Text>
            {selectedSmsCmd === 'BANNER' && (
              <TextInput
                style={[styles.bannerInput, { backgroundColor: colors.input, color: colors.foreground, borderColor: colors.border }]}
                placeholder="Banner text..."
                placeholderTextColor={colors.mutedForeground}
                value={smsBannerText}
                onChangeText={setSmsBannerText}
                maxLength={80}
              />
            )}
            <View style={styles.smsActions}>
              <TouchableOpacity onPress={handleGenerateSms} style={[styles.smsBtn, { backgroundColor: colors.primary }]}>
                <Ionicons name="key-outline" size={16} color="#fff" />
                <Text style={styles.smsBtnText}>Generate Command</Text>
              </TouchableOpacity>
              {generatedSms !== '' && (
                <>
                  <View style={[styles.generatedBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                    <Text style={[styles.generatedText, { color: colors.mutedForeground }]} numberOfLines={2} selectable>
                      {generatedSms}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={handleOpenSmsApp} style={[styles.smsBtn, { backgroundColor: colors.success }]}>
                    <Ionicons name="send-outline" size={16} color="#fff" />
                    <Text style={styles.smsBtnText}>Open SMS App</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  sectionLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 11, letterSpacing: 1, marginTop: 4, marginBottom: -4 },
  // Pairing
  pairingCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  pairingEdit: { gap: 12 },
  pairingEditLabel: { fontFamily: 'Inter_500Medium', fontSize: 12, marginBottom: 6 },
  pairingInput: { borderRadius: 10, borderWidth: 1, padding: 12, fontFamily: 'Inter_400Regular', fontSize: 15 },
  pairingHint: { fontFamily: 'Inter_400Regular', fontSize: 11, marginTop: 6, lineHeight: 16 },
  pairingBtns: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, borderWidth: 1, borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  saveBtn: { flex: 2, borderRadius: 10, padding: 14, alignItems: 'center' },
  saveBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff' },
  pairingDisplay: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pairingDot: { width: 10, height: 10, borderRadius: 5 },
  pairingName: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  pairingId: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  changeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  changeBtnText: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  // Commands
  cmdGrid: { flexDirection: 'row', gap: 12 },
  // Banner
  bannerCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12 },
  bannerDesc: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  bannerDescText: { fontFamily: 'Inter_400Regular', fontSize: 13, flex: 1, lineHeight: 18 },
  bannerInput: { borderRadius: 10, borderWidth: 1, padding: 12, fontFamily: 'Inter_400Regular', fontSize: 15, minHeight: 60, textAlignVertical: 'top' },
  bannerFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  charCount: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  sendBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  sendBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: '#fff' },
  // SMS
  smsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 14, borderWidth: 1 },
  smsHeaderLeft: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  smsHeaderTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  smsHeaderSub: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  smsPanel: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12 },
  smsPanelNote: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18 },
  smsCmdList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smsCmdItem: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  smsCmdLabel: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  cmdDescText: { fontFamily: 'Inter_400Regular', fontSize: 12, fontStyle: 'italic' },
  smsActions: { gap: 10 },
  smsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, borderRadius: 12 },
  smsBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff' },
  generatedBox: { borderRadius: 10, borderWidth: 1, padding: 12 },
  generatedText: { fontFamily: 'Inter_400Regular', fontSize: 12, lineHeight: 18 },
});
