const {
  withAndroidManifest,
  withDangerousMod,
  AndroidConfig,
  createRunOncePlugin,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const RECEIVER = '.widget.PrayerTimesLockWidget';

const PROVIDER_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"
    android:minWidth="110dp"
    android:minHeight="40dp"
    android:targetCellWidth="2"
    android:targetCellHeight="1"
    android:resizeMode="none"
    android:description="@string/widget_prayertimeslockwidget_description"
    android:initialLayout="@layout/widget_prayertimeslock_preview"
    android:initialKeyguardLayout="@layout/widget_prayertimeslock_preview"
    android:previewImage="@drawable/prayertimeslockwidget_preview"
    android:previewLayout="@layout/widget_prayertimeslock_preview"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen"
    app:targetHost="lock_and_aod|cover"
    app:widgetSize="small"
    app:widgetStyle="monotone"
    tools:targetApi="s">
</appwidget-provider>
`;

const ATTRS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <attr name="targetHost" format="flags">
        <flag name="home" value="1" />
        <flag name="lock_and_aod" value="2" />
        <flag name="cover" value="4" />
        <flag name="edge" value="8" />
        <flag name="dex_home" value="16" />
        <flag name="smart_page" value="32" />
    </attr>
    <attr name="widgetSize" format="flags">
        <flag name="tiny" value="1" />
        <flag name="small" value="2" />
        <flag name="wideSmall" value="4" />
        <flag name="medium" value="8" />
        <flag name="large" value="16" />
        <flag name="extraLarge" value="32" />
        <flag name="extraLargeLong" value="64" />
    </attr>
    <attr name="widgetStyle" format="flags">
        <flag name="colorful" value="1" />
        <flag name="monotone" value="2" />
    </attr>
    <attr name="configureLockScreen" format="string" />
</resources>
`;

function withSamsungLockWidget(config) {
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.receiver = app.receiver || [];
    const exists = app.receiver.some((receiver) => receiver.$['android:name'] === RECEIVER);
    if (!exists) {
      app.receiver.push({
        $: {
          'android:name': RECEIVER,
          'android:exported': 'true',
          'android:label': '@string/widget_prayertimeslockwidget_label',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } },
              { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE_OPTIONS' } },
              { $: { 'android:name': 'com.afghandev.ebadat.WIDGET_CLICK' } },
              { $: { 'android:name': 'com.afghandev.ebadat.WIDGET_PRAYER_ROLLOVER' } },
              { $: { 'android:name': 'android.intent.action.DATE_CHANGED' } },
              { $: { 'android:name': 'android.intent.action.TIME_SET' } },
              { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/widgetprovider_prayertimeslockwidget',
            },
          },
          {
            $: {
              'android:name': 'widgetStyle',
              'android:value': 'complication',
            },
          },
        ],
      });
    }
    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.mkdirSync(path.join(res, 'values'), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml', 'widgetprovider_prayertimeslockwidget.xml'), PROVIDER_XML);
      const attrsPath = path.join(res, 'values', 'attrs.xml');
      if (!fs.existsSync(attrsPath) || !fs.readFileSync(attrsPath, 'utf8').includes('lock_and_aod')) {
        fs.writeFileSync(attrsPath, ATTRS_XML);
      }
      return mod;
    },
  ]);

  return config;
}

module.exports = createRunOncePlugin(withSamsungLockWidget, 'withSamsungLockWidget', '1.0.0');
