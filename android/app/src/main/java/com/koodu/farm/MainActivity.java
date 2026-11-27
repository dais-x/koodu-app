package com.koodu.farm;

import android.os.Bundle;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private AppLockController appLock;

    AppLockController appLock() { return appLock; }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(KooduPrintPlugin.class);
        registerPlugin(KooduAppearancePlugin.class);
        registerPlugin(KooduAppLockPlugin.class);
        registerPlugin(KooduSessionStorePlugin.class);
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        appLock = new AppLockController(this);
        applyFullscreen(getWindow());
    }

    static void applyFullscreen(Window window) {
        if (window == null) return;
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override public void onResume() { super.onResume(); applyFullscreen(getWindow()); }
    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyFullscreen(getWindow());
    }

    @Override public void onStart() { super.onStart(); if (appLock != null) appLock.onStart(); }
    @Override public void onStop() { if (appLock != null) appLock.onStop(); super.onStop(); }
    @Override public void onDestroy() { if (appLock != null) appLock.destroy(); super.onDestroy(); }
}
