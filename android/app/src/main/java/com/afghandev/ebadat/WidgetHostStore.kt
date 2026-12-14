package com.afghandev.ebadat

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.os.Build
import android.util.Log
import android.util.SizeF
import org.json.JSONObject
import java.io.File

/**
 * Mirrors AppWidget host category (home vs lock-screen keyguard) into a plain
 * JSON file so the headless RN widget task can pick the right layout without
 * going through NativeModules (invisible on the new architecture).
 */
object WidgetHostStore {
  const val HOSTS_FILE_NAME = "ebadat_widget_hosts.json"
  const val HOST_HOME = "home_screen"
  const val HOST_KEYGUARD = "keyguard"
  private const val TAG = "WidgetHostStore"

  /**
   * Samsung lock/AOD hosts publish only `appWidgetSizes`. The RN widget library
   * reads the standard min/max keys and draws nothing when those are 0.
   */
  fun ensureRenderableSize(context: Context, widgetId: Int) {
    try {
      val manager = AppWidgetManager.getInstance(context)
      val options = manager.getAppWidgetOptions(widgetId)
      val minW = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
      val maxW = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)
      val minH = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
      val maxH = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)
      if (minW > 0 && maxW > 0 && minH > 0 && maxH > 0) return

      var width = 0
      var height = 0
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val sizes = options.getParcelableArrayList("appWidgetSizes", SizeF::class.java)
        val size = sizes?.firstOrNull()
        if (size != null) {
          width = size.width.toInt()
          height = size.height.toInt()
        }
      }
      if (width <= 0) width = 137
      if (height <= 0) height = 61

      options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, width)
      options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, width)
      options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, height)
      options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, height)
      manager.updateAppWidgetOptions(widgetId, options)
    } catch (error: Exception) {
      Log.w(TAG, "Failed to seed widget size for $widgetId", error)
    }
  }

  fun ensureRenderableSize(context: Context, widgetIds: IntArray) {
    for (id in widgetIds) ensureRenderableSize(context, id)
  }

  fun record(context: Context, widgetId: Int): String {
    val category = resolveCategory(context, widgetId)
    val map = readMap(context)
    map[widgetId.toString()] = category
    writeMap(context, map)
    return category
  }

  fun recordAll(context: Context, widgetIds: IntArray) {
    if (widgetIds.isEmpty()) return
    val map = readMap(context)
    for (id in widgetIds) {
      map[id.toString()] = resolveCategory(context, id)
    }
    writeMap(context, map)
  }

  fun remove(context: Context, widgetIds: IntArray) {
    if (widgetIds.isEmpty()) return
    val map = readMap(context)
    var changed = false
    for (id in widgetIds) {
      if (map.remove(id.toString()) != null) changed = true
    }
    if (changed) writeMap(context, map)
  }

  fun read(context: Context, widgetId: Int): String? {
    return readMap(context)[widgetId.toString()]
  }

  fun hostsFile(context: Context): File {
    return File(context.filesDir, HOSTS_FILE_NAME)
  }

  private fun resolveCategory(context: Context, widgetId: Int): String {
    val provider = AppWidgetManager.getInstance(context).getAppWidgetInfo(widgetId)
    if (provider?.provider?.className?.endsWith(".PrayerTimesLockWidget") == true) {
      return HOST_KEYGUARD
    }

    val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId)
    val hostCategory = options.getInt(
      AppWidgetManager.OPTION_APPWIDGET_HOST_CATEGORY,
      AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN,
    )
    return if ((hostCategory and AppWidgetProviderInfo.WIDGET_CATEGORY_KEYGUARD) != 0) {
      HOST_KEYGUARD
    } else {
      HOST_HOME
    }
  }

  private fun readMap(context: Context): MutableMap<String, String> {
    val file = hostsFile(context)
    if (!file.exists() || file.length() == 0L) return mutableMapOf()
    return try {
      val json = JSONObject(file.readText(Charsets.UTF_8))
      val out = mutableMapOf<String, String>()
      val keys = json.keys()
      while (keys.hasNext()) {
        val key = keys.next()
        out[key] = json.optString(key, HOST_HOME)
      }
      out
    } catch (error: Exception) {
      Log.w(TAG, "Failed to read widget host map", error)
      mutableMapOf()
    }
  }

  private fun writeMap(context: Context, map: Map<String, String>) {
    try {
      val json = JSONObject()
      for ((key, value) in map) {
        json.put(key, value)
      }
      hostsFile(context).writeText(json.toString(), Charsets.UTF_8)
    } catch (error: Exception) {
      Log.w(TAG, "Failed to write widget host map", error)
    }
  }
}
