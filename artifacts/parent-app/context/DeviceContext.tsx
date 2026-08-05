/**
 * DeviceContext — Single source of truth for child device state.
 *
 * - In demo mode (no Firebase): uses realistic mock data with simulated updates.
 * - In live mode (Firebase configured): subscribes to Realtime DB at
 *   /devices/{deviceId} for real-time status and sends commands there.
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
import { getDB, isFirebaseConfigured, ref, onValue, set, push, serverTimestamp, off } from '@/lib/firebase';

// ── Types ──────────────────────────────────────────────────────────────────

export type NetworkType = 'wifi' | '4g' | '3g' | '2g' | 'none';

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number; // m/s
  timestamp: Date;
}

export interface Geofence {
  lat: number;
  lng: number;
  radius: number; // metres
  name: string;
  active: boolean;
}

export interface AppLimit {
  id: string;
  name: string;
  blocked: boolean;
  dailyLimit: number; // minutes, 0 = unlimited
  usedToday: number; // minutes
  iconName: string; // Ionicons name
  category: 'social' | 'games' | 'streaming' | 'messaging' | 'other';
}

export interface CommandEntry {
  id: string;
  type: string;
  payload?: string;
  status: 'sent' | 'delivered' | 'failed';
  timestamp: Date;
}

export interface Screenshot {
  id: string;
  url: string; // data URL or remote URL
  timestamp: Date;
}

export interface DeviceState {
  id: string;
  name: string;
  model: string;
  battery: number; // 0-100
  isCharging: boolean;
  network: NetworkType;
  networkName: string;
  isOnline: boolean;
  isLocked: boolean;
  isSirenActive: boolean;
  lastSeen: Date;
  gps: GpsPoint | null;
  geofence: Geofence;
  geofenceStatus: 'inside' | 'outside' | 'unknown';
  geofenceDistance: number; // metres from geofence center
  appLimits: AppLimit[];
  commandLog: CommandEntry[];
  screenshots: Screenshot[];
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
}

// ── Helpers ────────────────────────────────────────────────────────────────

function haversineMetres(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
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
  return {
    status: d <= fence.radius ? ('inside' as const) : ('outside' as const),
    distance: Math.round(d),
  };
}

// ── Default mock data ──────────────────────────────────────────────────────

const DEMO_APPS: AppLimit[] = [
  { id: 'com.instagram.android', name: 'Instagram', blocked: false, dailyLimit: 60, usedToday: 23, iconName: 'logo-instagram', category: 'social' },
  { id: 'com.zhiliaoapp.musically', name: 'TikTok', blocked: false, dailyLimit: 30, usedToday: 45, iconName: 'musical-notes', category: 'social' },
  { id: 'com.snapchat.android', name: 'Snapchat', blocked: true, dailyLimit: 0, usedToday: 0, iconName: 'camera', category: 'social' },
  { id: 'com.google.android.youtube', name: 'YouTube', blocked: false, dailyLimit: 90, usedToday: 67, iconName: 'logo-youtube', category: 'streaming' },
  { id: 'com.roblox.client', name: 'Roblox', blocked: false, dailyLimit: 60, usedToday: 12, iconName: 'game-controller', category: 'games' },
  { id: 'com.discord', name: 'Discord', blocked: true, dailyLimit: 0, usedToday: 0, iconName: 'chatbubble', category: 'messaging' },
  { id: 'com.whatsapp', name: 'WhatsApp', blocked: false, dailyLimit: 0, usedToday: 34, iconName: 'chatbubble-ellipses', category: 'messaging' },
  { id: 'com.facebook.katana', name: 'Facebook', blocked: true, dailyLimit: 0, usedToday: 0, iconName: 'logo-facebook', category: 'social' },
];

const DEMO_FENCE: Geofence = {
  lat: 37.77491,
  lng: -122.41942,
  radius: 300,
  name: 'Home',
  active: true,
};

const DEMO_GPS: GpsPoint = {
  lat: 37.7749,
  lng: -122.4194,
  accuracy: 12,
  speed: 0,
  timestamp: new Date(),
};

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
    geofence: fence,
    geofenceStatus: status,
    geofenceDistance: distance,
    appLimits: DEMO_APPS,
    commandLog: [
      { id: '1', type: 'LOCK', status: 'delivered', timestamp: new Date(Date.now() - 7200000) },
      { id: '2', type: 'UNLOCK', status: 'delivered', timestamp: new Date(Date.now() - 7000000) },
      { id: '3', type: 'BANNER', payload: 'Time for dinner!', status: 'delivered', timestamp: new Date(Date.now() - 3600000) },
    ],
    screenshots: [],
  };
}

// ── Context & Provider ─────────────────────────────────────────────────────

const DeviceContext = createContext<DeviceContextValue | null>(null);

const DEVICE_ID_KEY = '@safeguard/deviceId';

export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const [device, setDevice] = useState<DeviceState>(makeDemoState);
  const [isLoading, setIsLoading] = useState(false);
  const [childDeviceId, setChildDeviceIdState] = useState('demo-device-001');
  const listenerRef = useRef<(() => void) | null>(null);

  // Load persisted device ID
  useEffect(() => {
    AsyncStorage.getItem(DEVICE_ID_KEY).then((stored) => {
      if (stored) setChildDeviceIdState(stored);
    });
  }, []);

  const setChildDeviceId = useCallback((id: string) => {
    setChildDeviceIdState(id);
    AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }, []);

  // Firebase listener
  useEffect(() => {
    if (!isFirebaseConfigured) {
      // Demo mode: simulate periodic updates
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
          return { ...prev, battery: batt, gps: newGps, lastSeen: new Date(), geofenceStatus: status, geofenceDistance: distance };
        });
      }, 10000);
      return () => clearInterval(interval);
    }

    const db = getDB();
    if (!db) return;

    setIsLoading(true);
    const deviceRef = ref(db, `devices/${childDeviceId}`);
    const unsubscribe = onValue(deviceRef, (snapshot) => {
      setIsLoading(false);
      const data = snapshot.val();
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
        network: data.network ?? prev.network,
        networkName: data.networkName ?? prev.networkName,
        isOnline: data.isOnline ?? prev.isOnline,
        isLocked: data.isLocked ?? prev.isLocked,
        isSirenActive: data.isSirenActive ?? prev.isSirenActive,
        lastSeen: data.lastSeen ? new Date(data.lastSeen) : prev.lastSeen,
        gps,
        geofence: fence,
        geofenceStatus: status,
        geofenceDistance: distance,
        appLimits: data.appLimits ? Object.values(data.appLimits) : prev.appLimits,
      }));
    });

    listenerRef.current = () => off(deviceRef);
    return () => listenerRef.current?.();
  }, [childDeviceId]);

  const addCommandEntry = useCallback((type: string, payload?: string) => {
    const entry: CommandEntry = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      type,
      payload,
      status: 'sent',
      timestamp: new Date(),
    };
    setDevice((prev) => ({
      ...prev,
      commandLog: [entry, ...prev.commandLog].slice(0, 50),
    }));
    return entry;
  }, []);

  const sendCommand = useCallback(async (type: string, payload: string = '') => {
    addCommandEntry(type, payload);

    // Apply local state optimistically for demo mode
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
      type,
      payload,
      timestamp: serverTimestamp(),
      processed: false,
    });
  }, [childDeviceId, addCommandEntry]);

  const sendBanner = useCallback(async (text: string) => {
    await sendCommand('BANNER', text);
    const db = getDB();
    if (!db) return;
    await set(ref(db, `devices/${childDeviceId}/bannerMessage`), {
      text,
      active: true,
      timestamp: serverTimestamp(),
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
      appLimits: prev.appLimits.map((a) =>
        a.id === appId ? { ...a, blocked, dailyLimit } : a
      ),
    }));
    const db = getDB();
    if (!db) return;
    await set(ref(db, `devices/${childDeviceId}/appLimits/${appId.replace(/\./g, '_')}`), {
      blocked,
      dailyLimit,
    });
  }, [childDeviceId]);

  return (
    <DeviceContext.Provider
      value={{
        device,
        isLoading,
        isFirebaseLive: isFirebaseConfigured,
        childDeviceId,
        setChildDeviceId,
        sendCommand,
        sendBanner,
        setGeofence,
        updateAppLimit,
      }}
    >
      {children}
    </DeviceContext.Provider>
  );
}

export function useDevice() {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error('useDevice must be used within DeviceProvider');
  return ctx;
}
