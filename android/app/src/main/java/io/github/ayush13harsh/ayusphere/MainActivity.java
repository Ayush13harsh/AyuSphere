package io.github.ayush13harsh.ayusphere;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;

public final class MainActivity extends Activity {
    private static final int LOCATION_REQUEST = 31;
    private static final int NAVY = Color.rgb(16, 13, 12);
    private static final int PAPER = Color.rgb(250, 246, 242);
    private WebView web;
    private ScrollView phonePanel;
    private LinearLayout contacts;
    private FrameLayout content;
    private View networkNotice;
    private SharedPreferences numbers;
    private Button tab;
    private boolean showingContacts;
    private GeolocationPermissions.Callback pendingLocation;
    private String locationOrigin;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        numbers = getSharedPreferences("offline-contacts", Context.MODE_PRIVATE);
        LinearLayout shell = column();
        shell.setBackgroundColor(NAVY);
        shell.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keyboard.bottom));
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(2), dp(8), dp(2));
        TextView title = text("AyuSphere", 20);
        title.setTextColor(Color.WHITE);
        bar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        tab = button("Phone & contacts", v -> displayContacts(!showingContacts));
        bar.addView(tab);
        shell.addView(bar);
        content = new FrameLayout(this);
        shell.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));
        web = new WebView(this);
        setupWeb();
        content.addView(web);
        setupPhonePanel();
        setContentView(shell);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        displayContacts(saved != null && saved.getBoolean("showingContacts"));
        web.loadUrl(Routes.ORIGIN + "/");
    }

    private void setupWeb() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSafeBrowsingEnabled(true);
        s.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (Routes.isAppPage(uri.toString())) return false;
                if (!request.isForMainFrame()) return true;
                String scheme = uri.getScheme();
                if ("tel".equalsIgnoreCase(scheme)) {
                    dial(uri.getSchemeSpecificPart());
                } else if ("sms".equalsIgnoreCase(scheme) || "smsto".equalsIgnoreCase(scheme)) {
                    // Opens the messaging app with the alert filled in; the person still presses send.
                    if (request.hasGesture()) text(uri.getSchemeSpecificPart());
                } else if ("https".equalsIgnoreCase(scheme) || "mailto".equalsIgnoreCase(scheme)) {
                    String action = "mailto".equalsIgnoreCase(scheme) ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW;
                    if (request.hasGesture()) launch(new Intent(action, uri));
                    else new AlertDialog.Builder(MainActivity.this).setTitle("Open external link?")
                            .setMessage("mailto".equalsIgnoreCase(scheme) ? "Open your email app?" : uri.getHost())
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Open", (d, w) -> launch(new Intent(action, uri))).show();
                }
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) { clearNotice(); }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showNotice();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                if (request.isForMainFrame() && error.getStatusCode() >= 400) showNotice();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!Routes.isAppPage(origin) || !Routes.isAppPage(web.getUrl())) {
                    callback.invoke(origin, false, false);
                    return;
                }
                if (hasLocation()) { callback.invoke(origin, true, false); return; }
                if (pendingLocation != null) { callback.invoke(origin, false, false); return; }
                pendingLocation = callback;
                locationOrigin = origin;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_REQUEST);
            }
            @Override public void onGeolocationPermissionsHidePrompt() { resolveLocation(false); }
        });
    }

    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void resolveLocation(boolean granted) {
        if (pendingLocation == null) return;
        GeolocationPermissions.Callback callback = pendingLocation;
        String origin = locationOrigin;
        pendingLocation = null;
        locationOrigin = null;
        callback.invoke(origin, granted && Routes.isAppPage(web.getUrl()), false);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == LOCATION_REQUEST) resolveLocation(results.length > 0 && hasLocation());
    }

    private void showNotice() {
        clearNotice();
        LinearLayout box = paddedColumn();
        box.setBackgroundColor(PAPER);
        box.addView(text("AyuSphere could not connect", 23));
        box.addView(text("Check your internet connection and try again. Phone shortcuts and saved contacts are available on this device.", 16));
        box.addView(button("Try again", v -> web.loadUrl(Routes.ORIGIN + "/")));
        box.addView(button("Open phone & contacts", v -> displayContacts(true)));
        networkNotice = box;
        content.addView(box, new FrameLayout.LayoutParams(-1, -1));
        if (showingContacts) box.setVisibility(View.GONE);
    }

    private void clearNotice() {
        if (networkNotice != null) { content.removeView(networkNotice); networkNotice = null; }
    }

    private void setupPhonePanel() {
        phonePanel = new ScrollView(this);
        phonePanel.setBackgroundColor(PAPER);
        LinearLayout panel = paddedColumn();
        phonePanel.addView(panel);
        panel.addView(text("Phone & contacts", 26));
        panel.addView(text("In India, dial 112 for emergency assistance. Outside India, use your local emergency number. Confirm the call in your phone app.", 16));
        panel.addView(button("Open dialer for India 112", v -> dial("112")));
        panel.addView(text("Saved on this device", 21));
        panel.addView(text("These shortcuts work without internet. They are separate from contacts in your AyuSphere account.", 15));
        panel.addView(button("Add a phone shortcut", v -> editContact(null, "", "")));
        contacts = column();
        panel.addView(contacts);
        content.addView(phonePanel);
    }

    private void displayContacts(boolean show) {
        showingContacts = show;
        if (show) renderContacts();
        phonePanel.setVisibility(show ? View.VISIBLE : View.GONE);
        web.setVisibility(show ? View.GONE : View.VISIBLE);
        if (networkNotice != null) networkNotice.setVisibility(show ? View.GONE : View.VISIBLE);
        tab.setText(show ? "Back to AyuSphere" : "Phone & contacts");
    }

    private void renderContacts() {
        contacts.removeAllViews();
        Map<String, ?> entries = numbers.getAll();
        ArrayList<String> ids = new ArrayList<>(entries.keySet());
        Collections.sort(ids, (a, b) -> entries.get(a).toString().compareToIgnoreCase(entries.get(b).toString()));
        for (String id : ids) {
            String[] pair = entries.get(id).toString().split("\n", 2);
            if (pair.length != 2) continue;
            contacts.addView(text(pair[0] + " · " + pair[1], 17));
            LinearLayout row = new LinearLayout(this);
            row.addView(button("Dial", v -> dial(pair[1])));
            row.addView(button("Edit", v -> editContact(id, pair[0], pair[1])));
            row.addView(button("Remove", v -> new AlertDialog.Builder(this).setTitle("Remove " + pair[0] + "?")
                    .setNegativeButton("Cancel", null).setPositiveButton("Remove", (d,w) -> {
                        numbers.edit().remove(id).apply(); renderContacts();
                    }).show()));
            contacts.addView(row);
        }
        if (ids.isEmpty()) contacts.addView(text("No offline phone shortcuts yet.", 15));
        else contacts.addView(button("Clear all offline shortcuts", v -> new AlertDialog.Builder(this)
                .setTitle("Clear all offline phone shortcuts?").setNegativeButton("Cancel", null)
                .setPositiveButton("Clear", (d,w) -> { numbers.edit().clear().apply(); renderContacts(); }).show()));
    }

    private void editContact(String id, String name, String phone) {
        LinearLayout fields = paddedColumn();
        EditText who = new EditText(this);
        who.setHint("Name"); who.setSingleLine(true); who.setText(name);
        EditText number = new EditText(this);
        number.setHint("Phone number"); number.setInputType(InputType.TYPE_CLASS_PHONE); number.setText(phone);
        fields.addView(who); fields.addView(number);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(id == null ? "New phone shortcut" : "Edit shortcut")
                .setView(fields).setNegativeButton("Cancel", null).setPositiveButton("Save", null).create();
        dialog.setOnShowListener(v -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(clicked -> {
            String label = who.getText().toString().trim().replace('\n',' ');
            String normalized = Routes.number(number.getText().toString());
            if (label.isEmpty() || label.length() > 80) { who.setError("Enter a name up to 80 characters."); return; }
            if (normalized.isEmpty()) { number.setError("Use digits, spaces, dashes or a leading +."); return; }
            String key = id == null ? UUID.randomUUID().toString() : id;
            numbers.edit().putString(key, label + "\n" + normalized).apply();
            renderContacts(); dialog.dismiss();
        }));
        dialog.show();
    }

    private void dial(String raw) {
        String value = Routes.number(raw);
        if (value.isEmpty()) { Toast.makeText(this, "This number cannot be dialed.", Toast.LENGTH_LONG).show(); return; }
        launch(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", value, null)));
    }

    private void text(String part) {
        // part looks like "+911234567890,+919876543210?&body=..."; keep only valid numbers.
        int split = part.indexOf('?');
        StringBuilder to = new StringBuilder();
        for (String raw : (split < 0 ? part : part.substring(0, split)).split(",")) {
            String value = Routes.number(raw);
            if (!value.isEmpty()) to.append(to.length() == 0 ? "" : ";").append(value);
        }
        String body = "";
        if (split >= 0) {
            for (String pair : part.substring(split + 1).split("&")) {
                if (pair.startsWith("body=")) body = pair.substring(5);
            }
        }
        Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + to));
        if (!body.isEmpty()) intent.putExtra("sms_body", body);
        launch(intent);
    }

    private void launch(Intent intent) {
        try { startActivity(intent); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "No app on this device handles that action.", Toast.LENGTH_LONG).show(); }
    }

    private void back() {
        if (showingContacts) displayContacts(false);
        else if (web.canGoBack()) web.goBack();
        else finish();
    }

    // API 33+ registers the platform predictive-back dispatcher in onCreate.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { back(); }
    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state); state.putBoolean("showingContacts", showingContacts);
    }
    @Override protected void onDestroy() {
        resolveLocation(false); web.stopLoading();
        ((ViewGroup) web.getParent()).removeView(web); web.destroy(); super.onDestroy();
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private LinearLayout column() { LinearLayout layout = new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL); return layout; }
    private LinearLayout paddedColumn() {
        LinearLayout layout = column(); layout.setPadding(dp(18), dp(16), dp(18), dp(16)); return layout;
    }
    private TextView text(String label, int size) {
        TextView view = new TextView(this); view.setText(label); view.setTextSize(size); view.setTextColor(NAVY);
        view.setPadding(0, dp(4), 0, dp(8)); return view;
    }
    private Button button(String label, View.OnClickListener click) {
        Button button = new Button(this); button.setAllCaps(false); button.setText(label);
        button.setOnClickListener(click); return button;
    }
}
