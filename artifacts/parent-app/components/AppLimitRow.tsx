import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import type { AppLimit } from '@/context/DeviceContext';

interface AppLimitRowProps {
  app: AppLimit;
  onUpdate: (blocked: boolean, dailyLimit: number) => void;
}

const LIMIT_STEPS = [0, 15, 30, 60, 90, 120, 180, 240]; // minutes

function minutesToLabel(m: number) {
  if (m === 0) return 'Unlimited';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function AppLimitRow({ app, onUpdate }: AppLimitRowProps) {
  const colors = useColors();
  const [expanded, setExpanded] = useState(false);

  const usagePercent =
    app.dailyLimit > 0 ? Math.min(1, app.usedToday / app.dailyLimit) : 0;
  const barColor =
    usagePercent >= 0.9
      ? colors.danger
      : usagePercent >= 0.7
      ? colors.warning
      : colors.success;

  const currentStep = LIMIT_STEPS.indexOf(app.dailyLimit);

  const handleLimitChange = (delta: -1 | 1) => {
    const next = Math.max(0, Math.min(LIMIT_STEPS.length - 1, currentStep + delta));
    Haptics.selectionAsync();
    onUpdate(app.blocked, LIMIT_STEPS[next]);
  };

  return (
    <TouchableOpacity
      onPress={() => setExpanded((p) => !p)}
      activeOpacity={0.8}
      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={styles.top}>
        <View style={[styles.iconWrap, { backgroundColor: `${colors.primary}22` }]}>
          <Ionicons name={app.iconName as any} size={20} color={colors.primary} />
        </View>
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.foreground }]}>{app.name}</Text>
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>
            {app.blocked ? 'Blocked' : `${minutesToLabel(app.usedToday)} used`}
          </Text>
        </View>
        <Switch
          value={app.blocked}
          onValueChange={(v) => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onUpdate(v, app.dailyLimit);
          }}
          trackColor={{ false: colors.border, true: `${colors.danger}66` }}
          thumbColor={app.blocked ? colors.danger : colors.mutedForeground}
        />
      </View>

      {expanded && !app.blocked && (
        <View style={styles.expanded}>
          {/* Usage bar */}
          {app.dailyLimit > 0 && (
            <View style={[styles.barTrack, { backgroundColor: colors.border }]}>
              <View
                style={[styles.barFill, { width: `${usagePercent * 100}%`, backgroundColor: barColor }]}
              />
            </View>
          )}

          {/* Daily limit stepper */}
          <View style={styles.stepper}>
            <Text style={[styles.stepLabel, { color: colors.mutedForeground }]}>Daily limit</Text>
            <View style={styles.stepControls}>
              <TouchableOpacity
                onPress={() => handleLimitChange(-1)}
                disabled={currentStep <= 0}
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="remove" size={18} color={colors.foreground} />
              </TouchableOpacity>
              <Text style={[styles.limitVal, { color: colors.foreground }]}>
                {minutesToLabel(app.dailyLimit)}
              </Text>
              <TouchableOpacity
                onPress={() => handleLimitChange(1)}
                disabled={currentStep >= LIMIT_STEPS.length - 1}
                style={[styles.stepBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="add" size={18} color={colors.foreground} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 2 },
  name: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  expanded: { gap: 10 },
  barTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepLabel: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  stepControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  limitVal: { fontFamily: 'Inter_700Bold', fontSize: 15, minWidth: 70, textAlign: 'center' },
});
