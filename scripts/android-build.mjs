import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { androidEnvironment } from './android-environment.mjs';

try {
  const testing = process.argv.includes('--test');
  const task = testing ? ':app:testDebugUnitTest' : ':app:assembleDebug';
  const { sdk, java, env } = androidEnvironment();
  mkdirSync(env.GRADLE_USER_HOME, { recursive: true });
  mkdirSync(env.ANDROID_USER_HOME, { recursive: true });
  writeFileSync('android/local.properties', `sdk.dir=${sdk.replaceAll('\\', '/').replaceAll(':', '\\:')}\n`);
  console.log(`Android SDK: ${sdk}\nJava: ${java}\nGradle cache: ${env.GRADLE_USER_HOME}`);
  const result = process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `gradlew.bat --no-daemon --no-watch-fs --max-workers=1 ${task} --stacktrace`], { cwd: resolve('android'), env, stdio: 'inherit' })
    : spawnSync('./gradlew', ['--no-daemon', '--no-watch-fs', '--max-workers=1', task, '--stacktrace'], { cwd: resolve('android'), env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error('Android build failed. Check the Gradle error above. Toolchain and first-build download requirements are documented in ANDROID_SETUP.md.');
    process.exit(result.status ?? 1);
  }
  if (testing) { console.log('Android security unit tests passed.'); process.exit(0); }
  const apk = resolve('android/app/build/outputs/apk/debug/app-debug.apk');
  if (!existsSync(apk)) throw new Error('Gradle finished without producing the expected debug APK.');
  mkdirSync('artifacts', { recursive: true });
  copyFileSync(apk, 'artifacts/koodu-debug.apk');
  console.log(`Debug APK: ${resolve('artifacts/koodu-debug.apk')}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
