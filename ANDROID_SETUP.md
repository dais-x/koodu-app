# Koodu for Android

The existing SvelteKit application is packaged with Capacitor 8. Its web assets
are bundled inside the APK; a running Vite server is not required. The website
continues to build separately with `npm run build`.

## Build and open

Run these commands from the project root:

```sh
npm install
npm run android:apk
```

The debug APK is copied to `artifacts/koodu-debug.apk`. To open the native project:

```sh
npm run android:open
```

After changing the UI, run `npm run android:sync` before building or running from
Android Studio. This builds `build-native/` and copies it into the Android project.
The normal web build in `build/` is intentionally separate: Android uses a client
SPA entry point so the initial attendance redirect and internal routes can run
inside Capacitor.

## Toolchain

- Node.js 22.12 or later; Capacitor core/Android: 8.5.2; CLI: 8.6.3.
- Capacitor App plugin: 8.1.1.
- Android SDK platform 36, minimum Android API 24, target API 36.
- Android Gradle plugin 8.13.0; Gradle wrapper 9.1.0.
- JDK 21 recommended. The wrapper also supports Android Studio's bundled Java 25.
  The system Java 26 is too new for this wrapper.

`scripts/android-environment.mjs` finds an installed SDK and compatible JDK for
the command-line build. It uses project-local `.gradle-cache/` and
`.android-cache/` directories without changing global environment variables.
Set `ANDROID_HOME` and `KOODU_JAVA_HOME` if automatic discovery does not find your
SDK or JDK. For Android Studio, select its bundled JBR or JDK 21 under the project's
Gradle JDK setting. `android/local.properties` is generated locally and ignored.

On this computer, the build uses:

- SDK: `C:\Users\daisu\AppData\Local\Android\Sdk`
- Java: `C:\Users\daisu\.jdks\jbr-21.0.11`

Initial Gradle builds download dependencies from Gradle, Google and Maven. An
offline npm setting does not make a first native build entirely offline.

## Native integration

- App ID: `com.koodu.farm`; technical name: **Koodu**; Android launcher label:
  **കൂട്**. Confirm the app ID before a store release.
- The current `static/logo.png` is copied unchanged into native launcher/splash
  resources. Native XML controls its padding and forest green/pink branding is retained.
- Android system bar icons and their native background follow the app's light/dark
  preference. Native insets and safe-area CSS keep navigation clear of system bars.
- Android uses immersive fullscreen: status/navigation bars are hidden while the app is active.
  Edge swipes temporarily reveal Android controls. Fullscreen is reapplied on resume/focus
  and used for app-lock windows; cutout and keyboard insets remain handled.
- Android Back dismisses the open dialog first, then navigates history, or
  minimises the app at the root screen.
- Employee report printing uses the Android print service through the local
  `KooduPrint` plugin; browser printing still uses the browser's print dialog.
- Internet and Android biometric permissions are declared. No development server
  URL or cleartext networking is enabled in the packaged configuration.

## Mobile app lock

The Android app requires account sign-in on first use, then offers an
optional six-digit app passcode. Settings → App lock contains the passcode switch,
change-passcode action and biometric-unlock switch. These controls do not appear
on the website. An existing installation will sign in once after this feature is added.

When enabled, the native lock hides the WebView on backgrounding and requires
unlocking on return or a cold launch. The native lock cannot be dismissed with
Android Back; Back returns to the home screen. Current passcode confirmation is
required to change/disable the passcode or change biometric settings. Turning off
the passcode also turns off biometric unlock. Cancelling an action leaves it unchanged.

Passcode entry uses native, masked number fields, so passcodes never cross the
Capacitor JavaScript bridge or enter browser localStorage/logs. A random salt,
PBKDF2 verifier and Android Keystore HMAC key protect the stored credential.
Derivation runs off the UI thread. Five incorrect attempts trigger a 30-second
cooldown; further failures increase it up to five minutes. The cooldown survives
process restarts and uses Android's monotonic clock/boot count rather than the
user-adjustable wall clock. A reboot reapplies an outstanding failure penalty.

Biometrics use AndroidX Biometric 1.1.0 and an authentication-bound Android Keystore
AES-GCM key. Setup requires the app passcode and a successful system biometric
prompt; unlocking must decrypt the stored verification token after system
authentication. Only enrolled strong biometrics are accepted, including supported
fingerprint/face sensors. Missing hardware/enrollment and temporary unavailability
are explained in Settings. Cancellation or a failed scan never unlocks the app.
Changed enrollment/key invalidation falls back to the passcode and requires
enabling biometric unlock again. Biometric templates stay with Android.

App-lock preferences are excluded from cloud/device-transfer backups because
Keystore keys are device-bound. Protected app screens and passcode dialogs prevent
screenshots/recents previews. Native printing requires an unlocked foreground app.

The default sign-in now uses Supabase email/password authentication when configured.
The device lock is bound to that account; signing out clears its PIN/biometric setup.
A different account receives fresh setup. Android Auth sessions and pending mutation
requests use a separate AES-GCM Android Keystore storage plugin, excluded from backup
and device transfer. Native bridge logging is disabled. PINs never cross the bridge.

If the passcode is forgotten and biometrics cannot unlock, clear Koodu's app storage
through Android App info and sign in again; local preferences reset. Resolve any
unconfirmed save on the server before clearing storage, since its retry identifier
would also be removed. Confirmed cloud records remain in Supabase. Supabase password
recovery handles the account password; it does not recover the device PIN.

Run `npm run android:test` for the native passcode derivation and retry-policy tests.
The standard `npm run check`, `npm run test:database`, `npm run test:cloud`,
`npm run test:demo` and builds remain available.
Native implementation references: [Android biometric authentication](https://developer.android.com/identity/sign-in/biometric-auth)
and [Android Keystore](https://developer.android.com/privacy-and-security/keystore).

## Application data and release scope

Money & advances supports saving an advance first and recording staff/driver expenses later.
Supplier purchases/payments can use an advance balance, with any extra payment shown separately.
Dialogs keep their actions visible while the content scrolls on a phone. The revised workflows
are included in the rebuilt APK; their rendered UI was checked in an isolated Android Chrome
preview with sample data. Physical-device keyboard/Capacitor checks remain advisable.

The user-supplied Supabase URL/public key are configured in ignored `.env.local`, and the
debug APK has been rebuilt with them. Database migrations, RLS and Auth callback settings
are deployed as described in [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
The default app shows a setup screen without valid configuration;
it does not fall back to mock data. `VITE_DATA_MODE=demo` deliberately selects the
old sample login/temporary records for UI review only. Appearance preferences
remain local. The Malayalam Google Font loads without
blocking the first screen; it still needs a network connection, with Malayalam-capable
system font fallbacks retained for offline use.

The APK is a debug build for testing. Release signing, an Android App Bundle and
store publication are separate steps. Physical-device checks should cover the
Malayalam wordmark, keyboard/form behavior, report pagination and printing,
system navigation and light/dark appearance.

Android Auth email links use `com.koodu.farm://auth/callback`. Add that exact URL to
Supabase's redirect allowlist and verify confirmation/recovery on the installed app.
The native manifest handles this scheme and the Android intent resolver selects MainActivity
for the exact callback URL. A clean isolated emulator successfully signed into the real
backend, displayed the first-login protection prompt, set a native app passcode and opened
the empty attendance workspace. The QA user/farm were removed at the user's request and
the emulator's app data was cleared. The cold-start session-restoration run was interrupted
for that cleanup and is not recorded as passed. Actual email callback delivery, device
account changes and physical-device review remain separate checks.

## Issues encountered

- The installed Android CLI could not write its user-level lock file in this
  execution environment; redirecting its home then encountered blocked bootstrap
  downloads. The installed Android SDK and Gradle wrapper were used directly.
- Gradle 8.14.3 failed when moving its transform cache on Windows. Updating the
  project wrapper to Gradle 9.1.0 gets past that failure; dependency sources and
  global security settings were not modified.
- Android analytics may report a user-directory permission warning in this
  restricted environment. It is separate from application compilation.
- Emulator testing caught a launch-theme action bar covering the web navigation
  and light native margins behind dark-mode system icons. The splash theme uses
  AndroidX initialization, and the local `KooduAppearance` plugin updates native
  backgrounds from the existing CSS surface token.

See `UI_PROGRESS.md` for the latest completed verification.

Reference: the launch theme follows the official
[AndroidX SplashScreen setup](https://developer.android.com/reference/androidx/core/splashscreen/SplashScreen).
