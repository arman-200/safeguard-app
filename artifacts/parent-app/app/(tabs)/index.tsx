import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useDevice } from '@/context/DeviceContext';
import { StatusCard } from '@/components/StatusCard';

function formatRelativeTime(date: Date) {
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString();
}

function formatCoords(lat: number, lng: number) {
  return `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { device, isLoading, isFirebaseLive } = useDevice();
  const [refreshing, setRefreshing] = React.useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  };

  const batteryColor =
    device.battery >= 50
      ? colors.success
      : device.battery >= 20
      ? colors.warning
      : colors.danger;

  const networkIcon =
    device.network === 'wifi'
      ? 'wifi'
      : device.network === 'none'
      ? 'wifi-outline'
      : 'cellular';

  const geofenceColor =
    device.geofenceStatus === 'inside'
      ? colors.success
      : device.geofenceStatus === 'outside'
      ? colors.danger
      : colors.warning;

  const topPad = Platform.OS === 'web' ? 67 : 0;

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: colors.background }, { opacity: fadeAnim }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: topPad + 16,
            paddingBottom: insets.bottom + (Platform.OS === 'web' ? 34 : 0) + 16,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.deviceName, { color: colors.foreground }]}>
              {device.name}
            </Text>
            <Text style={[styles.deviceModel, { color: colors.mutedForeground }]}>
              {device.model}
            </Text>
          </View>
          <View style={styles.statusPills}>
            <View
              style={[
                styles.pill,
                {
                  backgroundColor: device.isOnline ? `${colors.success}22` : `${colors.danger}22`,
                  borderColor: device.isOnline ? `${colors.success}55` : `${colors.danger}55`,
                },
              ]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: device.isOnline ? colors.success : colors.danger },
                ]}
              />
              <Text
                style={[
                  styles.pillText,
                  { color: device.isOnline ? colors.success : colors.danger },
                ]}
              >
                {device.isOnline ? 'Live' : 'Offline'}
              </Text>
            </View>
            {!isFirebaseLive && (
              <View
                style={[styles.pill, { backgroundColor: `${colors.warning}22`, borderColor: `${colors.warning}55` }]}
              >
                <Text style={[styles.pillText, { color: colors.warning }]}>Demo</Text>
              </View>
            )}
          </View>
        </View>

        {/* Alert: locked or siren */}
        {(device.isLocked || device.isSirenActive) && (
          <View
            style={[
              styles.alert,
              {
                backgroundColor: `${colors.danger}22`,
                borderColor: `${colors.danger}55`,
              },
            ]}
          >
            <Ionicons
              name={device.isSirenActive ? 'volume-high' : 'lock-closed'}
              size={18}
              color={colors.danger}
            />
            <Text style={[styles.alertText, { color: colors.danger }]}>
              {device.isSirenActive
                ? 'SIREN IS ACTIVE on child device'
                : 'Device is LOCKED'}
            </Text>
          </View>
        )}

        {/* Geofence alert */}
        {device.geofenceStatus === 'outside' && (
          <View
            style={[styles.alert, { backgroundColor: `${colors.warning}22`, borderColor: `${colors.warning}55` }]}
          >
            <Ionicons name="warning" size={18} color={colors.warning} />
            <Text style={[styles.alertText, { color: colors.warning }]}>
              {device.name.split("'")[0]} is {device.geofenceDistance}m outside{' '}
              <Text style={{ fontFamily: 'Inter_700Bold' }}>{device.geofence.name}</Text>
            </Text>
          </View>
        )}

        {/* Status grid */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
          LIVE STATUS
        </Text>
        <View style={styles.grid2}>
          <StatusCard
            icon={device.isCharging ? 'battery-charging' : 'battery-half'}
            label="Battery"
            value={`${device.battery}%`}
            subValue={device.isCharging ? 'Charging' : undefined}
            statusColor={batteryColor}
            pulse={device.isOnline}
          />
          <StatusCard
            icon={networkIcon as any}
            label="Network"
            value={device.network.toUpperCase()}
            subValue={device.network === 'wifi' ? device.networkName : undefined}
            statusColor={device.network !== 'none' ? colors.primary : colors.danger}
            pulse={device.isOnline}
          />
        </View>

        <View style={styles.grid2}>
          <StatusCard
            icon="location"
            label="GPS"
            value={
              device.gps
                ? formatCoords(device.gps.lat, device.gps.lng)
                : 'No signal'
            }
            subValue={
              device.gps
                ? `±${device.gps.accuracy}m · ${formatRelativeTime(device.gps.timestamp)}`
                : undefined
            }
            statusColor={device.gps ? colors.info : colors.danger}
            pulse={device.isOnline}
          />
          <StatusCard
            icon={
              device.geofenceStatus === 'inside'
                ? 'shield-checkmark'
                : device.geofenceStatus === 'outside'
                ? 'shield'
                : 'shield-outline'
            }
            label="Geofence"
            value={device.geofence.name}
            subValue={
              device.geofenceStatus === 'inside'
                ? 'Inside safe zone'
                : device.geofenceStatus === 'outside'
                ? `${device.geofenceDistance}m outside`
                : 'Unknown'
            }
            statusColor={geofenceColor}
          />
        </View>

        {/* Device states */}
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
          DEVICE STATE
        </Text>
        <View style={styles.grid3}>
          <StatusCard
            icon={device.isLocked ? 'lock-closed' : 'lock-open'}
            label="Lock"
            value={device.isLocked ? 'Locked' : 'Unlocked'}
            statusColor={device.isLocked ? colors.danger : colors.success}
            small
          />
          <StatusCard
            icon={device.isSirenActive ? 'volume-high' : 'volume-mute'}
            label="Siren"
            value={device.isSirenActive ? 'ACTIVE' : 'Off'}
            statusColor={device.isSirenActive ? colors.danger : colors.mutedForeground}
            pulse={device.isSirenActive}
            small
          />
          <StatusCard
            icon="time-outline"
            label="Seen"
            value={formatRelativeTime(device.lastSeen)}
            statusColor={colors.primary}
            small
          />
        </View>

        {/* Command log */}
        {device.commandLog.length > 0 && (
          <>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
              RECENT COMMANDS
            </Text>
            <View style={[styles.logCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {device.commandLog.slice(0, 5).map((cmd, i) => (
                <View
                  key={cmd.id}
                  style={[
                    styles.logRow,
                    i < 4 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                  ]}
                >
                  <View style={[styles.logDot, { backgroundColor: cmd.status === 'delivered' ? colors.success : cmd.status === 'failed' ? colors.danger : colors.warning }]} />
                  <Text style={[styles.logType, { color: colors.foreground }]}>
                    {cmd.type}
                    {cmd.payload ? ` · "${cmd.payload}"` : ''}
                  </Text>
                  <Text style={[styles.logTime, { color: colors.mutedForeground }]}>
                    {formatRelativeTime(cmd.timestamp)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  deviceName: { fontFamily: 'Inter_700Bold', fontSize: 22 },
  deviceModel: { fontFamily: 'Inter_400Regular', fontSize: 13, marginTop: 2 },
  statusPills: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  pillText: { fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  alertText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, flex: 1 },
  sectionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 1,
    marginTop: 4,
    marginBottom: -4,
  },
  grid2: { flexDirection: 'row', gap: 10 },
  grid3: { flexDirection: 'row', gap: 8 },
  logCard: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  logDot: { width: 8, height: 8, borderRadius: 4 },
  logType: { fontFamily: 'Inter_500Medium', fontSize: 13, flex: 1 },
  logTime: { fontFamily: 'Inter_400Regular', fontSize: 11 },
});
