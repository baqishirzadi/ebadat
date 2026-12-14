import React from 'react';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { PrayerTimesWidget } from '@/widgets/PrayerTimesWidget';
import { readWidgetHostCategory, readWidgetSnapshot } from '@/utils/widgetDataBridge';
import { refreshWidgetSnapshot } from '@/utils/widgetSnapshot';

registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
  const isHomeWidget = widgetInfo.widgetName === 'PrayerTimesWidget';
  const isLockWidget = widgetInfo.widgetName === 'PrayerTimesLockWidget';
  if (!isHomeWidget && !isLockWidget) return;

  if (widgetAction === 'WIDGET_DELETED') {
    return;
  }

  try {
    const stored = await readWidgetSnapshot();
    if (!stored) {
      // Keep the last drawn RemoteViews frame. Painting the empty “open the
      // app” card here is what blanked the Galaxy widget after every rollover.
      console.warn('[widgetTaskHandler] No snapshot available; skipping redraw');
      return;
    }

    const snapshot = refreshWidgetSnapshot(stored);
    const hostCategory = isLockWidget
      ? 'keyguard'
      : await readWidgetHostCategory(widgetInfo.widgetId);
    // Samsung lock hosts omit the standard size keys, so the task can arrive
    // with 0x0. The Brief slot on this phone is about 137x61 dp.
    const width = widgetInfo.width > 0 ? widgetInfo.width : isLockWidget ? 137 : 250;
    const height = widgetInfo.height > 0 ? widgetInfo.height : isLockWidget ? 61 : 152;
    renderWidget(
      <PrayerTimesWidget
        snapshot={snapshot}
        width={width}
        height={height}
        hostCategory={hostCategory}
      />,
    );
  } catch (error) {
    console.warn('[widgetTaskHandler] Failed to render widget:', error);
    // Do not replace a good frame with the empty placeholder on failure.
  }
});
