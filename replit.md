# SafeGuard — Parental Control & Monitoring App

A two-part cross-platform parental control system for **Android** built with Expo and Firebase Realtime Database.

## Project Overview

| Artifact | Purpose | Path |
|---|---|---|
| **SafeGuard Parent** | Parent control center (dashboard, GPS map, remote commands, app limits) | `artifacts/parent-app/` |
| **SafeGuard Agent** | Child device stealth monitoring agent | `artifacts/child-app/` |
| **API Server** | Existing workspace API (not used by SafeGuard) | `artifacts/api-server/` |

## Architecture

```
Parent App (Expo)  ←──── Firebase Realtime DB ────→  Child App (Expo)
                         devices/<deviceId>/
                           status/         (child pushes every 30s)
                           commands/       (parent writes, child executes)
                           bannerMessage/  (parent writes, child shows)
                           gpsHistory/     (child pushes on location change)
```

Both apps run fully in **demo mode** when Firebase is not configured — they use simulated data for all features.

## Firebase Setup

Create a Firebase project at [firebase.google.com](https://firebase.google.com) and enable:
- **Realtime Database** (start in test mode, add rules before production)
- **Authentication** (optional — email/password for parent)

Set these secrets in Replit (Settings → Secrets) for **both apps**:

| Secret | Value |
|---|---|
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Your Firebase API key |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | `<project>.firebaseapp.com` |
| `EXPO_PUBLIC_FIREBASE_DATABASE_URL` | `https://<project>-default-rtdb.firebaseio.com` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Your project ID |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | `<project>.appspot.com` |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Sender ID from Firebase console |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | App ID from Firebase console |

### Recommended Firebase Realtime Database Rules

```json
{
  "rules": {
    "devices": {
      "$deviceId": {
        ".read": "auth != null",
        ".write": "auth != null"
      }
    }
  }
}
```

## Parent App Features

- **Dashboard** — Live status grid (battery, GPS, network, lock state), real-time alert log
- **Location** — Full-screen MapView with GPS history trail and geofence editor
- **Controls** — Remote lock/unlock, siren on/off, screenshot request, live banner sender, offline SMS command panel
- **Apps** — Per-app blocking and daily time limits (synced to child via Firebase)
- **Activity** — Command log, GPS history timeline, screenshot gallery

## Child App Features (Demo — Expo Go compatible)

- **Status screen** — Real-time service status, battery/network/GPS indicators
- **Setup screen** — Location permissions, device pairing, native feature instructions
- **Pairing screen** — Device ID display for parent app pairing

### Command Execution (Demo mode)
| Command | Demo behavior | Native behavior |
|---|---|---|
| `LOCK` | Full-screen Modal overlay | `DevicePolicyManager.lockNow()` |
| `UNLOCK` | Dismiss lock Modal | Dismiss / biometric |
| `SIREN_ON` | Vibration pattern loop | `AudioManager` bypass silent mode |
| `SIREN_OFF` | Cancel vibration | Stop audio |
| `BANNER` | Slide-up Modal | `WindowManager TYPE_APPLICATION_OVERLAY` |
| `SCREENSHOT` | Alert dialog | `MediaProjection` API |

## Offline SMS Commands

SMS commands work when the child device has no internet. Format:
```
SGC:1:<TYPE>:<TIMESTAMP>:<PAYLOAD>:<CHECKSUM>
```
Commands are XOR-encrypted with a shared key and Base64-encoded.

Parent App (Controls tab → "Offline SMS" section) generates ready-to-send SMS messages.

Child App receives them via `SmsCommandReceiver` (native Android only — see `native/android/SmsCommandReceiver.java`).

## Native Android Features (Bare React Native Required)

The following features require ejecting from Expo and building a native APK:

| Feature | Implementation |
|---|---|
| **Device Administrator** (remote lock, uninstall block) | `native/android/DeviceAdminReceiver.java` |
| **Accessibility Service** (app blocker) | `native/android/GuardAccessibilityService.java` |
| **SMS Guard** (offline commands) | `native/android/SmsCommandReceiver.java` |
| **System Overlay** (real banner over any app) | `native/android/OverlayModule.java` |
| **Stealth Mode** (`excludeFromRecents`) | Add `android:excludeFromRecents="true"` to Activity in `AndroidManifest.xml` |

### Ejecting to Bare React Native

```bash
npx expo eject
# or
npx expo prebuild
```

After ejecting, copy the Java files from `artifacts/child-app/native/android/` into your Android module and follow the instructions in each file.

## Google Maps API Key (Parent App — Production)

`react-native-maps` works without an API key in Expo Go. For a production APK, add your Google Maps API key:

```json
// app.json → expo.android
{
  "config": {
    "googleMaps": {
      "apiKey": "YOUR_GOOGLE_MAPS_API_KEY"
    }
  }
}
```

## Development

```bash
# Start Parent App
pnpm --filter @workspace/parent-app run dev

# Start Child App  
pnpm --filter @workspace/child-app run dev

# Start API Server
pnpm --filter @workspace/api-server run dev
```

Scan the QR code from Expo Go (Android) to test on a physical device.

## User Preferences

- Android-only target platform
- Firebase as the BaaS (no custom backend server)
- Demo mode when Firebase is not configured (realistic mock data)
- Dark navy / electric blue security theme across both apps
- Native Android features documented as Java stubs for bare React Native integration
