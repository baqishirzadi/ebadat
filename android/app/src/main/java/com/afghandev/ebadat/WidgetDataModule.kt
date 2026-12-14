package com.afghandev.ebadat

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class WidgetDataModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "WidgetDataModule"

  @ReactMethod
  fun setSnapshot(json: String, promise: Promise) {
    try {
      val context = reactContext.applicationContext
      WidgetDataStore.save(context, json)
      WidgetRefreshScheduler.scheduleFromSnapshotJson(context, json)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("widget_snapshot_save_failed", error)
    }
  }

  @ReactMethod
  fun getSnapshot(promise: Promise) {
    try {
      promise.resolve(WidgetDataStore.read(reactContext.applicationContext))
    } catch (error: Exception) {
      promise.reject("widget_snapshot_read_failed", error)
    }
  }

  @ReactMethod
  fun reloadWidget(promise: Promise) {
    try {
      val context = reactContext.applicationContext
      WidgetReloadHelper.reloadPrayerWidget(context)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("widget_reload_failed", error)
    }
  }
}
