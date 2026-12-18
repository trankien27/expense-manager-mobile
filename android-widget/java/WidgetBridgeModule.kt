package com.trankien.expensemanager.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil

class WidgetBridgeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ChiTieuWidget"

  @ReactMethod
  fun updateWidgetData(payloadJson: String) {
    try {
      val prefs = reactContext.getSharedPreferences(ChiTieuWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putString(ChiTieuWidgetProvider.KEY_PAYLOAD, payloadJson).apply()
      ChiTieuWidgetProvider.updateAllWidgets(reactContext)
    } catch (_: Throwable) {
      // Non-fatal widget sync failure.
    }
  }

  @ReactMethod
  fun requestPinWidget(promise: Promise) {
    UiThreadUtil.runOnUiThread {
      try {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
          promise.resolve(false)
          return@runOnUiThread
        }
        val hostContext: Context = reactContext.currentActivity ?: reactContext
        val manager = AppWidgetManager.getInstance(hostContext)
        val provider = ComponentName(hostContext, ChiTieuWidgetProvider::class.java)
        if (!manager.isRequestPinAppWidgetSupported) {
          promise.resolve(false)
          return@runOnUiThread
        }
        val extras = Bundle().apply {
          putParcelable(
            AppWidgetManager.EXTRA_APPWIDGET_PREVIEW,
            ChiTieuWidgetProvider.buildRemoteViews(hostContext, 0)
          )
        }
        val callbackIntent = Intent(hostContext, ChiTieuWidgetProvider::class.java).apply {
          action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
        }
        val successCallback = PendingIntent.getBroadcast(
          hostContext,
          1025,
          callbackIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val accepted = manager.requestPinAppWidget(provider, extras, successCallback)
        promise.resolve(accepted)
      } catch (e: Throwable) {
        promise.reject("WIDGET_PIN_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun openWidgetPermissionSettings(promise: Promise) {
    UiThreadUtil.runOnUiThread {
      try {
        val hostContext: Context = reactContext.currentActivity ?: reactContext
        // Try Xiaomi MIUI / HyperOS Other Permissions screen ("Lối tắt màn hình chính") first.
        val miuiIntent = Intent("miui.intent.action.APP_PERM_EDITOR").apply {
          setClassName(
            "com.miui.securitycenter",
            "com.miui.permcenter.permissions.PermissionsEditorActivity"
          )
          putExtra("extra_pkgname", hostContext.packageName)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
          hostContext.startActivity(miuiIntent)
          promise.resolve(true)
          return@runOnUiThread
        } catch (_: Throwable) {
          // Not MIUI/HyperOS — fall back to standard App Details settings.
        }
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.fromParts("package", hostContext.packageName, null)
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        hostContext.startActivity(fallback)
        promise.resolve(true)
      } catch (e: Throwable) {
        promise.resolve(false)
      }
    }
  }
}
