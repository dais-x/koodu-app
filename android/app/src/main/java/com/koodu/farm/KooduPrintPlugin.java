package com.koodu.farm;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KooduPrint")
public class KooduPrintPlugin extends Plugin {
    @PluginMethod
    public void print(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                AppLockController lock = ((MainActivity) getActivity()).appLock();
                if (lock == null || !lock.canAccessWorkspace()) {
                    call.reject("Unlock Koodu before printing.", "LOCKED");
                    return;
                }
                PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                WebView webView = getBridge().getWebView();
                if (manager == null || webView == null) {
                    call.reject("Android print service is unavailable.");
                    return;
                }
                String jobName = call.getString("jobName", "Koodu employee report");
                if (jobName.length() > 120) jobName = jobName.substring(0, 120);
                manager.print(jobName, webView.createPrintDocumentAdapter(jobName),
                    new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build());
                call.resolve();
            } catch (Exception error) {
                call.reject("Unable to open Android print options.", error);
            }
        });
    }
}
