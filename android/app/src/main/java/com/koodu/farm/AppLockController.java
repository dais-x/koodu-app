package com.koodu.farm;

import android.app.Dialog;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import androidx.appcompat.app.AlertDialog;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import javax.crypto.Cipher;

/** Native gate: the WebView is hidden until an enabled app lock is authenticated. */
final class AppLockController {
    private final MainActivity activity;
    private final AppLockStore store;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService cryptoWorker = Executors.newSingleThreadExecutor();
    private boolean unlocked, foreground, destroyed, working;
    private Dialog lockDialog;
    private AlertDialog configDialog;
    private PluginCall configCall, biometricCall;
    private BiometricPrompt biometricPrompt;
    private long biometricGeneration;
    private Consumer<JSObject> observer;
    private EditText lockInput;
    private TextView lockError, lockTimer;
    private Button unlockButton, biometricButton;

    AppLockController(MainActivity activity) {
        this.activity = activity;
        store = new AppLockStore(activity);
        unlocked = !store.enabled();
        updatePrivacy();
    }

    void setObserver(Consumer<JSObject> observer) { this.observer = observer; }
    boolean canAccessWorkspace() { return store.eligible() && foreground && (!store.enabled() || unlocked); }

    JSObject status() {
        int available = BiometricManager.from(activity).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        String reason = switch (available) {
            case BiometricManager.BIOMETRIC_SUCCESS -> "Use fingerprint or supported face unlock.";
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> "Add a fingerprint or supported face in your phone’s Settings first.";
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> "This device does not support strong biometric unlock.";
            default -> "Biometrics are unavailable right now. You can always use your app passcode.";
        };
        JSObject result = new JSObject();
        result.put("eligible", store.eligible()); result.put("enabled", store.enabled());
        result.put("locked", store.enabled() && !unlocked); result.put("accountId", store.accountId());
        result.put("biometricEnabled", store.biometricEnabled());
        result.put("biometricAvailable", available == BiometricManager.BIOMETRIC_SUCCESS);
        result.put("biometricReason", reason);
        return result;
    }

    void completeLogin(PluginCall call) {
        if (store.enabled() && !unlocked) { call.reject("Unlock the app first.", "LOCKED"); return; }
        String accountId = call.getString("accountId", "");
        if (!accountId.isEmpty()) {
            try { java.util.UUID.fromString(accountId); } catch (Exception error) { call.reject("Invalid account."); return; }
            if (!accountId.equals(store.accountId())) store.bindAccount(accountId);
        }
        boolean firstLogin = !store.eligible();
        store.completeLogin();
        publish(); call.resolve(status());
        if (firstLogin) handler.postDelayed(() -> {
            if (foreground && !destroyed && !store.enabled() && configDialog == null) offerSetup();
        }, 450);
    }

    void signOut(PluginCall call) {
        if ((store.enabled() && !unlocked) || !foreground) { call.reject("Unlock the app before signing out.", "LOCKED"); return; }
        closeConfiguration(true); store.signOut(); unlocked = true; updatePrivacy(); publish(); call.resolve(status());
    }

    void onStart() {
        foreground = true;
        if (store.enabled() && !unlocked) showLock();
        updatePrivacy();
    }

    void onStop() {
        foreground = false;
        biometricGeneration++;
        if (store.enabled()) unlocked = false;
        updatePrivacy();
        if (biometricPrompt != null) { BiometricPrompt previous = biometricPrompt; biometricPrompt = null; previous.cancelAuthentication(); }
        rejectBiometric("Authentication cancelled.");
        closeConfiguration(true);
        if (lockDialog != null) { Dialog previous = lockDialog; lockDialog = null; previous.dismiss(); }
        working = false;
    }

    void destroy() { destroyed = true; onStop(); cryptoWorker.shutdownNow(); handler.removeCallbacksAndMessages(null); }

    private void updatePrivacy() {
        boolean protectedScreen = store.enabled() || configDialog != null;
        if (protectedScreen) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if (activity.getBridge() != null && activity.getBridge().getWebView() != null) {
            activity.getBridge().getWebView().setVisibility(store.enabled() && !unlocked ? View.INVISIBLE : View.VISIBLE);
        }
    }

    private void offerSetup() {
        LinearLayout message = column(24);
        message.addView(text("Add a six-digit app passcode for quick, private access. You can also set this up later in Settings.", 14, muted()));
        configDialog = new AlertDialog.Builder(dialogContext()).setTitle("Protect Koodu")
            .setView(message)
            .setNegativeButton("Not now", (dialog, which) -> closeConfiguration(false))
            .setPositiveButton("Set passcode", (dialog, which) -> {
                closeConfiguration(false); configure("setup", null);
            }).create();
        configDialog.setOnCancelListener(dialog -> closeConfiguration(false));
        configDialog.show(); styleDialog(configDialog);
    }

    void configure(String operation, PluginCall call) {
        if (!store.eligible() || !unlocked || !foreground) { reject(call, "Sign in and unlock the app first.", "LOCKED"); return; }
        if (configDialog != null || biometricPrompt != null || working) { reject(call, "Finish the current security action first.", "BUSY"); return; }
        boolean setup = operation.equals("setup"), change = operation.equals("change");
        if (setup == store.enabled()) { reject(call, "App lock settings changed. Please try again.", "STATE_CHANGED"); return; }
        if (operation.equals("biometric-on") && !status().optBoolean("biometricAvailable")) {
            reject(call, status().optString("biometricReason"), "BIOMETRIC_UNAVAILABLE"); return;
        }
        String title = switch (operation) {
            case "setup" -> "Set app passcode";
            case "change" -> "Change passcode";
            case "disable" -> "Turn off app lock?";
            case "biometric-on" -> "Enable biometric unlock";
            default -> "Turn off biometric unlock?";
        };
        LinearLayout fields = column(24);
        TextView help = text(setup || change ? "Choose six digits you’ll remember. This is separate from your phone’s PIN." : "Enter your current app passcode to confirm this change.", 14, muted());
        fields.addView(help);
        List<EditText> inputs = new ArrayList<>();
        EditText current = setup ? null : pinField(fields, "Current passcode", inputs);
        EditText next = setup || change ? pinField(fields, "New six-digit passcode", inputs) : null;
        EditText confirm = setup || change ? pinField(fields, "Confirm new passcode", inputs) : null;
        TextView error = text("", 13, danger()); fields.addView(error);
        ScrollView scroll = new ScrollView(activity); scroll.addView(fields);
        configCall = call;
        AlertDialog dialog = new AlertDialog.Builder(dialogContext()).setTitle(title).setView(scroll)
            .setNegativeButton("Cancel", (d, which) -> closeConfiguration(true))
            .setPositiveButton(setup || change ? "Save passcode" : operation.equals("biometric-on") ? "Continue" : "Turn off", null).create();
        configDialog = dialog;
        dialog.setOnCancelListener(d -> closeConfiguration(true));
        dialog.setOnDismissListener(d -> { for (EditText input : inputs) input.setText(""); });
        dialog.show(); styleDialog(dialog); updatePrivacy();
        if (current != null) tickConfigurationTimer(dialog, error);
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            if (working) return;
            if (current != null && store.remainingMillis() > 0) { error.setText(waitMessage()); return; }
            String oldPin = current == null ? "" : current.getText().toString();
            String newPin = next == null ? "" : next.getText().toString();
            if (current != null && !PasscodeDerivation.valid(oldPin)) { current.setError("Enter six digits."); current.requestFocus(); return; }
            if (next != null && !PasscodeDerivation.valid(newPin)) { next.setError("Use exactly six digits."); next.requestFocus(); return; }
            if (confirm != null && !newPin.equals(confirm.getText().toString())) { confirm.setError("Passcodes don’t match."); confirm.requestFocus(); return; }
            working = true; error.setText("Checking…");
            for (EditText input : inputs) input.setEnabled(false);
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);
            crypto(() -> {
                if (current != null && !store.verify(oldPin)) return new PinResult(false, null);
                return new PinResult(true, next == null ? null : store.create(newPin));
            }, result -> {
                if (configDialog != dialog || !foreground) return;
                working = false; dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true);
                for (EditText input : inputs) input.setEnabled(true);
                if (!result.verified) {
                    store.failedAttempt(); current.setText("");
                    error.setText(store.remainingMillis() > 0 ? waitMessage() : "That passcode isn’t correct. Try again."); return;
                }
                store.resetAttempts();
                if (operation.equals("biometric-on")) {
                    PluginCall pending = configCall; configCall = null;
                    closeConfiguration(false); beginBiometric(true, pending); return;
                }
                try {
                    if (result.credential != null) store.setPasscode(result.credential);
                    else if (operation.equals("disable")) store.disablePasscode();
                    else store.disableBiometric();
                    unlocked = true; publish();
                    PluginCall pending = configCall; configCall = null;
                    closeConfiguration(false); updatePrivacy();
                    if (pending != null) pending.resolve(status());
                } catch (Exception failure) { error.setText("Unable to save this change. Please try again."); }
            }, () -> {
                if (configDialog == dialog) { working = false; for (EditText input : inputs) input.setEnabled(true); dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true); error.setText("Unable to verify the passcode. Please try again."); }
            });
        });
    }

    private void closeConfiguration(boolean cancelled) {
        AlertDialog previous = configDialog; configDialog = null;
        PluginCall pending = configCall; configCall = null;
        if (previous != null) previous.dismiss();
        working = false;
        if (cancelled) reject(pending, "Security change cancelled.", "CANCELLED");
        updatePrivacy();
    }

    private void tickConfigurationTimer(AlertDialog dialog, TextView error) {
        if (configDialog != dialog || !foreground || destroyed) return;
        long remaining = store.remainingMillis();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(!working && remaining == 0);
        if (remaining > 0) error.setText(waitMessage());
        else if (error.getText().toString().startsWith("Too many attempts.")) error.setText("");
        handler.postDelayed(() -> tickConfigurationTimer(dialog, error), 1000);
    }

    private void showLock() {
        if (lockDialog != null || !foreground || destroyed) return;
        Dialog dialog = new Dialog(activity, com.koodu.farm.R.style.AppTheme_NoActionBar);
        lockDialog = dialog;
        LinearLayout content = column(28); content.setGravity(Gravity.CENTER_VERTICAL); content.setBackgroundColor(surface());
        LinearLayout brand = new LinearLayout(activity); brand.setGravity(Gravity.CENTER_VERTICAL);
        ImageView mark = new ImageView(activity); mark.setImageResource(R.drawable.koodu_mark);
        brand.addView(mark, new LinearLayout.LayoutParams(dp(48), dp(48)));
        TextView name = text("കൂട്", 26, primary()); name.setTypeface(null, Typeface.BOLD);
        LinearLayout.LayoutParams nameSize = new LinearLayout.LayoutParams(-2, -2); nameSize.leftMargin = dp(12); brand.addView(name, nameSize); content.addView(brand);
        TextView heading = text("Unlock Koodu", 24, foregroundColor()); heading.setTypeface(null, Typeface.BOLD); gap(content, heading, 28);
        gap(content, text("Enter your six-digit app passcode to continue.", 14, muted()), 8);
        List<EditText> inputs = new ArrayList<>(); lockInput = pinField(content, "App passcode", inputs);
        lockError = text("", 13, danger()); content.addView(lockError);
        lockTimer = text("", 13, muted()); content.addView(lockTimer);
        unlockButton = button("Unlock", true); gap(content, unlockButton, 12);
        unlockButton.setOnClickListener(v -> unlockWithPasscode(dialog));
        lockInput.setOnEditorActionListener((v, action, event) -> { if (action == EditorInfo.IME_ACTION_DONE) { unlockButton.performClick(); return true; } return false; });
        if (store.biometricEnabled()) {
            biometricButton = button("Use biometrics", false); gap(content, biometricButton, 12);
            biometricButton.setOnClickListener(v -> beginBiometric(false, null));
        }
        ScrollView scroll = new ScrollView(activity); scroll.setFillViewport(true); scroll.addView(content);
        dialog.setContentView(scroll); dialog.setCancelable(false);
        dialog.setOnKeyListener((d, key, event) -> {
            if (key == KeyEvent.KEYCODE_BACK) { if (event.getAction() == KeyEvent.ACTION_UP) activity.moveTaskToBack(true); return true; }
            return false;
        });
        dialog.setOnDismissListener(d -> { for (EditText input : inputs) input.setText(""); });
        dialog.show();
        Window window = dialog.getWindow();
        MainActivity.applyFullscreen(window);
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        window.setLayout(-1, -1); window.setBackgroundDrawable(background(surface(), false));
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE | WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN);
        ViewCompat.setOnApplyWindowInsetsListener(scroll, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets keyboard = insets.getInsets(WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            return insets;
        });
        ViewCompat.requestApplyInsets(scroll);
        tickLockTimer();
        if (store.biometricEnabled()) handler.postDelayed(() -> {
            if (lockDialog == dialog && foreground && !unlocked && biometricPrompt == null) beginBiometric(false, null);
        }, 350);
    }

    private void unlockWithPasscode(Dialog dialog) {
        if (working || !foreground || lockDialog != dialog) return;
        if (store.remainingMillis() > 0) { lockError.setText("Too many incorrect passcodes."); return; }
        String pin = lockInput.getText().toString();
        if (!PasscodeDerivation.valid(pin)) { lockInput.setError("Enter six digits."); lockInput.requestFocus(); return; }
        working = true; unlockButton.setEnabled(false); lockError.setText("Checking…");
        crypto(() -> store.verify(pin), valid -> {
            if (lockDialog != dialog || !foreground) return;
            working = false; lockInput.setText("");
            if (valid) finishUnlock();
            else { store.failedAttempt(); lockError.setText(store.remainingMillis() > 0 ? "Too many incorrect passcodes." : "That passcode isn’t correct. Try again."); }
        }, () -> {
            if (lockDialog == dialog) { working = false; lockInput.setText(""); lockError.setText("Unable to unlock. Please try again."); }
        });
    }

    private void tickLockTimer() {
        if (lockDialog == null || !foreground || destroyed) return;
        long remaining = store.remainingMillis();
        lockTimer.setText(remaining > 0 ? waitMessage() : "");
        if (remaining == 0 && lockError.getText().toString().startsWith("Too many incorrect passcodes.")) lockError.setText("");
        unlockButton.setEnabled(!working && remaining == 0);
        handler.postDelayed(this::tickLockTimer, 1000);
    }

    private String waitMessage() { return "Too many attempts. Try again in " + ((store.remainingMillis() + 999) / 1000) + " seconds."; }

    private void finishUnlock() {
        store.resetAttempts(); unlocked = true; working = false;
        Dialog previous = lockDialog; lockDialog = null;
        if (previous != null) previous.dismiss();
        updatePrivacy(); publish();
    }

    private void beginBiometric(boolean enrolling, PluginCall call) {
        if (!foreground || destroyed || working || biometricPrompt != null || (enrolling && (!unlocked || !store.enabled()))) {
            reject(call, "Biometric authentication is unavailable right now.", "BUSY"); return;
        }
        if (!enrolling && (!store.enabled() || !store.biometricEnabled() || unlocked || lockDialog == null)) return;
        if (!status().optBoolean("biometricAvailable")) {
            reject(call, status().optString("biometricReason"), "BIOMETRIC_UNAVAILABLE");
            if (lockDialog != null) lockError.setText(status().optString("biometricReason")); return;
        }
        final Cipher cipher;
        try { cipher = store.biometricCipher(enrolling); }
        catch (Exception error) { biometricUnavailable(call); return; }
        biometricCall = call;
        final long generation = ++biometricGeneration;
        BiometricPrompt prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                if (generation != biometricGeneration || biometricPrompt == null || !foreground || destroyed) return;
                biometricPrompt = null;
                PluginCall pending = biometricCall; biometricCall = null;
                try {
                    Cipher authenticated = result.getCryptoObject() == null ? null : result.getCryptoObject().getCipher();
                    if (authenticated == null) throw new SecurityException("Missing authenticated cipher.");
                    if (enrolling) { store.finishBiometricEnrollment(authenticated); publish(); if (pending != null) pending.resolve(status()); }
                    else if (store.confirmBiometric(authenticated)) finishUnlock();
                    else throw new SecurityException("Biometric verification failed.");
                } catch (Exception error) { biometricUnavailable(pending); }
            }
            @Override public void onAuthenticationError(int code, CharSequence message) {
                if (generation != biometricGeneration || biometricPrompt == null) return;
                biometricPrompt = null;
                boolean cancelled = code == BiometricPrompt.ERROR_NEGATIVE_BUTTON || code == BiometricPrompt.ERROR_USER_CANCELED || code == BiometricPrompt.ERROR_CANCELED;
                PluginCall pending = biometricCall; biometricCall = null;
                reject(pending, cancelled ? "Biometric setup cancelled." : "Biometrics are unavailable. Please try again later.", cancelled ? "CANCELLED" : "BIOMETRIC_UNAVAILABLE");
                if (lockDialog != null) lockError.setText(cancelled ? "Use your app passcode to unlock." : "Biometrics are unavailable. Use your app passcode.");
            }
        });
        biometricPrompt = prompt;
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
            .setTitle(enrolling ? "Enable Koodu biometric unlock" : "Unlock Koodu")
            .setSubtitle(enrolling ? "Confirm your identity to enable quick unlock." : "Use your fingerprint or supported face unlock.")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButtonText(enrolling ? "Cancel" : "Use passcode").build();
        try { prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher)); }
        catch (Exception error) { biometricPrompt = null; biometricCall = null; biometricUnavailable(call); }
    }

    private void biometricUnavailable(PluginCall call) {
        store.disableBiometric(); publish();
        if (biometricButton != null) biometricButton.setVisibility(View.GONE);
        reject(call, "Biometrics changed or could not be verified. Enable them again in Settings using your passcode.", "BIOMETRIC_CHANGED");
        if (lockDialog != null) lockError.setText("Use your passcode, then enable biometrics again in Settings.");
    }

    private void rejectBiometric(String message) { PluginCall pending = biometricCall; biometricCall = null; reject(pending, message, "CANCELLED"); }
    private void publish() { if (observer != null) observer.accept(status()); }
    private static void reject(PluginCall call, String message, String code) { if (call != null) call.reject(message, code); }
    private record PinResult(boolean verified, AppLockStore.Credential credential) { }

    private <T> void crypto(Callable<T> work, Consumer<T> done, Runnable failed) {
        cryptoWorker.execute(() -> {
            try { T result = work.call(); handler.post(() -> { if (!destroyed) done.accept(result); }); }
            catch (Exception error) { handler.post(() -> { if (!destroyed) failed.run(); }); }
        });
    }

    private int dp(int value) { return Math.round(value * activity.getResources().getDisplayMetrics().density); }
    private int surface() { return activity.getSharedPreferences("koodu_appearance", Context.MODE_PRIVATE).getInt("surface", Color.WHITE); }
    private boolean dark() { int c = surface(); return Color.red(c) * .299 + Color.green(c) * .587 + Color.blue(c) * .114 < 128; }
    private int primary() { return Color.parseColor(dark() ? "#A8CDB5" : "#345C48"); }
    private int foregroundColor() { return Color.parseColor(dark() ? "#E8EEE9" : "#202820"); }
    private int muted() { return Color.parseColor(dark() ? "#ADBBAF" : "#647062"); }
    private int danger() { return Color.parseColor(dark() ? "#F2B8B5" : "#A32930"); }
    private Context dialogContext() { return new ContextThemeWrapper(activity, dark() ? androidx.appcompat.R.style.Theme_AppCompat_Dialog_Alert : androidx.appcompat.R.style.Theme_AppCompat_Light_Dialog_Alert); }
    private LinearLayout column(int padding) { LinearLayout column = new LinearLayout(activity); column.setOrientation(LinearLayout.VERTICAL); column.setPadding(dp(padding), dp(padding), dp(padding), dp(padding)); return column; }
    private TextView text(String value, int size, int color) { TextView text = new TextView(activity); text.setText(value); text.setTextSize(size); text.setTextColor(color); return text; }
    private void gap(LinearLayout parent, View view, int top) { LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2); params.topMargin = dp(top); parent.addView(view, params); }
    private GradientDrawable background(int color, boolean bordered) {
        GradientDrawable shape = new GradientDrawable(); shape.setColor(color); shape.setCornerRadius(dp(8));
        if (bordered) shape.setStroke(dp(1), Color.parseColor(dark() ? "#415345" : "#D7DED5"));
        return shape;
    }
    private EditText pinField(LinearLayout fields, String label, List<EditText> inputs) {
        TextView caption = text(label, 13, foregroundColor()); gap(fields, caption, 18);
        EditText input = new EditText(activity); input.setHint("••••••"); input.setContentDescription(label);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        input.setFilters(new InputFilter[] { new InputFilter.LengthFilter(6) }); input.setSaveEnabled(false);
        input.setLongClickable(false); input.setTextIsSelectable(false);
        if (Build.VERSION.SDK_INT >= 26) input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        input.setTextColor(foregroundColor()); input.setHintTextColor(muted()); input.setTextSize(22);
        input.setPadding(dp(14), dp(10), dp(14), dp(10)); input.setMinHeight(dp(52)); input.setBackground(background(surface(), true));
        gap(fields, input, 6); inputs.add(input); return input;
    }
    private Button button(String label, boolean filled) {
        Button button = new Button(activity); button.setText(label); button.setAllCaps(false); button.setTextSize(15); button.setMinHeight(dp(50));
        button.setTextColor(filled ? Color.WHITE : primary());
        button.setBackground(background(filled ? Color.parseColor("#345C48") : surface(), !filled)); return button;
    }
    private void styleDialog(AlertDialog dialog) {
        Window window = dialog.getWindow();
        MainActivity.applyFullscreen(window); if (window != null) { window.addFlags(WindowManager.LayoutParams.FLAG_SECURE); window.setBackgroundDrawable(background(surface(), false)); }
        for (int which : new int[] { AlertDialog.BUTTON_POSITIVE, AlertDialog.BUTTON_NEGATIVE }) {
            Button button = dialog.getButton(which); if (button != null) { button.setAllCaps(false); button.setTextColor(which == AlertDialog.BUTTON_POSITIVE ? primary() : muted()); }
        }
    }
}
