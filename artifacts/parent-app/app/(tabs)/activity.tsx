import React, { useState } from 'react';
import {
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

type Tab = 'commands' | 'gps' | 'screenshots';

const CMD_ICONS: Record<string, string> = {
  LOCK: 'lock-closed',
  UNLOCK: 'lock-open',
  SIREN_ON: 'volume-high',
  SIREN_OFF: 'volume-mute',
  SCREENSHOT: 'camera',
  REFRESH: 'refresh',
  BANNER: 'megaphone',
};

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: Date) {
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString();
}

export default function ActivityScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { device } = useDevice();
  const [activeTab, setActiveTab] = useState<Tab>('commands');

  const topPad = Platform.OS === 'web' ? 67 : 0;

  const renderTabBar = () => (
    <View style={[styles.tabBar, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
      {([['commands', 'list-outline', 'Commands'], ['gps', 'location-outline', 'GPS Log'], ['screenshots', 'camera-outline', 'Screenshots']] as const).map(
        ([key, icon, label]) => (
          <TouchableOpacity
            key={key}
            onPress={() => setActiveTab(key)}
            style={[
              styles.tab,
              { backgroundColor: activeTab === key ? colors.primary : 'transparent' },
            ]}
          >
            <Ionicons name={icon} size={14} color={activeTab === key ? '#fff' : colors.mutedForeground} />
            <Text style={[styles.tabLabel, { color: activeTab === key ? '#fff' : colors.mutedForeground }]}>
              {label}
            </Text>
          </TouchableOpacity>
        )
      )}
    </View>
  );

  const renderCommands = () => {
    if (device.commandLog.length === 0) {
      return (
        <View style={styles.empty}>
          <Ionicons name="radio-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            No commands sent yet
          </Text>
          <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
            Commands sent from the Controls tab appear here
          </Text>
        </View>
      );
    }

    return device.commandLog.map((cmd, i) => {
      const iconName = (CMD_ICONS[cmd.type] ?? 'radio-outline') as any;
      const statusColor =
        cmd.status === 'delivered' ? colors.success : cmd.status === 'failed' ? colors.danger : colors.warning;

      return (
        <View
          key={cmd.id}
          style={[styles.logItem, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={[styles.cmdIcon, { backgroundColor: `${statusColor}22` }]}>
            <Ionicons name={iconName} size={18} color={statusColor} />
          </View>
          <View style={styles.logInfo}>
            <Text style={[styles.logType, { color: colors.foreground }]}>
              {cmd.type}
              {cmd.payload ? (
                <Text style={{ color: colors.mutedForeground }}> · "{cmd.payload}"</Text>
              ) : null}
            </Text>
            <Text style={[styles.logMeta, { color: colors.mutedForeground }]}>
              {formatDate(cmd.timestamp)} · {formatTime(cmd.timestamp)}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: `${statusColor}22` }]}>
            <Text style={[styles.statusText, { color: statusColor }]}>
              {cmd.status}
            </Text>
          </View>
        </View>
      );
    });
  };

  const renderGpsLog = () => {
    if (!device.gps) {
      return (
        <View style={styles.empty}>
          <Ionicons name="location-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            No GPS data received
          </Text>
        </View>
      );
    }

    // Show current + simulated history
    const points = [
      device.gps,
      { ...device.gps, lat: device.gps.lat - 0.0012, lng: device.gps.lng + 0.0008, timestamp: new Date(Date.now() - 600000) },
      { ...device.gps, lat: device.gps.lat - 0.002, lng: device.gps.lng + 0.0015, timestamp: new Date(Date.now() - 1800000) },
      { ...device.gps, lat: device.gps.lat - 0.003, lng: device.gps.lng + 0.0022, timestamp: new Date(Date.now() - 3600000) },
    ];

    return points.map((pt, i) => (
      <View
        key={i}
        style={[styles.gpsItem, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.gpsLine}>
          <View style={[styles.gpsDot, { backgroundColor: i === 0 ? colors.primary : colors.border }]} />
          {i < points.length - 1 && (
            <View style={[styles.gpsConnector, { backgroundColor: colors.border }]} />
          )}
        </View>
        <View style={styles.gpsData}>
          <Text style={[styles.gpsCoords, { color: colors.foreground }]}>
            {pt.lat.toFixed(5)}°, {pt.lng.toFixed(5)}°
          </Text>
          <Text style={[styles.gpsMeta, { color: colors.mutedForeground }]}>
            ±{pt.accuracy}m · {formatDate(pt.timestamp)} {formatTime(pt.timestamp)}
          </Text>
        </View>
        {i === 0 && (
          <View style={[styles.liveTag, { backgroundColor: `${colors.success}22` }]}>
            <View style={[styles.liveDot, { backgroundColor: colors.success }]} />
            <Text style={[styles.liveText, { color: colors.success }]}>LIVE</Text>
          </View>
        )}
      </View>
    ));
  };

  const renderScreenshots = () => (
    <View style={styles.empty}>
      <Ionicons name="camera-outline" size={48} color={colors.mutedForeground} />
      <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
        No screenshots yet
      </Text>
      <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
        Request a screenshot from the Controls tab. It will appear here when received.
      </Text>
    </View>
  );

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
      >
        {renderTabBar()}

        <View style={styles.list}>
          {activeTab === 'commands' && renderCommands()}
          {activeTab === 'gps' && renderGpsLog()}
          {activeTab === 'screenshots' && renderScreenshots()}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  tabBar: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 9,
  },
  tabLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  list: { gap: 8 },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  cmdIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  logInfo: { flex: 1, gap: 3 },
  logType: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  logMeta: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontFamily: 'Inter_600SemiBold', fontSize: 11 },
  gpsItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  gpsLine: { alignItems: 'center', gap: 2, paddingTop: 2 },
  gpsDot: { width: 12, height: 12, borderRadius: 6 },
  gpsConnector: { width: 2, height: 20 },
  gpsData: { flex: 1, gap: 3 },
  gpsCoords: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  gpsMeta: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { fontFamily: 'Inter_700Bold', fontSize: 11 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 48 },
  emptyText: { fontFamily: 'Inter_600SemiBold', fontSize: 16 },
  emptySub: { fontFamily: 'Inter_400Regular', fontSize: 13, textAlign: 'center', maxWidth: 260, lineHeight: 20 },
});
