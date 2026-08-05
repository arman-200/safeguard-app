import React, { useRef, useState } from 'react';
import {
  Alert,
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';

interface CommandButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => Promise<void> | void;
  color?: string;
  active?: boolean;
  activeIcon?: keyof typeof Ionicons.glyphMap;
  activeLabel?: string;
  activeColor?: string;
  confirmTitle?: string;
  confirmMessage?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function CommandButton({
  icon,
  label,
  onPress,
  color,
  active = false,
  activeIcon,
  activeLabel,
  activeColor,
  confirmTitle,
  confirmMessage,
  size = 'md',
}: CommandButtonProps) {
  const colors = useColors();
  const scale = useRef(new Animated.Value(1)).current;
  const [loading, setLoading] = useState(false);

  const displayColor = active ? (activeColor ?? colors.success) : (color ?? colors.primary);
  const displayIcon = active ? (activeIcon ?? icon) : icon;
  const displayLabel = active ? (activeLabel ?? label) : label;

  const handlePress = async () => {
    if (loading) return;

    const execute = async () => {
      Animated.sequence([
        Animated.timing(scale, { toValue: 0.92, duration: 80, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 100, useNativeDriver: true }),
      ]).start();

      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setLoading(true);
      try {
        await onPress();
      } finally {
        setLoading(false);
      }
    };

    if (confirmTitle) {
      Alert.alert(confirmTitle, confirmMessage ?? 'Are you sure?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', style: 'destructive', onPress: execute },
      ]);
    } else {
      await execute();
    }
  };

  const iconSize = size === 'lg' ? 28 : size === 'sm' ? 18 : 22;
  const btnPad = size === 'lg' ? 20 : size === 'sm' ? 10 : 14;

  return (
    <Animated.View style={{ transform: [{ scale }], flex: 1 }}>
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.85}
        style={[
          styles.btn,
          {
            backgroundColor: active
              ? `${displayColor}22`
              : `${displayColor}18`,
            borderColor: `${displayColor}55`,
            padding: btnPad,
          },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: `${displayColor}22`, borderRadius: 12 }]}>
          {loading ? (
            <ActivityIndicator size="small" color={displayColor} />
          ) : (
            <Ionicons name={displayIcon} size={iconSize} color={displayColor} />
          )}
        </View>
        <Text style={[styles.label, { color: displayColor, fontSize: size === 'sm' ? 11 : 12 }]}>
          {displayLabel}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  iconWrap: {
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
  },
  label: {
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
});
