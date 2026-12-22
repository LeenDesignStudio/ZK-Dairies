# ZK Rider app: build plan for Cursor

React Native + Expo, developed and tested in Expo Go, matching the Figma rider screens R1–R18.

- **Figma:** https://www.figma.com/design/syjFVE2yh75qVeBZpaxCUD
  - Section `14:2`: Rider app · Shift and route (R1–R5)
  - Section `14:327`: Rider app · Delivery outcomes and cash (R6–R9)
  - Section `44:2`: Rider app · Permissions, summary, proof and sync (R10–R18)
- **Read first:**
  - `docs/design/DESIGN_SPEC.md`
  - `.cursor/rules/design-fidelity.mdc`
  - `.cursor/rules/rider-app.mdc` (rules below)
- **Backend:** the existing NestJS API rider routes (sign-in, device approval, shift, route, load, proof, miss, cash, location, issues). Do not change API behaviour without listing it under Questions.

---

## 0. Version rules (read before anything)

- **Use the newest Expo SDK that the store version of Expo Go runs.**
  - Today that is **SDK 58** (React Native 0.88).
  - SDK 59 is in beta. Stable is planned for early January, and Expo Go in the stores updates then.
  - Before starting, check https://expo.dev/changelog and the Expo Go app (Settings → supported SDK). If SDK 59 stable is out and Expo Go supports it, use 59.
- **Install every Expo or React Native package with `npx expo install <pkg>`, never plain `pnpm add`,** so versions match the SDK. After each step, `npx expo-doctor` must report no issues.
- **New Architecture only** (the default). No legacy-architecture libraries.
- **Only use libraries that run in Expo Go** (they show "Included in Expo Go" in the Expo docs) for everything you test in Expo Go. Two features don't work in Expo Go and are built behind a flag so the rest of the app still runs there:
  1. **Background location** (Android foreground service while the shift is open). Use foreground location in Expo Go. Background location runs only in a development build.
  2. **Remote push notifications.** Expo Go doesn't support them (SDK 53+). Use in-app and local notifications in Expo Go, and push in the development build.
  - Wrap both with `isExpoGo = Constants.executionEnvironment === 'storeClient'`.

## 1. Stack

| Need | Use |
|---|---|
| Navigation | Expo Router (file-based), tabs: Route, Load, Cash, Shift |
| Server data | `@tanstack/react-query` with a typed API client generated from `docs/openapi.json` |
| Local state | `zustand` |
| Validation | `zod` (shared schemas from `packages/shared` where they exist) |
| Tokens | `expo-secure-store` |
| Offline queue | `expo-sqlite` (queue of pending actions) and `@react-native-community/netinfo` |
| Location | `expo-location` (foreground in Expo Go); `expo-task-manager` + background updates in the dev build |
| Proof photo | `expo-camera` (CameraView), compress with `expo-image-manipulator` |
| Signature | `react-native-signature-canvas` (uses `react-native-webview`, included in Expo Go) |
| Maps and calls | `expo-linking` to open Google Maps with the stop's coordinates and `tel:` for the masked number |
| Fonts | `@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/inter`, `expo-font`, `expo-splash-screen` |
| Icons | `lucide-react-native` + `react-native-svg` (outline, 2 px stroke) |
| Language | `expo-localization` + `packages/i18n` (English and Urdu), `I18nManager` for right-to-left |
| Device info | `expo-device`, `expo-application` (for device approval) |
| Haptics | `expo-haptics` on success and error |
| Testing | `jest-expo`, `@testing-library/react-native`, and Maestro flows for the dev build |

## 2. Folder layout (`apps/rider`)

```
app/
  _layout.tsx               fonts, providers, i18n, offline sync
  (auth)/sign-in.tsx        R1
  (auth)/code.tsx
  (auth)/device-pending.tsx
  location-notice.tsx       R10
  (tabs)/_layout.tsx        tab bar: Route, Load, Cash, Shift
  (tabs)/route/index.tsx    R4
  (tabs)/route/[stopId].tsx R5 at the door
  (tabs)/route/[stopId]/map.tsx        R12
  (tabs)/route/[stopId]/photo.tsx      R13
  (tabs)/route/[stopId]/signature.tsx  R14
  (tabs)/route/[stopId]/code.tsx       R6
  (tabs)/route/[stopId]/missed.tsx     R7
  (tabs)/load.tsx           R3
  (tabs)/cash/index.tsx     R8
  (tabs)/cash/receipt.tsx   R18
  (tabs)/shift/index.tsx    R11 summary + R2 start shift
  (tabs)/shift/end.tsx      R9
  (tabs)/shift/issue.tsx    R15
  (tabs)/shift/profile.tsx  R17
  sync.tsx                  R16
src/
  api/        client, query hooks
  ui/         Button, Input, Badge, Card, ListRow, Tile, Banner, Sheet, AppBar, TabBar, Toggle, RadioCard, Stepper, Avatar, LogoTile, EmptyState
  theme/      tokens.ts (exact DESIGN_SPEC colours), type.ts, spacing.ts
  offline/    queue.ts (sqlite), sync.ts
  location/   foreground.ts, background.ts (dev build only)
  i18n/
```

## 3. Steps

Do one step at a time. Each step ends with `pnpm lint && pnpm typecheck && pnpm test` green, `npx expo-doctor` clean, the app opening in **Expo Go** on an Android phone, and a side-by-side screenshot against the Figma frame for every screen in that step, recorded in `docs/DESIGN_QA.md`.

### Step R0: upgrade and clean
- Upgrade `apps/rider` to the latest Expo SDK (see section 0) with `npx expo install expo@latest`, then `npx expo install --fix`. Remove anything that doesn't support the New Architecture.
- Set up Expo Router, `app.config.ts` (name "ZK Rider", package `pk.zkpremier.rider`, scheme `zkrider`, the green splash and icon from the logo, Android permissions for location, camera and foreground service).
- Add `eas.json` with `development` (dev client), `preview` (APK) and `production` (AAB) profiles.
- **Done when:** `npx expo start` opens a blank green-themed app in Expo Go with no warnings, and `expo-doctor` passes.

### Step R1: theme and UI kit
- `theme/tokens.ts` holds exactly the DESIGN_SPEC colours. Load the fonts and build every component in `src/ui` to the spec (sizes, radius, padding, states).
- Add a hidden `/kit` screen that shows every component and state.
- **Done when:** `/kit` matches the Figma Foundations frame (`17:99`) for the mobile components. No colour outside the tokens appears anywhere (grep check).

### Step R2: sign in, device approval, location notice (R1, R10)
- Phone → 6-digit code → secure-store tokens → `device-pending` until dispatch approves (poll every 15 s, with a pull-to-refresh).
- R10 location notice comes **before** the system permission prompt, with the exact Figma copy. "Not now" keeps the rider signed in but blocks starting a shift.
- **Done when:** sign-in works against the API, a new device waits for approval, and R1/R10 match Figma.

### Step R3: start shift and load-out (R2, R3)
- Start shift asks for foreground location, then starts location pings about every 45 s while the shift is open (no ping closer than 30 s). In the dev build, background location uses a foreground-service notification "ZK Rider: shift open".
- Load-out checklist per product against the manifest. Confirm load; a short load opens R15 with "Short stock" preselected.
- **Done when:** a shift opens and closes on the API, pings arrive, and the load must be confirmed before any stop can be delivered.

### Step R4: route and stop (R4, R5, R12)
- Stops in order with progress, counts and a "next stop" card. A stop shows customer, address, instructions and quantity.
- R12 opens Google Maps directions with the stop coordinates. Call uses the masked number from the API through `tel:`.
- **Done when:** the route matches R4 and R5, navigation and calling open the right apps, and R12 matches Figma.

### Step R5: proof and outcomes (R6, R13, R14, R7)
- Proof options: photo (expo-camera, compressed to under 300 KB), signature, or the customer code.
- Missed reasons: nobody home, refused, wrong address, gate closed, other. Failed stops can be retried.
- Every action goes through the offline queue first, then syncs.
- **Done when:** each proof type completes a delivery on the API, and each screen matches its frame.

### Step R6: cash (R8, R18)
- Record cash for a stop. "Add to wallet" credits once (idempotency key) and shows the R18 receipt. A running cash total appears on the Cash tab.
- **Done when:** cash appears in the day's collection on the dashboard, and the wallet is credited once even if the button is tapped twice.

### Step R7: shift summary, end shift, issue, profile (R11, R9, R15, R17)
- R11 tiles: deliveries, missed, on time, rating, cash collected, handed over, route progress.
- R9 end shift: cash handover total and confirmation. Location stops.
- R15 issue or emergency goes to the API. The emergency button also offers to call dispatch.
- R17 profile shows the week chart, device and sign out.
- **Done when:** the numbers match the API, and the screens match their frames.

### Step R8: offline and sync (R16)
- SQLite queue with ordered actions, each with an idempotency key.
- A network or 5xx error stays in the queue and holds later actions. A 409 or 4xx error is dropped and shown to the rider.
- Shows an offline banner, the R16 list (Waiting / Sent) and "Try sending now".
- **Done when:** in airplane mode, deliver 3 stops, turn the network back on, and all 3 sync once in order.

### Step R9: Urdu and right to left
- Every string comes from `packages/i18n`. The Urdu layout mirrors right to left. Numbers and PKR amounts stay left to right.
- **Done when:** every screen works in Urdu and the tab order mirrors.

### Step R10: development build features
- `eas build --profile development --platform android`.
- Turn on background location (expo-task-manager) and push notifications (expo-notifications with FCM credentials) for this build only.
- Test both on a real Android phone.
- **Done when:** location keeps sending with the screen off during a shift and stops at end of shift, and a push from the API arrives.

### Step R11: QA and release
- Maestro flows (sign in, start shift, load, deliver with a photo, miss, cash to wallet, offline handover, end shift).
- Device matrix: one low-end Android (2–3 GB RAM) and one mid-range.
- `eas build --profile preview` (APK for UAT), then `production` (AAB) for Play Store, with the Play location disclosure text from R10.
- **Done when:** all flows pass, DESIGN_QA has every R1–R18 row as Match, and the UAT APK is shared.

## 4. Running it

```bash
pnpm install
pnpm --filter @zk/api dev               # API
# Rider app is the separate ZK-Rider project:
# cd ../ZK-Rider && npx expo start         # scan the QR with Expo Go (Android)
# API URL for the phone: set EXPO_PUBLIC_API_URL to the computer's LAN IP, not localhost
```

Expo Go must be the latest from the Play Store, and the project's SDK must match it.
