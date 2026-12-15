package dev.pulse.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Pulse Android shell additions on top of Capacitor:
 *  - PulseNative JS bridge: widget sync, smart-alert system notifications (while
 *    the app is running only) and shared-JSON import.
 *  - ACTION_SEND share target: JSON shared from another app is queued and handed
 *    to the web layer for validation/import.
 */
public class MainActivity extends BridgeActivity {
    private static final String WIDGET_PREFS = "pulse_widget_prefs";
    private static final String CHANNEL_ID = "pulse_smart_alerts";
    private static final String SHARE_PREFS = "pulse_share_prefs";
    private static final int MAX_SHARE_BYTES = 10 * 1024 * 1024;
    private static final int REQ_NOTIFICATIONS = 4107;
    private static final String POST_NOTIFICATIONS = "android.permission.POST_NOTIFICATIONS";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        try {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.addJavascriptInterface(new PulseNativeBridge(), "PulseNative");
            }
        } catch (Exception ignored) {
        }
        ensureChannel();
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        if (!Intent.ACTION_SEND.equals(intent.getAction())) return;
        try {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            String name = null;
            Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if ((text == null || text.trim().isEmpty()) && stream != null) {
                try (InputStream in = getContentResolver().openInputStream(stream)) {
                    if (in != null) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        int total = 0;
                        while ((n = in.read(buf)) > 0) {
                            total += n;
                            if (total > MAX_SHARE_BYTES) break;
                            out.write(buf, 0, n);
                        }
                        text = out.toString("UTF-8");
                        String last = stream.getLastPathSegment();
                        if (last != null && !last.isEmpty()) name = last;
                    }
                } catch (Exception ignored) {
                }
            }
            if (text != null && !text.trim().isEmpty()) {
                SharedPreferences prefs = getSharedPreferences(SHARE_PREFS, MODE_PRIVATE);
                prefs.edit()
                        .putString("text", text)
                        .putString("name", name == null ? "shared-snapshot.json" : name)
                        .putBoolean("pending", true)
                        .apply();
                notifyWebShareAvailable();
            }
            // Mark as consumed so a configuration change doesn't import the same share again.
            intent.setAction(Intent.ACTION_MAIN);
            setIntent(intent);
        } catch (Exception ignored) {
        }
    }

    private void notifyWebShareAvailable() {
        runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv != null) {
                    wv.evaluateJavascript("window.dispatchEvent(new Event('pulse-share-available'));", null);
                }
            } catch (Exception ignored) {
            }
        });
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                NotificationManager nm = getSystemService(NotificationManager.class);
                if (nm == null) return;
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Pulse smart alerts", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("Threshold warnings and incident alerts from Pulse while the app is running.");
                nm.createNotificationChannel(ch);
            } catch (Exception ignored) {
            }
        }
    }

    private boolean hasNotificationPermissionNow() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return ContextCompat.checkSelfPermission(this, POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private void postNotification(String title, String body, int id) {
        if (!hasNotificationPermissionNow()) return;
        try {
            ensureChannel();
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;
            Intent launch = new Intent(this, MainActivity.class);
            launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(this, id, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(this, CHANNEL_ID)
                    : new Notification.Builder(this);
            builder.setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setAutoCancel(true)
                    .setContentIntent(pi)
                    .setSmallIcon(R.drawable.ic_stat_pulse);
            nm.notify(id, builder.build());
        } catch (Exception ignored) {
        }
    }

    /** Methods exposed to the web app as window.PulseNative. */
    public class PulseNativeBridge {
        @JavascriptInterface
        public void updateWidget(String json) {
            try {
                getSharedPreferences(WIDGET_PREFS, MODE_PRIVATE).edit().putString("payload", json).apply();
            } catch (Exception ignored) {
            }
            PulseWidgetProvider.updateAll(getApplicationContext());
        }

        @JavascriptInterface
        public void notifyAlert(String title, String body, int id) {
            postNotification(title, body, id);
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= 33 && !hasNotificationPermissionNow()) {
                runOnUiThread(() -> {
                    try {
                        ActivityCompat.requestPermissions(MainActivity.this, new String[]{POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
                    } catch (Exception ignored) {
                    }
                });
            }
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            return hasNotificationPermissionNow();
        }

        @JavascriptInterface
        public String consumeSharedPayload() {
            try {
                SharedPreferences prefs = getSharedPreferences(SHARE_PREFS, MODE_PRIVATE);
                if (!prefs.getBoolean("pending", false)) return null;
                String text = prefs.getString("text", null);
                String name = prefs.getString("name", "shared-snapshot.json");
                prefs.edit().remove("text").remove("name").putBoolean("pending", false).apply();
                if (text == null || text.isEmpty()) return null;
                JSONObject o = new JSONObject();
                o.put("text", text);
                o.put("name", name == null || name.isEmpty() ? "shared-snapshot.json" : name);
                return o.toString();
            } catch (Exception e) {
                return null;
            }
        }
    }
}
