package com.koodu.farm;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class AppLockStore {
    private static final String PEPPER = "koodu.passcode.pepper.v1";
    private static final String BIOMETRIC = "koodu.biometric.v1";
    private static final byte[] PROOF = "Koodu biometric unlock v1".getBytes(StandardCharsets.UTF_8);
    private final SharedPreferences prefs;
    private final Context context;

    AppLockStore(Context context) {
        this.context = context;
        prefs = context.getSharedPreferences("koodu_lock", Context.MODE_PRIVATE);
    }

    boolean eligible() { return prefs.getBoolean("signed_in_once", false); }
    String accountId() { return prefs.getString("account_id", ""); }
    boolean enabled() { return prefs.getBoolean("enabled", false); }
    boolean biometricEnabled() { return enabled() && prefs.getBoolean("biometric", false); }
    void completeLogin() { save(prefs.edit().putBoolean("signed_in_once", true)); }

    static final class Credential {
        final byte[] salt, hash;
        final String algorithm;
        final int iterations;
        Credential(byte[] salt, byte[] hash, String algorithm, int iterations) {
            this.salt = salt; this.hash = hash; this.algorithm = algorithm; this.iterations = iterations;
        }
    }

    Credential create(String pin) throws Exception {
        if (!PasscodeDerivation.valid(pin)) throw new IllegalArgumentException("Use exactly six digits.");
        byte[] salt = new byte[32];
        new SecureRandom().nextBytes(salt);
        String algorithm = Build.VERSION.SDK_INT >= 26 ? "PBKDF2WithHmacSHA256" : "PBKDF2WithHmacSHA1";
        int iterations = Build.VERSION.SDK_INT >= 26 ? 600_000 : 1_300_000;
        return new Credential(salt, digest(pin, salt, algorithm, iterations, true), algorithm, iterations);
    }

    void setPasscode(Credential credential) {
        save(prefs.edit().putString("salt", encode(credential.salt)).putString("verifier", encode(credential.hash))
            .putString("algorithm", credential.algorithm).putInt("iterations", credential.iterations)
            .putBoolean("enabled", true).putInt("failures", 0).remove("deadline").remove("boot"));
    }

    boolean verify(String pin) throws Exception {
        if (!enabled() || !PasscodeDerivation.valid(pin)) return false;
        byte[] result = digest(pin, decode(prefs.getString("salt", "")), prefs.getString("algorithm", ""), prefs.getInt("iterations", 0), false);
        try { return MessageDigest.isEqual(result, decode(prefs.getString("verifier", ""))); }
        finally { Arrays.fill(result, (byte) 0); }
    }

    private byte[] digest(String pin, byte[] salt, String algorithm, int iterations, boolean createKey) throws Exception {
        if (salt.length != 32 || iterations < 600_000 || iterations > 1_300_000
            || !(algorithm.equals("PBKDF2WithHmacSHA256") || algorithm.equals("PBKDF2WithHmacSHA1"))) {
            throw new GeneralSecurityException("Invalid passcode configuration.");
        }
        byte[] derived = PasscodeDerivation.derive(pin.toCharArray(), salt, algorithm, iterations);
        try {
            KeyStore keys = keyStore();
            if (!keys.containsAlias(PEPPER)) {
                if (!createKey) throw new GeneralSecurityException("Passcode key is unavailable.");
                KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256, "AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(PEPPER, KeyProperties.PURPOSE_SIGN)
                    .setDigests(KeyProperties.DIGEST_SHA256).build());
                generator.generateKey();
            }
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init((SecretKey) keys.getKey(PEPPER, null));
            return mac.doFinal(derived);
        } finally { Arrays.fill(derived, (byte) 0); }
    }

    synchronized long remainingMillis() {
        long delay = LockAttemptPolicy.delayMillis(prefs.getInt("failures", 0));
        if (delay == 0) return 0;
        int boot = Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        long now = SystemClock.elapsedRealtime();
        if (prefs.getInt("boot", -2) != boot) {
            save(prefs.edit().putInt("boot", boot).putLong("deadline", now + delay));
        }
        return Math.max(0, Math.min(delay, prefs.getLong("deadline", 0) - now));
    }

    synchronized void failedAttempt() {
        int failures = Math.min(30, prefs.getInt("failures", 0) + 1);
        save(prefs.edit().putInt("failures", failures)
            .putLong("deadline", SystemClock.elapsedRealtime() + LockAttemptPolicy.delayMillis(failures))
            .putInt("boot", Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1)));
    }

    void resetAttempts() { save(prefs.edit().putInt("failures", 0).remove("deadline").remove("boot")); }

    Cipher biometricCipher(boolean enrolling) throws Exception {
        KeyStore keys = keyStore();
        if (enrolling) {
            if (keys.containsAlias(BIOMETRIC)) keys.deleteEntry(BIOMETRIC);
            KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(BIOMETRIC, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
            if (Build.VERSION.SDK_INT >= 30) spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
            else spec.setUserAuthenticationValidityDurationSeconds(-1);
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(spec.build()); generator.generateKey();
        }
        SecretKey key = (SecretKey) keys.getKey(BIOMETRIC, null);
        if (key == null) throw new GeneralSecurityException("Biometric key is unavailable.");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        if (enrolling) cipher.init(Cipher.ENCRYPT_MODE, key);
        else cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, decode(prefs.getString("bio_iv", ""))));
        return cipher;
    }

    void finishBiometricEnrollment(Cipher cipher) throws Exception {
        byte[] encrypted = cipher.doFinal(PROOF);
        save(prefs.edit().putString("bio_proof", encode(encrypted)).putString("bio_iv", encode(cipher.getIV())).putBoolean("biometric", true));
    }

    boolean confirmBiometric(Cipher cipher) throws Exception {
        return MessageDigest.isEqual(PROOF, cipher.doFinal(decode(prefs.getString("bio_proof", ""))));
    }

    void disableBiometric() {
        save(prefs.edit().putBoolean("biometric", false).remove("bio_iv").remove("bio_proof"));
        try { keyStore().deleteEntry(BIOMETRIC); } catch (Exception ignored) { /* Disabled preference remains authoritative. */ }
    }

    private SharedPreferences.Editor clearCredential() {
        return prefs.edit().putBoolean("enabled", false).putBoolean("biometric", false)
            .remove("salt").remove("verifier").remove("algorithm").remove("iterations")
            .remove("bio_proof").remove("bio_iv").remove("failures").remove("deadline").remove("boot");
    }
    private void deleteCredentialKeys() {
        try { KeyStore keys = keyStore(); keys.deleteEntry(PEPPER); keys.deleteEntry(BIOMETRIC); } catch (Exception ignored) { }
    }

    void disablePasscode() { save(clearCredential()); deleteCredentialKeys(); }
    void bindAccount(String accountId) {
        save(clearCredential().putString("account_id", accountId).putBoolean("signed_in_once", false));
        deleteCredentialKeys();
    }
    void signOut() {
        save(clearCredential().remove("account_id").putBoolean("signed_in_once", false));
        deleteCredentialKeys();
    }

    private static KeyStore keyStore() throws Exception { KeyStore keys = KeyStore.getInstance("AndroidKeyStore"); keys.load(null); return keys; }
    private static String encode(byte[] bytes) { return Base64.encodeToString(bytes, Base64.NO_WRAP); }
    private static byte[] decode(String value) { return Base64.decode(value, Base64.NO_WRAP); }
    private static void save(SharedPreferences.Editor editor) { if (!editor.commit()) throw new IllegalStateException("Unable to save app lock settings."); }
}
