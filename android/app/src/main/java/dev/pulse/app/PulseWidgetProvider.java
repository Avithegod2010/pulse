package dev.pulse.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pulse home-screen widget: a compact status summary (open alerts + top two
 * usage meters) pushed from the web app through MainActivity's JS bridge.
 * It never polls; it re-renders the last summary saved by the app.
 */
public class PulseWidgetProvider extends AppWidgetProvider {
    public static final String PREFS = "pulse_widget_prefs";
    public static final String KEY_PAYLOAD = "payload";
    public static final String ACTION_REFRESH = "dev.pulse.app.WIDGET_REFRESH";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            updateWidget(context, appWidgetManager, id);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH.equals(intent.getAction())) {
            updateAll(context);
        }
    }

    public static void updateAll(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, PulseWidgetProvider.class));
            for (int id : ids) updateWidget(context, manager, id);
        } catch (Exception ignored) {
        }
    }

    private static int severityColor(String severity) {
        if ("error".equals(severity)) return Color.parseColor("#FF6B70");
        if ("warning".equals(severity)) return Color.parseColor("#F8BC57");
        if ("info".equals(severity)) return Color.parseColor("#8FBBFF");
        return Color.parseColor("#5BE0A0");
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.pulse_widget);
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_PAYLOAD, null);
        String workspace = "Pulse workspace";
        String updated = "Open Pulse to sync status";
        String alertTitle = "No status synced yet";
        String alertMeta = "";
        String severity = "none";
        String meter1 = "Open Pulse to load usage";
        String meter2 = "";
        int alertCount = 0;

        if (raw != null) {
            try {
                JSONObject root = new JSONObject(raw);
                workspace = root.optString("workspaceName", workspace);
                updated = root.optString("updatedLabel", "");
                alertTitle = root.optString("topAlertTitle", "All clear");
                severity = root.optString("topAlertSeverity", "none");
                alertCount = root.optInt("alertCount", 0);
                alertMeta = alertCount > 0 ? alertCount + (alertCount == 1 ? " open" : " open") : "All clear";
                JSONArray meters = root.optJSONArray("meters");
                if (meters != null) {
                    if (meters.length() > 0) {
                        JSONObject m1 = meters.getJSONObject(0);
                        meter1 = m1.optString("name", "Meter") + "  ·  " + m1.optString("value", "—")
                                + (m1.optInt("percent", -1) >= 0 ? "  ·  " + m1.optInt("percent", 0) + "%" : "");
                    } else {
                        meter1 = "No usage data in this source";
                    }
                    if (meters.length() > 1) {
                        JSONObject m2 = meters.getJSONObject(1);
                        meter2 = m2.optString("name", "Meter") + "  ·  " + m2.optString("value", "—")
                                + (m2.optInt("percent", -1) >= 0 ? "  ·  " + m2.optInt("percent", 0) + "%" : "");
                    }
                } else {
                    meter1 = "No usage data in this source";
                }
            } catch (Exception ignored) {
            }
        }

        views.setTextViewText(R.id.widget_workspace, workspace);
        views.setTextViewText(R.id.widget_updated, updated);
        views.setTextViewText(R.id.widget_alert_title, alertTitle);
        views.setTextViewText(R.id.widget_alert_count, alertMeta);
        views.setTextColor(R.id.widget_alert_dot, severityColor(severity));
        views.setTextViewText(R.id.widget_meter1, meter1);
        if (meter2.isEmpty()) {
            views.setViewVisibility(R.id.widget_meter2, View.GONE);
        } else {
            views.setViewVisibility(R.id.widget_meter2, View.VISIBLE);
            views.setTextViewText(R.id.widget_meter2, meter2);
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent open = PendingIntent.getActivity(context, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, open);

        Intent refresh = new Intent(context, PulseWidgetProvider.class);
        refresh.setAction(ACTION_REFRESH);
        PendingIntent refreshPi = PendingIntent.getBroadcast(context, 1, refresh, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_refresh, refreshPi);

        manager.updateAppWidget(widgetId, views);
    }
}
