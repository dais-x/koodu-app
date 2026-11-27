package com.koodu.farm;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.function.Consumer;

@CapacitorPlugin(name = "KooduAppLock")
public class KooduAppLockPlugin extends Plugin {
    private void use(PluginCall call, Consumer<AppLockController> action) {
        getActivity().runOnUiThread(() -> {
            try {
                AppLockController controller = ((MainActivity) getActivity()).appLock();
                if (controller == null) { call.reject("App security is still starting. Please try again."); return; }
                controller.setObserver(status -> notifyListeners("securityChanged", status));
                action.accept(controller);
            } catch (Exception error) { call.reject("Unable to access app security. Please try again."); }
        });
    }
    @PluginMethod public void getStatus(PluginCall call) { use(call, controller -> call.resolve(controller.status())); }
    @PluginMethod public void completeLogin(PluginCall call) { use(call, controller -> controller.completeLogin(call)); }
    @PluginMethod public void signOut(PluginCall call) { use(call, controller -> controller.signOut(call)); }
    @PluginMethod public void setupPasscode(PluginCall call) { use(call, controller -> controller.configure("setup", call)); }
    @PluginMethod public void changePasscode(PluginCall call) { use(call, controller -> controller.configure("change", call)); }
    @PluginMethod public void disablePasscode(PluginCall call) { use(call, controller -> controller.configure("disable", call)); }
    @PluginMethod public void setBiometric(PluginCall call) { use(call, controller -> controller.configure(call.getBoolean("enabled", false) ? "biometric-on" : "biometric-off", call)); }
}
