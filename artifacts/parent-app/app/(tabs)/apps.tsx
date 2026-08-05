import React, { useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useDevice } from '@/context/DeviceContext';
import { AppLimitRow } from '@/components/AppLimitRow';
import type { AppLimit } from '@/context/DeviceContext';

type Category = 'all' | 'social' | 'games' | 'streaming' | 'messaging' | 'other';

const CATEGORIES: { key: Category; label: string; icon: string }[] = [
  { key: 'all', label: 'All', icon: 'apps-outline' },
  { key: 'social', label: 'Social', icon: 'people-outline' },
  { key: 'games', label: 'Games', icon: 'game-controller-outline' },
  { key: 'streaming', label: 'Video', icon: 'play-outline' },
  { key: 'messaging', label: 'Chat', icon: 'chatbubble-outline' },
];

export default function AppsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { device, updateAppLimit } = useDevice();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');

  const topPad = Platform.OS === 'web' ? 67 : 0;

  const filtered = device.appLimits.filter((app) => {
    const matchQuery = query === '' || app.name.toLowerCase().includes(query.toLowerCase());
    const matchCat = category === 'all' || app.category === category;
    return matchQuery && matchCat;
  });

  const blockedCount = device.appLimits.filter((a) => a.blocked).length;
  const limitedCount = device.appLimits.filter((a) => !a.blocked && a.dailyLimit > 0).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: topPad + 16,
            paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 0) + 16,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Stats bar */}
        <View style={styles.statsRow}>
          <View style={[styles.statPill, { backgroundColor: `${colors.danger}22`, borderColor: `${colors.danger}44` }]}>
            <Ionicons name="ban" size={14} color={colors.danger} />
            <Text style={[styles.statText, { color: colors.danger }]}>
              {blockedCount} Blocked
            </Text>
          </View>
          <View style={[styles.statPill, { backgroundColor: `${colors.warning}22`, borderColor: `${colors.warning}44` }]}>
            <Ionicons name="time-outline" size={14} color={colors.warning} />
            <Text style={[styles.statText, { color: colors.warning }]}>
              {limitedCount} Limited
            </Text>
          </View>
          <View style={[styles.statPill, { backgroundColor: `${colors.success}22`, borderColor: `${colors.success}44` }]}>
            <Ionicons name="checkmark-circle-outline" size={14} color={colors.success} />
            <Text style={[styles.statText, { color: colors.success }]}>
              {device.appLimits.length - blockedCount - limitedCount} Unrestricted
            </Text>
          </View>
        </View>

        {/* Search */}
        <View style={[styles.searchBar, { backgroundColor: colors.input, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.mutedForeground} />
          <TextInput
            style={[styles.searchInput, { color: colors.foreground }]}
            placeholder="Search apps..."
            placeholderTextColor={colors.mutedForeground}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
        </View>

        {/* Category tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
          <View style={styles.catRow}>
            {CATEGORIES.map((c) => (
              <View
                key={c.key}
                style={[
                  styles.catPill,
                  {
                    backgroundColor: category === c.key ? colors.primary : colors.secondary,
                    borderColor: category === c.key ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={c.icon as any}
                  size={14}
                  color={category === c.key ? '#fff' : colors.mutedForeground}
                  onPress={() => setCategory(c.key)}
                />
                <Text
                  style={[styles.catLabel, { color: category === c.key ? '#fff' : colors.foreground }]}
                  onPress={() => setCategory(c.key)}
                >
                  {c.label}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>

        {/* App list */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
          {filtered.length} APP{filtered.length !== 1 ? 'S' : ''}
          {category !== 'all' ? ` · ${category.toUpperCase()}` : ''}
        </Text>

        {filtered.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="apps-outline" size={48} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              No apps found
            </Text>
          </View>
        ) : (
          <View style={styles.appList}>
            {filtered.map((app) => (
              <AppLimitRow
                key={app.id}
                app={app}
                onUpdate={(blocked, dailyLimit) => updateAppLimit(app.id, blocked, dailyLimit)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
  },
  statText: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 15 },
  catScroll: { marginHorizontal: -16, paddingHorizontal: 16 },
  catRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  catLabel: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  sectionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 1,
    marginTop: 4,
    marginBottom: -4,
  },
  appList: { gap: 8 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  emptyText: { fontFamily: 'Inter_500Medium', fontSize: 15 },
});
