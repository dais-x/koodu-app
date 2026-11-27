package com.koodu.farm;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "KooduSessionStore")
public class KooduSessionStorePlugin extends Plugin {
    private static final String ALIAS = "koodu.auth.storage.v1";
    private final Object ioLock = new Object();

    private SharedPreferences preferences() { return getContext().getSharedPreferences("koodu_session", Context.MODE_PRIVATE); }
    private String key(PluginCall call) {
        String key = call.getString("key", "");
        if (!key.matches("[a-zA-Z0-9._:-]{1,240}")) throw new IllegalArgumentException("Invalid storage key.");
        return key;
    }
    private SecretKey secret(boolean create) throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore"); keys.load(null);
        if (!keys.containsAlias(ALIAS)) {
            if (!create) throw new IllegalStateException("The device storage key is unavailable.");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            generator.generateKey();
        }
        return (SecretKey) keys.getKey(ALIAS, null);
    }
    private String encode(byte[] value) { return Base64.encodeToString(value, Base64.NO_WRAP); }
    private byte[] decode(String value) { return Base64.decode(value, Base64.NO_WRAP); }

    @PluginMethod public void getItem(PluginCall call) {
        synchronized (ioLock) {
            String key;
            try { key = key(call); } catch (Exception error) { call.reject("Invalid storage request."); return; }
            String encrypted = preferences().getString(key, null);
            if (encrypted == null) { JSObject result = new JSObject(); result.put("value", org.json.JSONObject.NULL); call.resolve(result); return; }
            try {
                String[] parts = encrypted.split("\\.", 2);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, secret(false), new GCMParameterSpec(128, decode(parts[0])));
                cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
                String value = new String(cipher.doFinal(decode(parts[1])), StandardCharsets.UTF_8);
                JSObject result = new JSObject(); result.put("value", value); call.resolve(result);
            } catch (Exception error) {
                if (key.startsWith("koodu-pending-")) {
                    call.reject("A pending save cannot be read on this device. Contact your administrator before changing records.");
                } else {
                    // Lost/corrupted auth keys require a fresh server sign-in, never an unlocked session.
                    preferences().edit().remove(key).commit();
                    JSObject result = new JSObject(); result.put("value", org.json.JSONObject.NULL); call.resolve(result);
                }
            }
        }
    }
    @PluginMethod public void setItem(PluginCall call) {
        synchronized (ioLock) {
            try {
                String key = key(call), value = call.getString("value");
                if (value == null || value.length() > 131072) { call.reject("Invalid storage value."); return; }
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, secret(true));
                cipher.updateAAD(key.getBytes(StandardCharsets.UTF_8));
                String encrypted = encode(cipher.getIV()) + "." + encode(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)));
                if (!preferences().edit().putString(key, encrypted).commit()) throw new IllegalStateException();
                call.resolve();
            } catch (Exception error) { call.reject("Unable to save securely on this device."); }
        }
    }
    @PluginMethod public void removeItem(PluginCall call) {
        synchronized (ioLock) {
            try {
                if (!preferences().edit().remove(key(call)).commit()) throw new IllegalStateException();
                call.resolve();
            } catch (Exception error) { call.reject("Unable to clear device storage."); }
        }
    }
}
