import React, { useState } from 'react';
import {
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useDevice } from '@/context/DeviceContext';

type Tab = 'commands' | 'gps' | 'photos';

const CMD_ICONS: Record<string, string> = {
  LOCK: 'lock-closed',
  UNLOCK: 'lock-open',
  SIREN_ON: 'volume-high',
  SIREN_OFF: 'volume-mute',
  SCREENSHOT: 'camera',
  PHOTO: 'camera',
  GALLERY: 'images',
  REFRESH: 'refresh',
  BANNER: 'megaphone',
};

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDate(date: Date) {
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString();
}

function formatRelativeTime(date: Date) {
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString();
}

export default function ActivityScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { device, sendCommand } = useDevice();
  const [activeTab, setActiveTab] = useState<Tab>('commands');
  const topPad = Platform.OS === 'web' ? 67 : 0;

  const renderTabBar = () => (
    <View style={[styles.tabBar, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
      {([
        ['commands', 'list-outline', 'Commands'],
        ['gps', 'location-outline', 'GPS Log'],
        ['photos', 'camera-outline', 'Photos'],
      ] as const).map(([key, icon, label]) => {
        const badge = key === 'photos' ? device.photos.length : key === 'gps' ? device.gpsHistory.length : undefined;
        return (
          <TouchableOpacity
            key={key}
            onPress={() => setActiveTab(key)}
            style={[styles.tab, { backgroundColor: activeTab === key ? colors.primary : 'transparent' }]}
          >
            <Ionicons name={icon} size={14} color={activeTab === key ? '#fff' : colors.mutedForeground} />
            <Text style={[styles.tabLabel, { color: activeTab === key ? '#fff' : colors.mutedForeground }]}>
              {label}
            </Text>
            {badge !== undefined && badge > 0 && (
              <View style={[styles.tabBadge, { backgroundColor: activeTab === key ? '#ffffff44' : `${colors.primary}33` }]}>
                <Text style={[styles.tabBadgeText, { color: activeTab === key ? '#fff' : colors.primary }]}>
                  {badge}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderCommands = () => {
    if (device.commandLog.length === 0) {
      return (
        <View style={styles.empty}>
          <Ionicons name="radio-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No commands sent yet</Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            Commands sent from the Controls tab appear here
          </Text>
        </View>
      );
    }
    return device.commandLog.map((cmd, i) => {
      const iconName = (CMD_ICONS[cmd.type] ?? 'radio-outline') as any;
      const statusColor =
        cmd.status === 'delivered' ? colors.success
        : cmd.status === 'failed' ? colors.danger
        : colors.warning;
      return (
        <View key={cmd.id}
          style={[styles.logItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.cmdIcon, { backgroundColor: `${statusColor}22` }]}>
            <Ionicons name={iconName} size={18} color={statusColor} />
          </View>
          <View style={styles.logInfo}>
            <Text style={[styles.logType, { color: colors.foreground }]}>
              {cmd.type}
              {cmd.payload ? <Text style={{ color: colors.mutedForeground }}> · "{cmd.payload}"</Text> : null}
            </Text>
            <Text style={[styles.logMeta, { color: colors.mutedForeground }]}>
              {formatDate(cmd.timestamp)} · {formatTime(cmd.timestamp)}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: `${statusColor}22` }]}>
            <Text style={[styles.statusText, { color: statusColor }]}>{cmd.status}</Text>
          </View>
        </View>
      );
    });
  };

  const renderGpsLog = () => {
    const points = device.gpsHistory.slice().reverse().slice(0, 50); // newest first
    if (points.length === 0) {
      return (
        <View style={styles.empty}>
          <Ionicons name="location-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No GPS history yet</Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            GPS points are logged every minute when the child device is active
          </Text>
        </View>
      );
    }
    return (
      <>
        <View style={[styles.gpsSummary, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="analytics-outline" size={16} color={colors.primary} />
          <Text style={[styles.gpsSummaryText, { color: colors.mutedForeground }]}>
            {device.gpsHistory.length} GPS points recorded
          </Text>
          {device.gps && (
            <Text style={[styles.gpsAccuracyText, { color: colors.mutedForeground }]}>
              ±{Math.round(device.gps.accuracy)}m accuracy
            </Text>
          )}
        </View>
        {points.map((pt, i) => (
          <View key={i}
            style={[styles.gpsItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.gpsLine}>
              <View style={[styles.gpsDot, { backgroundColor: i === 0 ? colors.primary : colors.border }]} />
              {i < points.length - 1 && <View style={[styles.gpsConnector, { backgroundColor: colors.border }]} />}
            </View>
            <View style={styles.gpsData}>
              <Text style={[styles.gpsCoords, { color: colors.foreground }]}>
                {pt.lat.toFixed(6)}°, {pt.lng.toFixed(6)}°
              </Text>
              <Text style={[styles.gpsMeta, { color: colors.mutedForeground }]}>
                ±{Math.round(pt.accuracy)}m · {(pt.speed * 3.6).toFixed(1)} km/h ·{' '}
                {formatDate(pt.timestamp)} {formatTime(pt.timestamp)}
              </Text>
            </View>
            {i === 0 && (
              <View style={[styles.liveTag, { backgroundColor: `${colors.success}22` }]}>
                <View style={[styles.liveDot, { backgroundColor: colors.success }]} />
                <Text style={[styles.liveText, { color: colors.success }]}>LATEST</Text>
              </View>
            )}
          </View>
        ))}
      </>
    );
  };

  const renderPhotos = () => {
    if (device.photos.length === 0) {
      return (
        <View style={styles.empty}>
          <Ionicons name="camera-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No photos yet</Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            Request a photo or gallery sync from the Controls tab.{'\n'}Photos captured by the child device appear here.
          </Text>
          <TouchableOpacity
            onPress={() => sendCommand('PHOTO')}
            style={[styles.photoRequestBtn, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="camera" size={16} color="#fff" />
            <Text style={styles.photoRequestBtnText}>Request Photo Now</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.photoGrid}>
        {device.photos.map((photo) => (
          <View key={photo.id}
            style={[styles.photoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Image
              source={{ uri: photo.thumbnail }}
              style={styles.photoThumb}
              resizeMode="cover"
            />
            <View style={styles.photoMeta}>
              <Ionicons name="camera-outline" size={12} color={colors.mutedForeground} />
              <Text style={[styles.photoTime, { color: colors.mutedForeground }]}>
                {formatRelativeTime(photo.timestamp)}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={[styles.content, {
          paddingTop: topPad + 16,
          paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 0) + 16,
        }]}
        showsVerticalScrollIndicator={false}
      >
        {renderTabBar()}
        <View style={styles.list}>
          {activeTab === 'commands' && renderCommands()}
          {activeTab === 'gps' && renderGpsLog()}
          {activeTab === 'photos' && renderPhotos()}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  tabBar: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 4, gap: 4 },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingVertical: 9, borderRadius: 9,
  },
  tabLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  tabBadge: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 10, minWidth: 18, alignItems: 'center' },
  tabBadgeText: { fontFamily: 'Inter_700Bold', fontSize: 9 },
  list: { gap: 8 },
  logItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 12, borderWidth: 1,
  },
  cmdIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  logInfo: { flex: 1, gap: 3 },
  logType: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  logMeta: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  // GPS
  gpsSummary: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 10, borderRadius: 10, borderWidth: 1,
  },
  gpsSummaryText: { fontFamily: 'Inter_500Medium', fontSize: 12, flex: 1 },
  gpsAccuracyText: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  gpsItem: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    padding: 14, borderRadius: 12, borderWidth: 1,
  },
  gpsLine: { alignItems: 'center', gap: 2, paddingTop: 2 },
  gpsDot: { width: 12, height: 12, borderRadius: 6 },
  gpsConnector: { width: 2, height: 20 },
  gpsData: { flex: 1, gap: 3 },
  gpsCoords: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  gpsMeta: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  liveTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontFamily: 'Inter_700Bold', fontSize: 10 },
  // Photos
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoCard: {
    width: '47.5%', borderRadius: 12, borderWidth: 1, overflow: 'hidden',
  },
  photoThumb: { width: '100%', aspectRatio: 1 },
  photoMeta: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    padding: 8,
  },
  photoTime: { fontFamily: 'Inter_400Regular', fontSize: 11 },
  photoRequestBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12,
  },
  photoRequestBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 48 },
  emptyText: { fontFamily: 'Inter_600SemiBold', fontSize: 16 },
  emptySub: {
    fontFamily: 'Inter_400Regular', fontSize: 13,
    textAlign: 'center', maxWidth: 260, lineHeight: 20,
  },
});
