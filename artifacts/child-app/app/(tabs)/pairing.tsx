import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useAgent } from '@/context/AgentContext';

export default function PairingScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { state } = useAgent();
  const pulseAnim = useRef(new Animated.Value(0.9)).current;
  const topPad = Platform.OS === 'web' ? 67 : 0;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.9, duration: 1200, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  // QR code data — the Parent App would scan this to pair
  const qrData = JSON.stringify({
    deviceId: state.deviceId || 'not-set',
    deviceName: state.deviceName,
    version: '1',
    app: 'safeguard-agent',
  });

  const steps = [
    {
      icon: 'phone-portrait-outline',
      label: 'On the Parent App (SafeGuard Parent)',
      desc: 'Go to the Controls tab or Settings → Add Device',
    },
    {
      icon: 'qr-code-outline',
      label: 'Tap "Scan Child Device QR Code"',
      desc: 'Use the Parent App camera to scan the QR code on this screen',
    },
    {
      icon: 'checkmark-circle-outline',
      label: 'Pairing Complete',
      desc: 'Both apps will be linked and monitoring will begin automatically',
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: topPad + 16, paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 0) + 16 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Device ID display */}
      <View style={[styles.idCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.idLabel, { color: colors.mutedForeground }]}>DEVICE ID FOR MANUAL PAIRING</Text>
        <Text style={[styles.idValue, { color: colors.primary }]} selectable>
          {state.deviceId || 'Not set — go to Setup first'}
        </Text>
        <Text style={[styles.idHint, { color: colors.mutedForeground }]}>
          Enter this ID in the Parent App or scan the QR code below
        </Text>
      </View>

      {/* QR Code placeholder */}
      <View style={styles.qrSection}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>QR Code</Text>
        <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
          Scan this from the Parent App to pair
        </Text>
        <Animated.View
          style={[
            styles.qrBox,
            {
              backgroundColor: state.deviceId ? colors.card : colors.secondary,
              borderColor: state.deviceId ? colors.primary : colors.border,
              transform: [{ scale: pulseAnim }],
            },
          ]}
        >
          {state.deviceId ? (
            <View style={styles.qrInner}>
              {/* QR grid pattern using boxes (functional representation) */}
              <View style={styles.qrGrid}>
                {Array.from({ length: 7 }, (_, r) =>
                  Array.from({ length: 7 }, (_, c) => {
                    const isCorner =
                      (r < 2 && c < 2) || (r < 2 && c >= 5) || (r >= 5 && c < 2);
                    const isData = (r + c + r * c) % 3 === 0;
                    return (
                      <View
                        key={`${r}-${c}`}
                        style={[
                          styles.qrCell,
                          {
                            backgroundColor:
                              isCorner
                                ? colors.primary
                                : isData
                                ? colors.foreground
                                : 'transparent',
                          },
                        ]}
                      />
                    );
                  })
                )}
              </View>
              <Text style={[styles.qrDeviceId, { color: colors.mutedForeground }]}>
                {state.deviceId.slice(0, 12)}…
              </Text>
            </View>
          ) : (
            <View style={styles.qrEmpty}>
              <Ionicons name="qr-code-outline" size={64} color={colors.mutedForeground} />
              <Text style={[styles.qrEmptyText, { color: colors.mutedForeground }]}>
                Set Device ID in Setup first
              </Text>
            </View>
          )}
        </Animated.View>
      </View>

      {/* Pairing steps */}
      <Text style={[styles.stepsTitle, { color: colors.foreground }]}>How to Pair</Text>
      <View style={styles.steps}>
        {steps.map((step, i) => (
          <View key={i} style={styles.stepRow}>
            <View style={styles.stepLeft}>
              <View style={[styles.stepNum, { backgroundColor: colors.primary }]}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </View>
              {i < steps.length - 1 && (
                <View style={[styles.stepLine, { backgroundColor: colors.border }]} />
              )}
            </View>
            <View style={[styles.stepCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name={step.icon as any} size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.stepLabel, { color: colors.foreground }]}>{step.label}</Text>
                <Text style={[styles.stepDesc, { color: colors.mutedForeground }]}>{step.desc}</Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      {/* Connection status */}
      <View style={[styles.statusCard, {
        backgroundColor: state.isPaired ? `${colors.success}15` : `${colors.warning}15`,
        borderColor: state.isPaired ? `${colors.success}44` : `${colors.warning}44`,
      }]}>
        <Ionicons
          name={state.isPaired ? 'checkmark-circle' : 'time-outline'}
          size={20}
          color={state.isPaired ? colors.success : colors.warning}
        />
        <Text style={[styles.statusText, { color: state.isPaired ? colors.success : colors.warning }]}>
          {state.isPaired
            ? `Paired as "${state.deviceName}" (ID: ${state.deviceId})`
            : 'Waiting for pairing — enter Device ID in Setup tab'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16 },
  idCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 6 },
  idLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 10, letterSpacing: 1 },
  idValue: { fontFamily: 'Inter_700Bold', fontSize: 22, letterSpacing: 1 },
  idHint: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  qrSection: { alignItems: 'center', gap: 8 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 20 },
  sectionSub: { fontFamily: 'Inter_400Regular', fontSize: 14 },
  qrBox: {
    width: 220,
    height: 220,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  qrInner: { alignItems: 'center', gap: 12 },
  qrGrid: { flexDirection: 'row', flexWrap: 'wrap', width: 147, gap: 3 },
  qrCell: { width: 18, height: 18, borderRadius: 2 },
  qrDeviceId: { fontFamily: 'Inter_400Regular', fontSize: 10 },
  qrEmpty: { alignItems: 'center', gap: 8 },
  qrEmptyText: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' },
  stepsTitle: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  steps: { gap: 0 },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepLeft: { alignItems: 'center', width: 28 },
  stepNum: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontFamily: 'Inter_700Bold', fontSize: 13, color: '#fff' },
  stepLine: { width: 2, flex: 1, marginVertical: 4 },
  stepCard: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    alignItems: 'flex-start',
  },
  stepLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  stepDesc: { fontFamily: 'Inter_400Regular', fontSize: 12, marginTop: 3, lineHeight: 17 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, flex: 1, lineHeight: 19 },
});
