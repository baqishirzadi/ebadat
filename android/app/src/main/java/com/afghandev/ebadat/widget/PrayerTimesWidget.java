package com.afghandev.ebadat.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

import com.afghandev.ebadat.WidgetHostStore;
import com.afghandev.ebadat.WidgetRefreshScheduler;
import com.reactnativeandroidwidget.RNWidgetProvider;

public class PrayerTimesWidget extends RNWidgetProvider {
    /**
     * RNWidgetProvider only forwards its own package-scoped widget actions to
     * the headless JS task. Android still delivers date/time broadcasts to the
     * receiver, so explicitly turn those broadcasts into a normal widget
     * update. Prayer-boundary alarms advance the current-prayer highlight
     * while the app is closed.
     */
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (WidgetRefreshScheduler.ACTION.equals(action)) {
            WidgetRefreshScheduler.INSTANCE.onRollover(context);
            return;
        }
        if (Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, PrayerTimesWidget.class));
            if (ids.length > 0) {
                onUpdate(context, manager, ids);
            }
            return;
        }
        super.onReceive(context, intent);
    }

    /**
     * Persist host category (home vs keyguard) before the headless JS redraw
     * so lock-screen instances can use the compact 2x3 prayer grid.
     */
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        WidgetHostStore.INSTANCE.recordAll(context, appWidgetIds);
        super.onUpdate(context, appWidgetManager, appWidgetIds);
    }

    /**
     * The library only redraws when size changes. Host category can flip from
     * unknown → keyguard with the same bounds, so force a full update when the
     * recorded category changes.
     */
    @Override
    public void onAppWidgetOptionsChanged(
            Context context,
            AppWidgetManager appWidgetManager,
            int appWidgetId,
            Bundle newOptions
    ) {
        String previous = WidgetHostStore.INSTANCE.read(context, appWidgetId);
        String next = WidgetHostStore.INSTANCE.record(context, appWidgetId);
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        // Library redraws only on size change. Force when host flips, including the
        // first unknown → keyguard transition that keeps the same bounds.
        boolean hostChanged = previous == null
                ? WidgetHostStore.HOST_KEYGUARD.equals(next)
                : !previous.equals(next);
        if (hostChanged) {
            onUpdate(context, appWidgetManager, new int[]{appWidgetId});
        }
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        WidgetHostStore.INSTANCE.remove(context, appWidgetIds);
        super.onDeleted(context, appWidgetIds);
    }
}
