package com.koodu.farm;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KooduAppearance")
public class KooduAppearancePlugin extends Plugin {
    @PluginMethod
    public void setBackground(PluginCall call) {
        String color = call.getString("color", "");
        if (!color.matches("#[a-fA-F0-9]{3}|#[a-fA-F0-9]{6}")) {
            call.reject("A valid theme color is required.");
            return;
        }
        if (color.length() == 4) {
            color = "#" + color.charAt(1) + color.charAt(1)
                + color.charAt(2) + color.charAt(2) + color.charAt(3) + color.charAt(3);
        }
        int background = Color.parseColor(color);
        getActivity().runOnUiThread(() -> {
            getActivity().getSharedPreferences("koodu_appearance", android.content.Context.MODE_PRIVATE)
                .edit().putInt("surface", background).apply();
            getActivity().getWindow().getDecorView().setBackgroundColor(background);
            getActivity().getWindow().setBackgroundDrawable(new ColorDrawable(background));
            call.resolve();
        });
    }
}
