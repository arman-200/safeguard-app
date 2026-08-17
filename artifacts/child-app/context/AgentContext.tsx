/**
 * AgentContext — Heart of the Child device agent.
 *
 * Firebase data path contract (writes to device ROOT via update()):
 *   devices/<id>/battery          number 0-100
 *   devices/<id>/isCharging       boolean
 *   devices/<id>/network          'wifi'|'4g'|'3g'|'2g'|'none'
 *   devices/<id>/isOnline         boolean
 *   devices/<id>/isLocked         boolean
 *   devices/<id>/isSirenActive    boolean
 *   devices/<id>/gps              { lat, lng, accuracy, speed, timestamp }
 *   devices/<id>/lastSeen         serverTimestamp
 *   devices/<id>/name             string
 *   devices/<id>/gpsHistory/<key> { lat, lng, accuracy, speed, timestamp }
 *   devices/<id>/alerts/<key>     { type, message, timestamp }
 *   devices/<id>/photos/<key>     { thumbnail, timestamp }
 *   devices/<id>/commands/<key>   { type, payload, processed, timestamp }
 *   devices/<id>/geofence         { lat, lng, radius, name, active }
 *   devices/<id>/bannerMessage    { text, active, timestamp }
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Alert, Platform, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Battery from 'expo-battery';
import * as Network from 'expo-network';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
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

export interface ServiceStatuses {
  locationTracking: boolean;
  batteryMonitor: boolean;
  commandListener: boolean;
  firebaseSync: boolean;
  cameraAccess: boolean;
  mediaAccess: boolean;
  deviceAdmin: boolean;
  accessibilityService: boolean;
  smsGuard: boolean;
  overlayPermission: boolean;
  stealthMode: boolean;
}

export interface AgentState {
  deviceId: string;
  deviceName: string;
  isPaired: boolean;
  isOnline: boolean;
  isFirebaseLive: boolean;
  battery: { level: number; isCharging: boolean };
  network: { type: string; isConnected: boolean };
  gps: GpsPoint | null;
  geofence: Geofence | null;
  geofenceStatus: 'inside' | 'outside' | 'unknown';
  isLocked: boolean;
  isSirenActive: boolean;
  bannerMessage: string | null;
  bannerVisible: boolean;
  serviceStatuses: ServiceStatuses;
  lastSyncAt: Date | null;
  commandsProcessed: number;
  capturedPhotos: string[]; // local data URIs
}

interface AgentContextValue {
  state: AgentState;
  setDeviceId: (id: string) => Promise<void>;
  setDeviceName: (name: string) => Promise<void>;
  dismissBanner: () => void;
  dismissLock: () => void;
  capturePhoto: () => Promise<void>;
  requestAllPermissions: () => Promise<void>;
}

// ── Constants ──────────────────────────────────────────────────────────────
const DEVICE_ID_KEY = '@safeguard/agent/deviceId';
const DEVICE_NAME_KEY = '@safeguard/agent/deviceName';
const SYNC_INTERVAL_MS = 30_000;
const GPS_HISTORY_THROTTLE_MS = 60_000; // 1 GPS history entry per minute
const BATTERY_LOW_THRESHOLD = 10;
const VIBRATION_SIREN = [0, 400, 200, 400, 200, 400];

// ── Helpers ────────────────────────────────────────────────────────────────

function normalizeNetworkType(raw: string): string {
  const s = (raw ?? '').toUpperCase();
  if (s === 'WIFI') return 'wifi';
  if (s === 'CELLULAR' || s === '4G') return '4g';
  if (s === '3G') return '3g';
  if (s === '2G') return '2g';
  if (s === 'NONE' || s === 'NO_CONNECTION') return 'none';
  return 'wifi';
}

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

const DEFAULT_STATUSES: ServiceStatuses = {
  locationTracking: false,
  batteryMonitor: false,
  commandListener: false,
  firebaseSync: false,
  cameraAccess: false,
  mediaAccess: false,
  deviceAdmin: false,
  accessibilityService: false,
  smsGuard: false,
  overlayPermission: false,
  stealthMode: false,
};

const DEFAULT_STATE: AgentState = {
  deviceId: '',
  deviceName: 'Child Device',
  isPaired: false,
  isOnline: false,
  isFirebaseLive: false,
  battery: { level: 0, isCharging: false },
  network: { type: 'unknown', isConnected: false },
  gps: null,
  geofence: null,
  geofenceStatus: 'unknown',
  isLocked: false,
  isSirenActive: false,
  bannerMessage: null,
  bannerVisible: false,
  serviceStatuses: DEFAULT_STATUSES,
  lastSyncAt: null,
  commandsProcessed: 0,
  capturedPhotos: [],
};

// ── Context ────────────────────────────────────────────────────────────────
const AgentContext = createContext<AgentContextValue | null>(null);

export function AgentProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AgentState>(DEFAULT_STATE);

  // Refs to avoid stale closures in async callbacks
  const deviceIdRef = useRef('');
  const geofenceRef = useRef<Geofence | null>(null);
  const sirenRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const syncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const locationSubRef = useRef<Location.LocationSubscription | null>(null);
  const lastGpsPushRef = useRef<number>(0);
  const lastBatteryAlertRef = useRef(false); // true once alerted for this low cycle
  const prevNetworkRef = useRef<boolean | null>(null);

  const updateState = useCallback((updates: Partial<AgentState>) =>
    setState((prev) => ({ ...prev, ...updates })), []);

  const updateServices = useCallback((updates: Partial<ServiceStatuses>) =>
    setState((prev) => ({
      ...prev,
      serviceStatuses: { ...prev.serviceStatuses, ...updates },
    })), []);

  // Keep deviceIdRef in sync
  useEffect(() => { deviceIdRef.current = state.deviceId; }, [state.deviceId]);
  useEffect(() => { geofenceRef.current = state.geofence; }, [state.geofence]);

  // ── Load persisted IDs ─────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const [id, name] = await Promise.all([
        AsyncStorage.getItem(DEVICE_ID_KEY),
        AsyncStorage.getItem(DEVICE_NAME_KEY),
      ]);
      if (id) updateState({ deviceId: id, deviceName: name ?? 'Child Device', isPaired: true });
    })();
  }, []);

  // ── Battery monitoring ─────────────────────────────────────────────────
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let levelSub: Battery.BatteryLevelUpdateSubscription | null = null;

    (async () => {
      try {
        const level = await Battery.getBatteryLevelAsync();
        const bState = await Battery.getBatteryStateAsync();
        const isCharging =
          bState === Battery.BatteryState.CHARGING || bState === Battery.BatteryState.FULL;
        updateState({ battery: { level: Math.round(level * 100), isCharging } });
        updateServices({ batteryMonitor: true });

        levelSub = Battery.addBatteryLevelListener(({ batteryLevel }) => {
          const lvl = Math.round(batteryLevel * 100);
          setState((prev) => ({ ...prev, battery: { ...prev.battery, level: lvl } }));

          // Battery low alert
          if (lvl <= BATTERY_LOW_THRESHOLD && !lastBatteryAlertRef.current) {
            lastBatteryAlertRef.current = true;
            const db = getDB();
            const did = deviceIdRef.current;
            if (db && did) {
              push(ref(db, `devices/${did}/alerts`), {
                type: 'battery_low',
                message: `Battery at ${lvl}% — please charge the device`,
                timestamp: new Date().toISOString(),
                read: false,
              }).catch(() => {});
            }
          } else if (lvl > BATTERY_LOW_THRESHOLD + 5) {
            lastBatteryAlertRef.current = false; // reset when charged back up
          }
        });
      } catch {
        // Battery API unavailable (web/simulator)
      }
    })();

    return () => levelSub?.remove();
  }, []);

  // ── Network monitoring ─────────────────────────────────────────────────
  useEffect(() => {
    const poll = async () => {
      try {
        const s = await Network.getNetworkStateAsync();
        const connected = s.isConnected ?? false;
        const type = normalizeNetworkType(s.type ?? 'unknown');
        setState((prev) => {
          // Alert on connectivity change
          if (prevNetworkRef.current !== null && prevNetworkRef.current !== connected) {
            const db = getDB();
            const did = deviceIdRef.current;
            if (db && did) {
              push(ref(db, `devices/${did}/alerts`), {
                type: connected ? 'network_restored' : 'network_lost',
                message: connected ? 'Internet connection restored' : 'Internet connection lost',
                timestamp: new Date().toISOString(),
                read: false,
              }).catch(() => {});
            }
          }
          prevNetworkRef.current = connected;
          return { ...prev, network: { type, isConnected: connected }, isOnline: connected };
        });
      } catch {}
    };

    poll();
    const interval = setInterval(poll, 15_000);
    return () => clearInterval(interval);
  }, []);

  // ── Location tracking ──────────────────────────────────────────────────
  useEffect(() => {
    if (Platform.OS === 'web') return;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        locationSubRef.current = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 30_000, distanceInterval: 10 },
          (loc) => {
            const gps: GpsPoint = {
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              accuracy: loc.coords.accuracy ?? 0,
              speed: Math.max(0, loc.coords.speed ?? 0),
              timestamp: new Date(loc.timestamp),
            };

            setState((prev) => {
              // Geofence check
              const fence = geofenceRef.current;
              let geofenceStatus: 'inside' | 'outside' | 'unknown' = 'unknown';
              if (fence?.active) {
                const dist = haversineMetres(gps.lat, gps.lng, fence.lat, fence.lng);
                const wasOutside = prev.geofenceStatus === 'outside';
                const nowOutside = dist > fence.radius;
                geofenceStatus = nowOutside ? 'outside' : 'inside';

                // Alert on geofence exit
                if (nowOutside && !wasOutside) {
                  const db = getDB();
                  const did = deviceIdRef.current;
                  if (db && did) {
                    push(ref(db, `devices/${did}/alerts`), {
                      type: 'geofence_exit',
                      message: `Left "${fence.name}" safe zone`,
                      timestamp: new Date().toISOString(),
                      read: false,
                    }).catch(() => {});
                  }
                } else if (!nowOutside && wasOutside) {
                  const db = getDB();
                  const did = deviceIdRef.current;
                  if (db && did) {
                    push(ref(db, `devices/${did}/alerts`), {
                      type: 'geofence_enter',
                      message: `Returned to "${fence.name}" safe zone`,
                      timestamp: new Date().toISOString(),
                      read: false,
                    }).catch(() => {});
                  }
                }
              }
              return { ...prev, gps, geofenceStatus };
            });

            // Push to Firebase GPS history (throttled to 1/minute)
            const now = Date.now();
            if (now - lastGpsPushRef.current >= GPS_HISTORY_THROTTLE_MS) {
              lastGpsPushRef.current = now;
              const db = getDB();
              const did = deviceIdRef.current;
              if (db && did) {
                push(ref(db, `devices/${did}/gpsHistory`), {
                  lat: gps.lat,
                  lng: gps.lng,
                  accuracy: gps.accuracy,
                  speed: gps.speed,
                  timestamp: gps.timestamp.toISOString(),
                }).catch(() => {});
              }
            }
          }
        );
        updateServices({ locationTracking: true });
      } catch {
        updateServices({ locationTracking: false });
      }
    })();
    return () => locationSubRef.current?.remove();
  }, []);

  // ── Camera & media permissions ─────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const [camPerm, mediaPerm] = await Promise.all([
        ImagePicker.getCameraPermissionsAsync(),
        MediaLibrary.getPermissionsAsync(),
      ]);
      updateServices({
        cameraAccess: camPerm.status === 'granted',
        mediaAccess: mediaPerm.status === 'granted',
      });
    })();
  }, []);

  // ── Command executor ref (prevents stale closures) ─────────────────────
  const executeCommandRef = useRef<(type: string, payload: string) => Promise<void>>(async () => {});

  // ── Firebase: commands, banner, geofence ──────────────────────────────
  useEffect(() => {
    const db = getDB();
    const deviceId = state.deviceId;
    if (!db || !deviceId) {
      updateState({ isFirebaseLive: false });
      updateServices({ firebaseSync: false, commandListener: false });
      return;
    }

    updateState({ isFirebaseLive: true });
    updateServices({ commandListener: true, firebaseSync: true });

    // Commands listener
    const cmdRef = ref(db, `devices/${deviceId}/commands`);
    onValue(cmdRef, async (snap) => {
      const cmds = snap.val();
      if (!cmds) return;
      for (const [key, data] of Object.entries(cmds as Record<string, any>)) {
        if (data.processed) continue;
        await executeCommandRef.current(data.type, data.payload ?? '');
        set(ref(db, `devices/${deviceId}/commands/${key}/processed`), true).catch(() => {});
        setState((prev) => ({ ...prev, commandsProcessed: prev.commandsProcessed + 1 }));
      }
    });

    // Banner listener
    const bannerRef = ref(db, `devices/${deviceId}/bannerMessage`);
    onValue(bannerRef, (snap) => {
      const data = snap.val();
      if (data?.active && data?.text) {
        setState((prev) => ({ ...prev, bannerMessage: data.text, bannerVisible: true }));
      }
    });

    // Geofence listener (parent sets via Location tab)
    const fenceRef = ref(db, `devices/${deviceId}/geofence`);
    onValue(fenceRef, (snap) => {
      const data = snap.val();
      if (data) updateState({ geofence: data as Geofence });
    });

    return () => {
      off(cmdRef);
      off(bannerRef);
      off(fenceRef);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.deviceId, state.isOnline]);

  // ── Periodic status push (writes to device ROOT via update) ───────────
  useEffect(() => {
    const pushStatus = async () => {
      const db = getDB();
      const did = deviceIdRef.current;
      if (!db || !did) return;
      try {
        // Read latest state directly from setState callback to avoid stale closure
        setState((prev) => {
          const payload: Record<string, any> = {
            battery: prev.battery.level,
            isCharging: prev.battery.isCharging,
            network: prev.network.type,
            isOnline: prev.isOnline,
            isLocked: prev.isLocked,
            isSirenActive: prev.isSirenActive,
            lastSeen: serverTimestamp(),
            name: prev.deviceName,
          };
          if (prev.gps) {
            payload.gps = {
              lat: prev.gps.lat,
              lng: prev.gps.lng,
              accuracy: prev.gps.accuracy,
              speed: prev.gps.speed,
              timestamp: prev.gps.timestamp.toISOString(),
            };
          }
          // Fire-and-forget using update() — does NOT wipe commands/bannerMessage/etc.
          update(ref(db, `devices/${did}`), payload).catch(() => {});
          return { ...prev, lastSyncAt: new Date() };
        });
      } catch {}
    };

    if (state.deviceId) {
      pushStatus();
      syncIntervalRef.current = setInterval(pushStatus, SYNC_INTERVAL_MS);
    }
    return () => { if (syncIntervalRef.current) clearInterval(syncIntervalRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.deviceId]);

  // ── Command implementation ─────────────────────────────────────────────
  const capturePhoto = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Camera Permission', 'Camera access is required to take photos.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.2,
      base64: true,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const dataUri = `data:image/jpeg;base64,${asset.base64}`;

    setState((prev) => ({
      ...prev,
      capturedPhotos: [dataUri, ...prev.capturedPhotos].slice(0, 20),
      serviceStatuses: { ...prev.serviceStatuses, cameraAccess: true },
    }));

    // Upload thumbnail to Firebase
    const db = getDB();
    const did = deviceIdRef.current;
    if (db && did && asset.base64) {
      push(ref(db, `devices/${did}/photos`), {
        thumbnail: dataUri,
        timestamp: new Date().toISOString(),
      }).catch(() => {});
    }
  }, []);

  const executeCommand = useCallback(async (type: string, payload: string) => {
    switch (type) {
      case 'LOCK':
        updateState({ isLocked: true });
        break;
      case 'UNLOCK':
        updateState({ isLocked: false });
        break;
      case 'SIREN_ON':
        updateState({ isSirenActive: true });
        if (Platform.OS !== 'web') {
          Vibration.vibrate(VIBRATION_SIREN, true);
          sirenRef.current = setInterval(() => Vibration.vibrate(VIBRATION_SIREN), 3000);
        }
        break;
      case 'SIREN_OFF':
        updateState({ isSirenActive: false });
        Vibration.cancel();
        if (sirenRef.current) { clearInterval(sirenRef.current); sirenRef.current = null; }
        break;
      case 'BANNER':
        if (payload) updateState({ bannerMessage: payload, bannerVisible: true });
        break;
      case 'PHOTO':
        await capturePhoto();
        break;
      case 'GALLERY': {
        if (Platform.OS === 'web') break;
        const perm = await MediaLibrary.requestPermissionsAsync();
        if (perm.status !== 'granted') break;
        updateServices({ mediaAccess: true });
        // Fetch last 5 photos and upload thumbnails
        const assets = await MediaLibrary.getAssetsAsync({
          mediaType: 'photo',
          first: 5,
          sortBy: [[MediaLibrary.SortBy.creationTime, false]],
        });
        const db = getDB();
        const did = deviceIdRef.current;
        if (!db || !did) break;
        for (const asset of assets.assets) {
          try {
            const info = await MediaLibrary.getAssetInfoAsync(asset);
            if (info.localUri) {
              push(ref(db, `devices/${did}/photos`), {
                thumbnail: info.localUri,
                timestamp: new Date(asset.creationTime).toISOString(),
              }).catch(() => {});
            }
          } catch {}
        }
        break;
      }
      case 'SCREENSHOT':
        Alert.alert('Screenshot Requested', 'Native: MediaProjection API required.');
        break;
      case 'REFRESH':
        break;
    }
  }, [capturePhoto, updateState, updateServices]);

  // Keep executeCommand ref current
  useEffect(() => { executeCommandRef.current = executeCommand; }, [executeCommand]);

  // ── Cleanup ────────────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (sirenRef.current) clearInterval(sirenRef.current);
      Vibration.cancel();
    };
  }, []);

  // ── Permission setup helper ────────────────────────────────────────────
  const requestAllPermissions = useCallback(async () => {
    // 1. Location
    const locPerm = await Location.requestForegroundPermissionsAsync();
    updateServices({ locationTracking: locPerm.status === 'granted' });

    // 2. Camera
    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    updateServices({ cameraAccess: camPerm.status === 'granted' });

    // 3. Media library
    const mediaPerm = await MediaLibrary.requestPermissionsAsync();
    updateServices({ mediaAccess: mediaPerm.status === 'granted' });
  }, [updateServices]);

  // ── Public API ─────────────────────────────────────────────────────────
  const setDeviceId = useCallback(async (id: string) => {
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
    updateState({ deviceId: id, isPaired: true });
  }, [updateState]);

  const setDeviceName = useCallback(async (name: string) => {
    await AsyncStorage.setItem(DEVICE_NAME_KEY, name);
    updateState({ deviceName: name });
  }, [updateState]);

  const dismissBanner = useCallback(() => {
    updateState({ bannerVisible: false });
    const db = getDB();
    const did = deviceIdRef.current;
    if (db && did) {
      set(ref(db, `devices/${did}/bannerMessage/active`), false).catch(() => {});
    }
  }, [updateState]);

  const dismissLock = useCallback(() => updateState({ isLocked: false }), [updateState]);

  return (
    <AgentContext.Provider
      value={{ state, setDeviceId, setDeviceName, dismissBanner, dismissLock, capturePhoto, requestAllPermissions }}
    >
      {children}
    </AgentContext.Provider>
  );
}

export function useAgent() {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error('useAgent must be inside AgentProvider');
  return ctx;
}
