package com.trankien.expensemanager.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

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
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        promise.resolve(false)
        return
      }
      val manager = AppWidgetManager.getInstance(reactContext)
      val provider = ComponentName(reactContext, ChiTieuWidgetProvider::class.java)
      if (!manager.isRequestPinAppWidgetSupported) {
        promise.resolve(false)
        return
      }
      val accepted = manager.requestPinAppWidget(provider, null, null)
      promise.resolve(accepted)
    } catch (e: Throwable) {
      promise.reject("WIDGET_PIN_ERROR", e.message, e)
    }
  }
}
