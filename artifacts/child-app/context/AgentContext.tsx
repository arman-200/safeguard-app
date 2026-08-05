/**
 * AgentContext — Heart of the Child device agent.
 *
 * Responsibilities:
 * 1. Device ID management (AsyncStorage pairing)
 * 2. GPS tracking (expo-location, foreground — background needs dev build)
 * 3. Battery & network monitoring
 * 4. Firebase status reporting (push status every 30s)
 * 5. Firebase command listener (real-time commands from parent)
 * 6. Command execution: LOCK, UNLOCK, SIREN_ON/OFF, BANNER, SCREENSHOT, REFRESH
 * 7. Offline command queue (process on reconnect)
 *
 * Native features (require bare React Native build):
 * - LOCK: Uses Device Administrator API to lock device screen
 * - SIREN: Uses AudioManager to bypass silent mode
 * - BANNER: Uses WindowManager TYPE_APPLICATION_OVERLAY for true system overlay
 * - SMS commands: Processed by SmsCommandReceiver BroadcastReceiver
 * - App blocking: Uses AccessibilityService to detect & close blocked apps
 * - Stealth: android:excludeFromRecents="true" in AndroidManifest
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Alert, Vibration, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Battery from 'expo-battery';
import * as Network from 'expo-network';
import { getDB, isFirebaseConfigured, ref, onValue, set, push, serverTimestamp, off } from '@/lib/firebase';

// ── Types ──────────────────────────────────────────────────────────────────

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number;
  timestamp: Date;
}

export interface ServiceStatuses {
  locationTracking: boolean;
  batteryMonitor: boolean;
  commandListener: boolean;
  firebaseSync: boolean;
  deviceAdmin: boolean;       // Native-only: Device Administrator
  accessibilityService: boolean; // Native-only: Accessibility Service
  smsGuard: boolean;           // Native-only: SMS Receiver
  overlayPermission: boolean;  // Native-only: Draw Over Apps
  stealthMode: boolean;        // Native-only: excludeFromRecents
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
  isLocked: boolean;
  isSirenActive: boolean;
  bannerMessage: string | null;
  bannerVisible: boolean;
  serviceStatuses: ServiceStatuses;
  lastSyncAt: Date | null;
  commandsProcessed: number;
}

interface AgentContextValue {
  state: AgentState;
  setDeviceId: (id: string) => Promise<void>;
  setDeviceName: (name: string) => Promise<void>;
  dismissBanner: () => void;
  dismissLock: () => void; // demo only — real lock uses Device Admin
}

// ── Constants ──────────────────────────────────────────────────────────────

const DEVICE_ID_KEY = '@safeguard/agent/deviceId';
const DEVICE_NAME_KEY = '@safeguard/agent/deviceName';
const SYNC_INTERVAL_MS = 30000; // 30 seconds
const VIBRATION_SIREN = [0, 300, 200, 300, 200, 300]; // pattern

// ── Context ────────────────────────────────────────────────────────────────

const AgentContext = createContext<AgentContextValue | null>(null);

const DEFAULT_STATE: AgentState = {
  deviceId: '',
  deviceName: 'Child Device',
  isPaired: false,
  isOnline: false,
  isFirebaseLive: false,
  battery: { level: 0, isCharging: false },
  network: { type: 'unknown', isConnected: false },
  gps: null,
  isLocked: false,
  isSirenActive: false,
  bannerMessage: null,
  bannerVisible: false,
  serviceStatuses: {
    locationTracking: false,
    batteryMonitor: false,
    commandListener: false,
    firebaseSync: false,
    deviceAdmin: false,
    accessibilityService: false,
    smsGuard: false,
    overlayPermission: false,
    stealthMode: false,
  },
  lastSyncAt: null,
  commandsProcessed: 0,
};

export function AgentProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AgentState>(DEFAULT_STATE);
  const sirenRef = useRef<NodeJS.Timeout | null>(null);
  const syncIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const locationSubRef = useRef<Location.LocationSubscription | null>(null);
  const firebaseUnsubRef = useRef<(() => void) | null>(null);

  const updateState = useCallback((updates: Partial<AgentState>) => {
    setState((prev) => ({ ...prev, ...updates }));
  }, []);

  const updateServices = useCallback((updates: Partial<ServiceStatuses>) => {
    setState((prev) => ({
      ...prev,
      serviceStatuses: { ...prev.serviceStatuses, ...updates },
    }));
  }, []);

  // ── Load persisted IDs ─────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const [storedId, storedName] = await Promise.all([
        AsyncStorage.getItem(DEVICE_ID_KEY),
        AsyncStorage.getItem(DEVICE_NAME_KEY),
      ]);
      if (storedId) {
        updateState({
          deviceId: storedId,
          deviceName: storedName ?? 'Child Device',
          isPaired: true,
        });
      }
    })();
  }, []);

  // ── Battery monitoring ─────────────────────────────────────────────────
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let sub: Battery.BatteryLevelUpdateSubscription | null = null;
    let chargeSub: Battery.PowerModeChangeListener | null = null;

    (async () => {
      try {
        const level = await Battery.getBatteryLevelAsync();
        const state = await Battery.getBatteryStateAsync();
        updateState({
          battery: {
            level: Math.round(level * 100),
            isCharging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
          },
        });
        updateServices({ batteryMonitor: true });

        sub = Battery.addBatteryLevelListener(({ batteryLevel }) => {
          setState((prev) => ({
            ...prev,
            battery: { ...prev.battery, level: Math.round(batteryLevel * 100) },
          }));
        });
        chargeSub = Battery.addLowPowerModeListener(() => {});
      } catch {
        // Battery not available in web/simulator
      }
    })();

    return () => {
      sub?.remove();
      chargeSub?.remove();
    };
  }, []);

  // ── Network monitoring ─────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const state = await Network.getNetworkStateAsync();
        updateState({
          network: {
            type: state.type ?? 'unknown',
            isConnected: state.isConnected ?? false,
          },
          isOnline: state.isConnected ?? false,
        });
      } catch {}
    })();

    const interval = setInterval(async () => {
      try {
        const s = await Network.getNetworkStateAsync();
        updateState({
          network: { type: s.type ?? 'unknown', isConnected: s.isConnected ?? false },
          isOnline: s.isConnected ?? false,
        });
      } catch {}
    }, 15000);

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
          { accuracy: Location.Accuracy.High, timeInterval: 30000, distanceInterval: 10 },
          (loc) => {
            const gps: GpsPoint = {
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              accuracy: loc.coords.accuracy ?? 0,
              speed: loc.coords.speed ?? 0,
              timestamp: new Date(loc.timestamp),
            };
            setState((prev) => ({ ...prev, gps }));
          }
        );
        updateServices({ locationTracking: true });
      } catch {
        updateServices({ locationTracking: false });
      }
    })();

    return () => locationSubRef.current?.remove();
  }, []);

  // ── Firebase sync & command listener ──────────────────────────────────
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

    // Listen for incoming commands
    const cmdRef = ref(db, `devices/${deviceId}/commands`);
    const unsubCmd = onValue(cmdRef, async (snap) => {
      const cmds = snap.val();
      if (!cmds) return;
      for (const [key, cmdData] of Object.entries(cmds as Record<string, any>)) {
        if (cmdData.processed) continue;
        await executeCommand(cmdData.type, cmdData.payload ?? '');
        // Mark processed
        await set(ref(db, `devices/${deviceId}/commands/${key}/processed`), true);
        setState((prev) => ({ ...prev, commandsProcessed: prev.commandsProcessed + 1 }));
      }
    });

    // Listen for banner messages
    const bannerRef = ref(db, `devices/${deviceId}/bannerMessage`);
    const unsubBanner = onValue(bannerRef, (snap) => {
      const data = snap.val();
      if (data?.active && data?.text) {
        setState((prev) => ({ ...prev, bannerMessage: data.text, bannerVisible: true }));
      }
    });

    firebaseUnsubRef.current = () => {
      off(cmdRef);
      off(bannerRef);
    };

    return () => firebaseUnsubRef.current?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.deviceId, state.isOnline]);

  // ── Periodic status push ───────────────────────────────────────────────
  useEffect(() => {
    const pushStatus = async () => {
      const db = getDB();
      if (!db || !state.deviceId) return;
      try {
        await set(ref(db, `devices/${state.deviceId}/status`), {
          battery: state.battery.level,
          isCharging: state.battery.isCharging,
          network: state.network.type,
          isOnline: true,
          isLocked: state.isLocked,
          isSirenActive: state.isSirenActive,
          gps: state.gps
            ? {
                lat: state.gps.lat,
                lng: state.gps.lng,
                accuracy: state.gps.accuracy,
                speed: state.gps.speed,
                timestamp: state.gps.timestamp.toISOString(),
              }
            : null,
          lastSeen: serverTimestamp(),
          name: state.deviceName,
        });
        updateState({ lastSyncAt: new Date() });
      } catch {}
    };

    if (state.deviceId) {
      pushStatus();
      syncIntervalRef.current = setInterval(pushStatus, SYNC_INTERVAL_MS);
    }
    return () => { if (syncIntervalRef.current) clearInterval(syncIntervalRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.deviceId, state.battery, state.gps, state.network, state.isLocked, state.isSirenActive]);

  // ── Command executor ───────────────────────────────────────────────────
  const executeCommand = useCallback(async (type: string, payload: string) => {
    switch (type) {
      case 'LOCK':
        // Demo: show full-screen lock overlay
        // Native: DevicePolicyManager.lockNow()
        updateState({ isLocked: true });
        break;

      case 'UNLOCK':
        updateState({ isLocked: false });
        break;

      case 'SIREN_ON':
        // Demo: vibration pattern (native would use AudioManager to bypass silent)
        updateState({ isSirenActive: true });
        if (Platform.OS !== 'web') {
          Vibration.vibrate(VIBRATION_SIREN, true);
        }
        // Auto-start siren loop
        if (sirenRef.current) clearInterval(sirenRef.current);
        sirenRef.current = setInterval(() => {
          if (Platform.OS !== 'web') Vibration.vibrate(VIBRATION_SIREN);
        }, 3000);
        break;

      case 'SIREN_OFF':
        updateState({ isSirenActive: false });
        Vibration.cancel();
        if (sirenRef.current) { clearInterval(sirenRef.current); sirenRef.current = null; }
        break;

      case 'BANNER':
        // Demo: show banner modal (native: WindowManager TYPE_APPLICATION_OVERLAY)
        if (payload) {
          updateState({ bannerMessage: payload, bannerVisible: true });
        }
        break;

      case 'SCREENSHOT':
        // Demo: show alert (native: MediaProjection API)
        Alert.alert('Screenshot Requested', 'Native implementation uses MediaProjection API');
        break;

      case 'REFRESH':
        // Force a status sync — handled by next sync cycle
        break;

      default:
        break;
    }
  }, [updateState]);

  // ── Cleanup siren on unmount ───────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (sirenRef.current) clearInterval(sirenRef.current);
      Vibration.cancel();
    };
  }, []);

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
    if (db && state.deviceId) {
      set(ref(db, `devices/${state.deviceId}/bannerMessage/active`), false).catch(() => {});
    }
  }, [state.deviceId, updateState]);

  const dismissLock = useCallback(() => {
    // Demo only — real Device Admin lock cannot be dismissed from UI
    updateState({ isLocked: false });
  }, [updateState]);

  return (
    <AgentContext.Provider value={{ state, setDeviceId, setDeviceName, dismissBanner, dismissLock }}>
      {children}
    </AgentContext.Provider>
  );
}

export function useAgent() {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error('useAgent must be inside AgentProvider');
  return ctx;
}
