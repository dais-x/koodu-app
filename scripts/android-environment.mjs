import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export function androidEnvironment() {
  const executable = process.platform === 'win32' ? 'java.exe' : 'java';
  const sdkCandidates = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), 'AppData/Local/Android/Sdk'), join(homedir(), 'Library/Android/sdk'), join(homedir(), 'Android/Sdk')].filter(Boolean);
  const sdk = sdkCandidates.find(path => existsSync(join(path, 'platforms', 'android-36', 'android.jar')));
  const jdks = join(homedir(), '.jdks');
  const javaCandidates = [process.env.KOODU_JAVA_HOME, process.env.JAVA_HOME, ...(existsSync(jdks) ? readdirSync(jdks).map(name => join(jdks, name)) : []), 'C:/Program Files/Android/Android Studio/jbr'].filter(Boolean);
  const java = javaCandidates.find(path => {
    if (!existsSync(join(path, 'bin', executable)) || !existsSync(join(path, 'release'))) return false;
    const major = Number(readFileSync(join(path, 'release'), 'utf8').match(/JAVA_VERSION="(\d+)/)?.[1]);
    return major >= 21 && major <= 25;
  });
  if (!sdk) throw new Error('Android SDK 36 was not found. Set ANDROID_HOME to the SDK location shown in Android Studio.');
  if (!java) throw new Error('A compatible JDK (21–25) was not found. Set KOODU_JAVA_HOME to JDK 21 or Android Studio’s bundled Java 25. Java 26 cannot run the included Gradle 9.1 wrapper.');
  const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, GRADLE_USER_HOME: resolve('.gradle-cache'), ANDROID_USER_HOME: resolve('.android-cache') };
  return { sdk, java, env };
}
