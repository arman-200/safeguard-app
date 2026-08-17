import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useAgent } from '@/context/AgentContext';

interface ServiceRowProps {
  label: string;
  active: boolean;
  native?: boolean;
  colors: ReturnType<typeof useColors>;
}

function ServiceRow({ label, active, native = false, colors }: ServiceRowProps) {
  return (
    <View style={styles.serviceRow}>
      <View style={[styles.serviceDot, { backgroundColor: active ? colors.success : native ? colors.warning : colors.danger }]} />
      <Text style={[styles.serviceLabel, { color: colors.foreground }]}>{label}</Text>
      <Text style={[styles.serviceStatus, { color: active ? colors.success : native ? colors.warning : colors.danger }]}>
        {active ? 'Active' : native ? 'Native Build Required' : 'Inactive'}
      </Text>
    </View>
  );
}

export default function AgentStatusScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { state, dismissBanner, dismissLock, capturePhoto } = useAgent();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    if (state.isSirenActive) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.3, duration: 300, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
    pulseAnim.setValue(1);
  }, [state.isSirenActive, pulseAnim]);

  const activeServices = Object.values(state.serviceStatuses).filter(Boolean).length;
  const totalServices = Object.keys(state.serviceStatuses).length;
  const topPad = Platform.OS === 'web' ? 67 : insets.top;

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: colors.background }, { opacity: fadeAnim }]}>
      {/* ── Lock Screen Overlay ── */}
      <Modal visible={state.isLocked} transparent={false} animationType="fade" statusBarTranslucent>
        <View style={[styles.lockScreen, { backgroundColor: '#000d1f' }]}>
          <Ionicons name="lock-closed" size={80} color={colors.primary} />
          <Text style={[styles.lockTitle, { color: colors.foreground }]}>Device Locked</Text>
          <Text style={[styles.lockSub, { color: colors.mutedForeground }]}>
            This device has been locked by a parent.{'\n'}Contact them to unlock.
          </Text>
          {__DEV__ && (
            <TouchableOpacity onPress={dismissLock} style={[styles.devBtn, { borderColor: colors.border }]}>
              <Text style={[styles.devBtnText, { color: colors.mutedForeground }]}>Dev: Dismiss Lock</Text>
            </TouchableOpacity>
          )}
        </View>
      </Modal>

      {/* ── Banner Overlay ── */}
      <Modal visible={state.bannerVisible} transparent animationType="slide" statusBarTranslucent>
        <View style={styles.bannerOverlay}>
          <View style={[styles.bannerCard, { backgroundColor: colors.primary }]}>
            <View style={styles.bannerHeader}>
              <Ionicons name="megaphone" size={16} color="#fff" />
              <Text style={styles.bannerFrom}>Message from Parent</Text>
              <TouchableOpacity onPress={dismissBanner}>
                <Ionicons name="close" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
            <Text style={styles.bannerText}>{state.bannerMessage}</Text>
          </View>
        </View>
      </Modal>

      {/* ── Siren Alert Banner ── */}
      {state.isSirenActive && (
        <View style={[styles.sirenBanner, { backgroundColor: colors.danger }]}>
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <Ionicons name="volume-high" size={18} color="#fff" />
          </Animated.View>
          <Text style={styles.sirenText}>SIREN ACTIVE — Contact parent to stop</Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + (state.isSirenActive ? 48 : 16), paddingBottom: insets.bottom + 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.appName, { color: colors.foreground }]}>SafeGuard Agent</Text>
            <Text style={[styles.deviceId, { color: colors.mutedForeground }]}>
              ID: {state.deviceId || 'Not Paired'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/setup')}
            style={[styles.setupBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          >
            <Ionicons name="settings-outline" size={18} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        {/* Protection Status Circle */}
        <View style={styles.statusCenter}>
          <View
            style={[
              styles.statusRing,
              {
                borderColor: state.isPaired
                  ? `${colors.success}44`
                  : `${colors.warning}44`,
                backgroundColor: state.isPaired
                  ? `${colors.success}11`
                  : `${colors.warning}11`,
              },
            ]}
          >
            <View
              style={[
                styles.statusInner,
                {
                  backgroundColor: state.isPaired ? `${colors.success}22` : `${colors.warning}22`,
                },
              ]}
            >
              <Ionicons
                name={state.isPaired ? 'shield-checkmark' : 'shield-outline'}
                size={56}
                color={state.isPaired ? colors.success : colors.warning}
              />
            </View>
          </View>
          <Text style={[styles.statusLabel, { color: state.isPaired ? colors.success : colors.warning }]}>
            {state.isPaired ? 'Protection Active' : 'Not Paired — Setup Required'}
          </Text>
          <Text style={[styles.serviceCount, { color: colors.mutedForeground }]}>
            {activeServices}/{totalServices} services running
          </Text>
        </View>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name={state.battery.isCharging ? 'battery-charging' : 'battery-half'} size={18} color={
              state.battery.level >= 50 ? colors.success : state.battery.level >= 20 ? colors.warning : colors.danger
            } />
            <Text style={[styles.statValue, { color: colors.foreground }]}>{state.battery.level}%</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Battery</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name={state.network.isConnected ? 'wifi' : 'wifi-outline'} size={18} color={state.network.isConnected ? colors.primary : colors.danger} />
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              {state.network.isConnected ? 'ON' : 'OFF'}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Network</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="location" size={18} color={state.gps ? colors.info : colors.mutedForeground} />
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              {state.gps ? '±' + Math.round(state.gps.accuracy) + 'm' : 'None'}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>GPS</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="flash" size={18} color={colors.accent} />
            <Text style={[styles.statValue, { color: colors.foreground }]}>{state.commandsProcessed}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Cmds</Text>
          </View>
        </View>

        {/* Firebase sync */}
        <View style={[styles.syncRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.syncDot, { backgroundColor: isFirebaseConfigured() ? colors.success : colors.warning }]} />
          <Text style={[styles.syncLabel, { color: colors.foreground }]}>
            {isFirebaseConfigured() ? 'Firebase Connected' : 'Demo Mode (Firebase not configured)'}
          </Text>
          {state.lastSyncAt && (
            <Text style={[styles.syncTime, { color: colors.mutedForeground }]}>
              {formatTime(state.lastSyncAt)}
            </Text>
          )}
        </View>

        {/* Services */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>ACTIVE SERVICES</Text>
        <View style={[styles.servicesCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ServiceRow label="GPS Tracking" active={state.serviceStatuses.locationTracking} colors={colors} />
          <ServiceRow label="Battery Monitor" active={state.serviceStatuses.batteryMonitor} colors={colors} />
          <ServiceRow label="Command Listener" active={state.serviceStatuses.commandListener} colors={colors} />
          <ServiceRow label="Firebase Sync" active={state.serviceStatuses.firebaseSync} colors={colors} />
        </View>

        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>NATIVE ANDROID SERVICES</Text>
        <View style={[styles.servicesCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <ServiceRow label="Device Admin (Lock)" active={false} native colors={colors} />
          <ServiceRow label="Accessibility (App Block)" active={false} native colors={colors} />
          <ServiceRow label="SMS Guard (Offline Cmds)" active={false} native colors={colors} />
          <ServiceRow label="System Overlay (Banner)" active={false} native colors={colors} />
          <ServiceRow label="Stealth Mode (Hidden)" active={false} native colors={colors} />
        </View>

        {/* Setup CTA */}
        {!state.isPaired && (
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/setup')}
            style={[styles.ctaBtn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="shield-outline" size={20} color="#fff" />
            <Text style={styles.ctaBtnText}>Complete Setup & Pairing</Text>
          </TouchableOpacity>
        )}

        {/* Native build note */}
        <View style={[styles.noteCard, { backgroundColor: `${colors.warning}15`, borderColor: `${colors.warning}44` }]}>
          <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
          <Text style={[styles.noteText, { color: colors.mutedForeground }]}>
            Native Android features (Device Admin, App Blocker, Stealth, SMS Guard, System Overlay) require a bare React Native build. See the Setup screen for implementation instructions.
          </Text>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

function isFirebaseConfigured() {
  return Boolean(process.env.EXPO_PUBLIC_FIREBASE_API_KEY);
}

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  appName: { fontFamily: 'Inter_700Bold', fontSize: 24 },
  deviceId: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 2 },
  setupBtn: { padding: 10, borderRadius: 10, borderWidth: 1 },
  statusCenter: { alignItems: 'center', gap: 10, marginVertical: 8 },
  statusRing: {
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusInner: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusLabel: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  serviceCount: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  statValue: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  statLabel: { fontFamily: 'Inter_400Regular', fontSize: 10, textAlign: 'center' },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  syncDot: { width: 8, height: 8, borderRadius: 4 },
  syncLabel: { fontFamily: 'Inter_500Medium', fontSize: 12, flex: 1 },
  syncTime: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  sectionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 1,
    marginTop: 4,
    marginBottom: -4,
  },
  servicesCard: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e2d4533',
    gap: 10,
  },
  serviceDot: { width: 8, height: 8, borderRadius: 4 },
  serviceLabel: { fontFamily: 'Inter_500Medium', fontSize: 13, flex: 1 },
  serviceStatus: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 14,
  },
  ctaBtnText: { fontFamily: 'Inter_700Bold', fontSize: 16, color: '#fff' },
  noteCard: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  noteText: { fontFamily: 'Inter_400Regular', fontSize: 12, flex: 1, lineHeight: 18 },
  // Lock screen
  lockScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 32,
  },
  lockTitle: { fontFamily: 'Inter_700Bold', fontSize: 28, textAlign: 'center' },
  lockSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },
  devBtn: { marginTop: 32, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  devBtnText: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  // Banner
  bannerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 12,
    paddingBottom: 40,
  },
  bannerCard: { borderRadius: 14, padding: 14, gap: 8 },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bannerFrom: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#fff',
    flex: 1,
  },
  bannerText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 16,
    color: '#fff',
    lineHeight: 22,
  },
  // Siren
  sirenBanner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    zIndex: 100,
  },
  sirenText: { fontFamily: 'Inter_700Bold', fontSize: 12, color: '#fff', flex: 1 },
});
