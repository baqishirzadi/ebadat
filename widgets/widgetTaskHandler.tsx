import React from 'react';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { PrayerTimesWidget } from '@/widgets/PrayerTimesWidget';
import { readWidgetHostCategory, readWidgetSnapshot } from '@/utils/widgetDataBridge';
import { refreshWidgetSnapshot } from '@/utils/widgetSnapshot';

registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
  if (widgetInfo.widgetName !== 'PrayerTimesWidget') return;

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
    const hostCategory = await readWidgetHostCategory(widgetInfo.widgetId);
    renderWidget(
      <PrayerTimesWidget
        snapshot={snapshot}
        width={widgetInfo.width}
        height={widgetInfo.height}
        hostCategory={hostCategory}
      />,
    );
  } catch (error) {
    console.warn('[widgetTaskHandler] Failed to render widget:', error);
    // Do not replace a good frame with the empty placeholder on failure.
  }
});
