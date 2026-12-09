package com.afghandev.ebadat

import android.content.Context
import android.util.Log
import java.io.File

object WidgetDataStore {
  const val PREFS_NAME = "ebadat_widget"
  const val SNAPSHOT_KEY = "ebadat_widget_snapshot_v1"
  /** Mirrored JSON for the headless widget task (new arch cannot see the legacy module). */
  const val SNAPSHOT_FILE_NAME = "ebadat_widget_snapshot.json"
  private const val TAG = "WidgetDataStore"

  fun save(context: Context, json: String) {
    // commit() so a following widget reload cannot race and read the previous
    // snapshot (apply() is async and dropped the current-prayer highlight after
    // language switches, especially Dari ↔ Pashto).
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(SNAPSHOT_KEY, json)
      .commit()

    // Also write a plain file. Headless RNWidgetBackgroundTask on the new
    // architecture cannot reach WidgetDataModule via NativeModules, but it
    // can read this file through expo-file-system.
    try {
      snapshotFile(context).writeText(json, Charsets.UTF_8)
    } catch (error: Exception) {
      Log.w(TAG, "Failed to mirror widget snapshot file", error)
    }
  }

  fun read(context: Context): String? {
    val fromPrefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(SNAPSHOT_KEY, null)
    if (!fromPrefs.isNullOrBlank()) {
      // Older installs only had SharedPreferences; mirror once for headless reads.
      mirrorFileIfMissing(context, fromPrefs)
      return fromPrefs
    }

    return try {
      val file = snapshotFile(context)
      if (file.exists()) file.readText(Charsets.UTF_8).takeIf { it.isNotBlank() } else null
    } catch (error: Exception) {
      Log.w(TAG, "Failed to read widget snapshot file", error)
      null
    }
  }

  fun snapshotFile(context: Context): File {
    return File(context.filesDir, SNAPSHOT_FILE_NAME)
  }

  private fun mirrorFileIfMissing(context: Context, json: String) {
    try {
      val file = snapshotFile(context)
      if (!file.exists() || file.length() == 0L) {
        file.writeText(json, Charsets.UTF_8)
      }
    } catch (error: Exception) {
      Log.w(TAG, "Failed to backfill widget snapshot file", error)
    }
  }
}
