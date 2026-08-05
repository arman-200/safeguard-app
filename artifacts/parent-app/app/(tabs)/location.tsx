import React, { useState } from 'react';
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Circle, Marker, MapPressEvent } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useDevice } from '@/context/DeviceContext';

function formatCoords(lat: number, lng: number) {
  return `${lat.toFixed(5)}°N, ${Math.abs(lng).toFixed(5)}°W`;
}

export default function LocationScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { device, setGeofence } = useDevice();
  const [pendingFence, setPendingFence] = useState<{ lat: number; lng: number } | null>(null);
  const [fenceRadius, setFenceRadius] = useState(device.geofence.radius);
  const [fenceName, setFenceName] = useState(device.geofence.name);
  const [editMode, setEditMode] = useState(false);

  const childGps = device.gps;
  const fence = device.geofence;

  const mapCenter = childGps
    ? { latitude: childGps.lat, longitude: childGps.lng }
    : { latitude: fence.lat, longitude: fence.lng };

  const handleMapPress = (e: MapPressEvent) => {
    if (!editMode) return;
    Haptics.selectionAsync();
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setPendingFence({ lat: latitude, lng: longitude });
  };

  const confirmGeofence = async () => {
    const center = pendingFence ?? { lat: fence.lat, lng: fence.lng };
    Alert.prompt(
      'Geofence Name',
      'Name this safe zone:',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: async (name) => {
            await setGeofence(center.lat, center.lng, fenceRadius, name ?? fenceName);
            setPendingFence(null);
            setEditMode(false);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          },
        },
      ],
      'plain-text',
      fenceName
    );
  };

  const geofenceColor =
    device.geofenceStatus === 'inside'
      ? colors.success
      : device.geofenceStatus === 'outside'
      ? colors.danger
      : colors.warning;

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.webFallback, { backgroundColor: colors.background }]}>
        <Ionicons name="map-outline" size={64} color={colors.mutedForeground} />
        <Text style={[styles.webText, { color: colors.mutedForeground }]}>
          Live map available on Android device
        </Text>
        {childGps && (
          <Text style={[styles.webCoords, { color: colors.foreground }]}>
            {formatCoords(childGps.lat, childGps.lng)}
          </Text>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Map */}
      <MapView
        style={StyleSheet.absoluteFill}
        initialRegion={{
          ...mapCenter,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
        mapType="standard"
        userInterfaceStyle="dark"
        onPress={handleMapPress}
        showsUserLocation={false}
        showsCompass
        showsScale
      >
        {/* Child location marker */}
        {childGps && (
          <Marker
            coordinate={{ latitude: childGps.lat, longitude: childGps.lng }}
            title={device.name}
            description={`Battery ${device.battery}% · ${device.network.toUpperCase()}`}
          >
            <View
              style={[styles.childMarker, { backgroundColor: colors.primary, borderColor: '#fff' }]}
            >
              <Ionicons name="person" size={16} color="#fff" />
            </View>
          </Marker>
        )}

        {/* Pending fence center */}
        {editMode && pendingFence && (
          <Marker
            coordinate={{ latitude: pendingFence.lat, longitude: pendingFence.lng }}
            title="New Geofence Center"
            pinColor={colors.accent}
          />
        )}

        {/* Geofence circle */}
        <Circle
          center={{
            latitude: pendingFence?.lat ?? fence.lat,
            longitude: pendingFence?.lng ?? fence.lng,
          }}
          radius={fenceRadius}
          fillColor={`${geofenceColor}22`}
          strokeColor={`${geofenceColor}88`}
          strokeWidth={2}
        />
      </MapView>

      {/* Top overlay: GPS info */}
      <View style={[styles.topCard, { backgroundColor: `${colors.card}ee`, top: insets.top + 12 }]}>
        <View style={styles.gpsRow}>
          <Ionicons name="location" size={16} color={colors.primary} />
          <Text style={[styles.coordText, { color: colors.foreground }]}>
            {childGps ? formatCoords(childGps.lat, childGps.lng) : 'No GPS signal'}
          </Text>
        </View>
        {childGps && (
          <View style={styles.gpsRow}>
            <Ionicons name="speedometer-outline" size={14} color={colors.mutedForeground} />
            <Text style={[styles.subText, { color: colors.mutedForeground }]}>
              ±{childGps.accuracy}m · {(childGps.speed * 3.6).toFixed(1)} km/h
            </Text>
          </View>
        )}
      </View>

      {/* Bottom panel: geofence controls */}
      <View
        style={[
          styles.bottomPanel,
          {
            backgroundColor: `${colors.card}f0`,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + 16,
          },
        ]}
      >
        <View style={styles.fenceHeader}>
          <View style={styles.fenceInfo}>
            <View style={[styles.fenceDot, { backgroundColor: geofenceColor }]} />
            <Text style={[styles.fenceName, { color: colors.foreground }]}>
              {fence.name}
            </Text>
            <Text style={[styles.fenceRadius, { color: colors.mutedForeground }]}>
              {fence.radius}m radius
            </Text>
          </View>
          <View style={styles.fenceStatus}>
            <Text style={[styles.fenceStatusText, { color: geofenceColor }]}>
              {device.geofenceStatus === 'inside'
                ? 'INSIDE'
                : device.geofenceStatus === 'outside'
                ? `${device.geofenceDistance}m OUTSIDE`
                : 'UNKNOWN'}
            </Text>
          </View>
        </View>

        {/* Edit mode controls */}
        {editMode ? (
          <View style={styles.editControls}>
            <Text style={[styles.editHint, { color: colors.mutedForeground }]}>
              Tap map to move center · Adjust radius
            </Text>
            <View style={styles.radiusRow}>
              <TouchableOpacity
                onPress={() => setFenceRadius((r) => Math.max(50, r - 50))}
                style={[styles.smallBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="remove" size={18} color={colors.foreground} />
              </TouchableOpacity>
              <Text style={[styles.radiusVal, { color: colors.foreground }]}>
                {fenceRadius}m
              </Text>
              <TouchableOpacity
                onPress={() => setFenceRadius((r) => Math.min(2000, r + 50))}
                style={[styles.smallBtn, { borderColor: colors.border }]}
              >
                <Ionicons name="add" size={18} color={colors.foreground} />
              </TouchableOpacity>
            </View>
            <View style={styles.editBtns}>
              <TouchableOpacity
                onPress={() => { setEditMode(false); setPendingFence(null); }}
                style={[styles.actionBtn, { backgroundColor: `${colors.secondary}`, flex: 1 }]}
              >
                <Text style={[styles.actionBtnText, { color: colors.foreground }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmGeofence}
                style={[styles.actionBtn, { backgroundColor: colors.primary, flex: 2 }]}
              >
                <Text style={[styles.actionBtnText, { color: '#fff' }]}>Save Geofence</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            onPress={() => setEditMode(true)}
            style={[styles.actionBtn, { backgroundColor: `${colors.primary}22`, borderColor: `${colors.primary}55`, borderWidth: 1 }]}
          >
            <Ionicons name="create-outline" size={16} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.primary }]}>Edit Geofence</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  webFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  webText: { fontFamily: 'Inter_500Medium', fontSize: 16 },
  webCoords: { fontFamily: 'Inter_700Bold', fontSize: 20 },
  topCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  gpsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  coordText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  subText: { fontFamily: 'Inter_400Regular', fontSize: 12 },
  childMarker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomPanel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    padding: 16,
    gap: 12,
  },
  fenceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fenceInfo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fenceDot: { width: 10, height: 10, borderRadius: 5 },
  fenceName: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  fenceRadius: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  fenceStatus: {},
  fenceStatusText: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  editControls: { gap: 10 },
  editHint: { fontFamily: 'Inter_400Regular', fontSize: 12, textAlign: 'center' },
  radiusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  smallBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusVal: { fontFamily: 'Inter_700Bold', fontSize: 18, minWidth: 60, textAlign: 'center' },
  editBtns: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 14,
    borderRadius: 12,
  },
  actionBtnText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
});
