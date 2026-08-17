/**
 * DeviceContext — Single source of truth for child device state (Parent App).
 *
 * Firebase read path contract (reads from device ROOT):
 *   devices/<id>/battery, isCharging, network, isOnline, isLocked, isSirenActive
 *   devices/<id>/gps        { lat, lng, accuracy, speed, timestamp }
 *   devices/<id>/lastSeen   serverTimestamp
 *   devices/<id>/name       string
 *   devices/<id>/geofence   { lat, lng, radius, name, active }
 *   devices/<id>/gpsHistory/<key>  GPS points (append-only, last 100 kept)
 *   devices/<id>/alerts/<key>      { type, message, timestamp, read }
 *   devices/<id>/photos/<key>      { thumbnail, timestamp }
 *   devices/<id>/commands/<key>    pushed here, child marks processed
 *   devices/<id>/bannerMessage     set here, child shows it
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getDB,
  isFirebaseConfigured,
  ref,
  onValue,
  set,
  push,
  update,
  serverTimestamp,
  off,
} from '@/lib/firebase';

// ── Types ──────────────────────────────────────────────────────────────────

export type NetworkType = 'wifi' | '4g' | '3g' | '2g' | 'none';

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number;
  timestamp: Date;
}

export interface Geofence {
  lat: number;
  lng: number;
  radius: number;
  name: string;
  active: boolean;
}

export interface AppLimit {
  id: string;
  name: string;
  blocked: boolean;
  dailyLimit: number;
  usedToday: number;
  iconName: string;
  category: 'social' | 'games' | 'streaming' | 'messaging' | 'other';
}

export interface CommandEntry {
  id: string;
  type: string;
  payload?: string;
  status: 'sent' | 'delivered' | 'failed';
  timestamp: Date;
}

export interface AlertEntry {
  id: string;
  type: 'geofence_exit' | 'geofence_enter' | 'battery_low' | 'network_lost' | 'network_restored';
  message: string;
  timestamp: Date;
  read: boolean;
}

export interface PhotoEntry {
  id: string;
  thumbnail: string;
  timestamp: Date;
}

export interface DeviceState {
  id: string;
  name: string;
  model: string;
  battery: number;
  isCharging: boolean;
  network: NetworkType;
  networkName: string;
  isOnline: boolean;
  isLocked: boolean;
  isSirenActive: boolean;
  lastSeen: Date;
  gps: GpsPoint | null;
  gpsHistory: GpsPoint[];
  geofence: Geofence;
  geofenceStatus: 'inside' | 'outside' | 'unknown';
  geofenceDistance: number;
  appLimits: AppLimit[];
  commandLog: CommandEntry[];
  alerts: AlertEntry[];
  photos: PhotoEntry[];
}

interface DeviceContextValue {
  device: DeviceState;
  isLoading: boolean;
  isFirebaseLive: boolean;
  childDeviceId: string;
  setChildDeviceId: (id: string) => void;
  sendCommand: (type: string, payload?: string) => Promise<void>;
  sendBanner: (text: string) => Promise<void>;
  setGeofence: (lat: number, lng: number, radius: number, name: string) => Promise<void>;
  updateAppLimit: (appId: string, blocked: boolean, dailyLimit: number) => Promise<void>;
  markAlertRead: (alertId: string) => void;
  unreadAlertCount: number;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function haversineMetres(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function computeGeofenceStatus(gps: GpsPoint | null, fence: Geofence) {
  if (!gps || !fence.active) return { status: 'unknown' as const, distance: 0 };
  const d = haversineMetres(gps.lat, gps.lng, fence.lat, fence.lng);
  return { status: d <= fence.radius ? ('inside' as const) : ('outside' as const), distance: Math.round(d) };
}

function normalizeNetwork(raw: string | undefined): NetworkType {
  const s = (raw ?? '').toLowerCase();
  if (s === 'wifi') return 'wifi';
  if (s === '4g' || s === 'cellular') return '4g';
  if (s === '3g') return '3g';
  if (s === '2g') return '2g';
  if (s === 'none' || s === 'no_connection') return 'none';
  return 'wifi';
}

// ── Demo data ──────────────────────────────────────────────────────────────
const DEMO_APPS: AppLimit[] = [
  { id: 'com.instagram.android', name: 'Instagram', blocked: false, dailyLimit: 60, usedToday: 23, iconName: 'logo-instagram', category: 'social' },
  { id: 'com.zhiliaoapp.musically', name: 'TikTok', blocked: false, dailyLimit: 30, usedToday: 45, iconName: 'musical-notes', category: 'social' },
  { id: 'com.snapchat.android', name: 'Snapchat', blocked: true, dailyLimit: 0, usedToday: 0, iconName: 'camera', category: 'social' },
  { id: 'com.google.android.youtube', name: 'YouTube', blocked: false, dailyLimit: 90, usedToday: 67, iconName: 'logo-youtube', category: 'streaming' },
  { id: 'com.roblox.client', name: 'Roblox', blocked: false, dailyLimit: 60, usedToday: 12, iconName: 'game-controller', category: 'games' },
  { id: 'com.discord', name: 'Discord', blocked: true, dailyLimit: 0, usedToday: 0, iconName: 'chatbubble', category: 'messaging' },
  { id: 'com.whatsapp', name: 'WhatsApp', blocked: false, dailyLimit: 0, usedToday: 34, iconName: 'chatbubble-ellipses', category: 'messaging' },
];

const DEMO_FENCE: Geofence = { lat: 37.77491, lng: -122.41942, radius: 300, name: 'Home', active: true };
const DEMO_GPS: GpsPoint = { lat: 37.7749, lng: -122.4194, accuracy: 12, speed: 0, timestamp: new Date() };

function makeDemoState(): DeviceState {
  const fence = DEMO_FENCE;
  const gps = DEMO_GPS;
  const { status, distance } = computeGeofenceStatus(gps, fence);
  return {
    id: 'demo-device-001',
    name: "Alex's Phone",
    model: 'Samsung Galaxy A54',
    battery: 73,
    isCharging: false,
    network: 'wifi',
    networkName: 'HomeWifi',
    isOnline: true,
    isLocked: false,
    isSirenActive: false,
    lastSeen: new Date(),
    gps,
    gpsHistory: [gps],
    geofence: fence,
    geofenceStatus: status,
    geofenceDistance: distance,
    appLimits: DEMO_APPS,
    commandLog: [
      { id: '1', type: 'LOCK', status: 'delivered', timestamp: new Date(Date.now() - 7_200_000) },
      { id: '2', type: 'UNLOCK', status: 'delivered', timestamp: new Date(Date.now() - 7_000_000) },
      { id: '3', type: 'BANNER', payload: 'Time for dinner!', status: 'delivered', timestamp: new Date(Date.now() - 3_600_000) },
    ],
    alerts: [
      { id: 'a1', type: 'geofence_exit', message: 'Left "Home" safe zone', timestamp: new Date(Date.now() - 1_800_000), read: false },
      { id: 'a2', type: 'battery_low', message: 'Battery at 8% — please charge', timestamp: new Date(Date.now() - 900_000), read: false },
    ],
    photos: [],
  };
}

// ── Context & Provider ─────────────────────────────────────────────────────
const DeviceContext = createContext<DeviceContextValue | null>(null);
const DEVICE_ID_KEY = '@safeguard/deviceId';

export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const [device, setDevice] = useState<DeviceState>(makeDemoState);
  const [isLoading, setIsLoading] = useState(false);
  const [childDeviceId, setChildDeviceIdState] = useState('demo-device-001');

  useEffect(() => {
    AsyncStorage.getItem(DEVICE_ID_KEY).then((s) => { if (s) setChildDeviceIdState(s); });
  }, []);

  const setChildDeviceId = useCallback((id: string) => {
    setChildDeviceIdState(id);
    AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }, []);

  // ── Firebase / demo listener ───────────────────────────────────────────
  useEffect(() => {
    if (!isFirebaseConfigured) {
      // Demo mode: simulate drift
      const interval = setInterval(() => {
        setDevice((prev) => {
          const batt = Math.max(0, Math.min(100, prev.battery + (Math.random() > 0.5 ? 1 : -1)));
          const newGps: GpsPoint = {
            ...prev.gps!,
            lat: prev.gps!.lat + (Math.random() - 0.5) * 0.0001,
            lng: prev.gps!.lng + (Math.random() - 0.5) * 0.0001,
            timestamp: new Date(),
          };
          const { status, distance } = computeGeofenceStatus(newGps, prev.geofence);
          const newHistory = [...prev.gpsHistory, newGps].slice(-100);
          return { ...prev, battery: batt, gps: newGps, gpsHistory: newHistory, lastSeen: new Date(), geofenceStatus: status, geofenceDistance: distance };
        });
      }, 10_000);
      return () => clearInterval(interval);
    }

    const db = getDB();
    if (!db) return;
    setIsLoading(true);

    // Main status listener
    const deviceRef = ref(db, `devices/${childDeviceId}`);
    const unsub1 = onValue(deviceRef, (snap) => {
      setIsLoading(false);
      const data = snap.val();
      if (!data) return;
      const gps: GpsPoint | null = data.gps
        ? { ...data.gps, timestamp: new Date(data.gps.timestamp) }
        : null;
      const fence: Geofence = data.geofence ?? DEMO_FENCE;
      const { status, distance } = computeGeofenceStatus(gps, fence);
      setDevice((prev) => ({
        ...prev,
        id: childDeviceId,
        name: data.name ?? prev.name,
        model: data.model ?? prev.model,
        battery: data.battery ?? prev.battery,
        isCharging: data.isCharging ?? prev.isCharging,
        network: normalizeNetwork(data.network),
        isOnline: data.isOnline ?? prev.isOnline,
        isLocked: data.isLocked ?? prev.isLocked,
        isSirenActive: data.isSirenActive ?? prev.isSirenActive,
        lastSeen: data.lastSeen ? new Date(data.lastSeen) : prev.lastSeen,
        gps,
        geofence: fence,
        geofenceStatus: status,
        geofenceDistance: distance,
        appLimits: data.appLimits ? Object.values(data.appLimits) : prev.appLimits,
        // Append new GPS to history when it changes
        gpsHistory: gps && (!prev.gps || prev.gps.timestamp.getTime() !== gps.timestamp.getTime())
          ? [...prev.gpsHistory, gps].slice(-100)
          : prev.gpsHistory,
      }));
    });

    // Alerts listener
    const alertsRef = ref(db, `devices/${childDeviceId}/alerts`);
    const unsub2 = onValue(alertsRef, (snap) => {
      const data = snap.val();
      if (!data) return;
      const alerts: AlertEntry[] = Object.entries(data as Record<string, any>)
        .map(([id, v]) => ({
          id,
          type: v.type,
          message: v.message,
          timestamp: new Date(v.timestamp),
          read: v.read ?? false,
        }))
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 50);
      setDevice((prev) => ({ ...prev, alerts }));
    });

    // Photos listener
    const photosRef = ref(db, `devices/${childDeviceId}/photos`);
    const unsub3 = onValue(photosRef, (snap) => {
      const data = snap.val();
      if (!data) return;
      const photos: PhotoEntry[] = Object.entries(data as Record<string, any>)
        .map(([id, v]) => ({ id, thumbnail: v.thumbnail, timestamp: new Date(v.timestamp) }))
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 20);
      setDevice((prev) => ({ ...prev, photos }));
    });

    return () => {
      off(deviceRef);
      off(alertsRef);
      off(photosRef);
    };
  }, [childDeviceId]);

  // ── Commands & banner ──────────────────────────────────────────────────
  const addCommandEntry = useCallback((type: string, payload?: string) => {
    const entry: CommandEntry = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      type,
      payload,
      status: 'sent',
      timestamp: new Date(),
    };
    setDevice((prev) => ({ ...prev, commandLog: [entry, ...prev.commandLog].slice(0, 50) }));
    return entry;
  }, []);

  const sendCommand = useCallback(async (type: string, payload = '') => {
    addCommandEntry(type, payload);
    setDevice((prev) => {
      const updates: Partial<DeviceState> = {};
      if (type === 'LOCK') updates.isLocked = true;
      if (type === 'UNLOCK') updates.isLocked = false;
      if (type === 'SIREN_ON') updates.isSirenActive = true;
      if (type === 'SIREN_OFF') updates.isSirenActive = false;
      return { ...prev, ...updates };
    });
    const db = getDB();
    if (!db) return;
    await push(ref(db, `devices/${childDeviceId}/commands`), {
      type, payload, timestamp: serverTimestamp(), processed: false,
    });
  }, [childDeviceId, addCommandEntry]);

  const sendBanner = useCallback(async (text: string) => {
    await sendCommand('BANNER', text);
    const db = getDB();
    if (!db) return;
    await set(ref(db, `devices/${childDeviceId}/bannerMessage`), {
      text, active: true, timestamp: serverTimestamp(),
    });
  }, [childDeviceId, sendCommand]);

  const setGeofence = useCallback(async (lat: number, lng: number, radius: number, name: string) => {
    const fence: Geofence = { lat, lng, radius, name, active: true };
    setDevice((prev) => {
      const { status, distance } = computeGeofenceStatus(prev.gps, fence);
      return { ...prev, geofence: fence, geofenceStatus: status, geofenceDistance: distance };
    });
    const db = getDB();
    if (!db) return;
    await set(ref(db, `devices/${childDeviceId}/geofence`), fence);
  }, [childDeviceId]);

  const updateAppLimit = useCallback(async (appId: string, blocked: boolean, dailyLimit: number) => {
    setDevice((prev) => ({
      ...prev,
      appLimits: prev.appLimits.map((a) => a.id === appId ? { ...a, blocked, dailyLimit } : a),
    }));
    const db = getDB();
    if (!db) return;
    await set(ref(db, `devices/${childDeviceId}/appLimits/${appId.replace(/\./g, '_')}`), { blocked, dailyLimit });
  }, [childDeviceId]);

  const markAlertRead = useCallback((alertId: string) => {
    setDevice((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => a.id === alertId ? { ...a, read: true } : a),
    }));
    const db = getDB();
    if (!db) return;
    set(ref(db, `devices/${childDeviceId}/alerts/${alertId}/read`), true).catch(() => {});
  }, [childDeviceId]);

  const unreadAlertCount = device.alerts.filter((a) => !a.read).length;

  return (
    <DeviceContext.Provider value={{
      device, isLoading, isFirebaseLive: isFirebaseConfigured,
      childDeviceId, setChildDeviceId,
      sendCommand, sendBanner, setGeofence, updateAppLimit,
      markAlertRead, unreadAlertCount,
    }}>
      {children}
    </DeviceContext.Provider>
  );
}

export function useDevice() {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error('useDevice must be used within DeviceProvider');
  return ctx;
}
