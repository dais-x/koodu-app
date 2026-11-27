package com.koodu.farm;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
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
    }

    @Override public void onStart() { super.onStart(); if (appLock != null) appLock.onStart(); }
    @Override public void onStop() { if (appLock != null) appLock.onStop(); super.onStop(); }
    @Override public void onDestroy() { if (appLock != null) appLock.destroy(); super.onDestroy(); }
}
