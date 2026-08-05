import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

interface StatusCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  subValue?: string;
  statusColor?: string;
  pulse?: boolean;
  small?: boolean;
}

export function StatusCard({
  icon,
  label,
  value,
  subValue,
  statusColor,
  pulse = false,
  small = false,
}: StatusCardProps) {
  const colors = useColors();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!pulse) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.4, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, pulseAnim]);

  const accentColor = statusColor ?? colors.primary;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderLeftColor: accentColor,
          padding: small ? 12 : 16,
        },
      ]}
    >
      <View style={styles.row}>
        <Animated.View style={{ opacity: pulse ? pulseAnim : 1 }}>
          <Ionicons name={icon} size={small ? 18 : 22} color={accentColor} />
        </Animated.View>
        <Text style={[styles.label, { color: colors.mutedForeground, fontSize: small ? 11 : 12 }]}>
          {label}
        </Text>
      </View>
      <Text style={[styles.value, { color: colors.foreground, fontSize: small ? 18 : 22 }]}>
        {value}
      </Text>
      {subValue ? (
        <Text style={[styles.sub, { color: colors.mutedForeground }]}>{subValue}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 3,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: 'Inter_500Medium',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  value: {
    fontFamily: 'Inter_700Bold',
    marginTop: 2,
  },
  sub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
});
