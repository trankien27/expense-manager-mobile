package com.trankien.expensemanager.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
import android.widget.RemoteViews
import com.trankien.expensemanager.MainActivity
import com.trankien.expensemanager.R
import org.json.JSONArray
import org.json.JSONObject

class ChiTieuWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    for (widgetId in appWidgetIds) {
      renderWidget(context, appWidgetManager, widgetId)
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == AppWidgetManager.ACTION_APPWIDGET_UPDATE) {
      updateAllWidgets(context)
    }
  }

  companion object {
    const val PREFS_NAME = "chi_tieu_widget_prefs"
    const val KEY_PAYLOAD = "widget_payload_v1"

    fun updateAllWidgets(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, ChiTieuWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      for (id in ids) {
        renderWidget(context, manager, id)
      }
    }

    private fun safeColor(hex: String?, fallback: Int): Int {
      if (hex.isNullOrBlank()) return fallback
      return try {
        Color.parseColor(hex)
      } catch (_: Throwable) {
        fallback
      }
    }

    fun buildRemoteViews(context: Context, widgetId: Int): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.widget_chi_tieu)

      // Tap anywhere on widget to launch the app.
      val launchIntent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pendingIntent = PendingIntent.getActivity(
        context,
        widgetId,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

      // Tap "Quét biên lai" button to launch directly into receipt picker -> OCR -> auto-filled entry.
      val scanIntent = Intent(context, MainActivity::class.java).apply {
        action = "com.trankien.expensemanager.ACTION_SCAN_RECEIPT"
        putExtra("widget_action", "scan_receipt")
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
      val scanPendingIntent = PendingIntent.getActivity(
        context,
        widgetId + 20000,
        scanIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_scan_btn, scanPendingIntent)

      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_PAYLOAD, null)

      if (raw.isNullOrBlank()) {
        views.setTextViewText(R.id.widget_fund_name, "Chi tiêu gia đình")
        views.setTextViewText(R.id.widget_month, "Chưa đồng bộ")
        views.setTextViewText(R.id.widget_balance, "—")
        views.setTextViewText(R.id.widget_expense, "—")
        views.setTextViewText(R.id.widget_updated, "Mở app để cập nhật")
        views.setImageViewBitmap(R.id.widget_donut, renderDonutBitmap(emptyList(), Color.parseColor("#4C9AF0"), Color.parseColor("#1B2A3D")))
        hideAllLegendRows(views)
        return views
      }

      try {
        val json = JSONObject(raw)
        val fundName = json.optString("fundName", "Chi tiêu gia đình")
        val monthLabel = json.optString("monthLabel", "")
        val balance = json.optString("totalBalance", "0 ₫")
        val expense = json.optString("totalExpense", "0 ₫")
        val updatedAt = json.optString("updatedAt", "")
        val accent = safeColor(json.optString("accentColor"), Color.parseColor("#4C9AF0"))
        val ink = safeColor(json.optString("inkColor"), Color.parseColor("#1B2A3D"))
        val danger = safeColor(json.optString("dangerColor"), Color.parseColor("#D9446C"))

        views.setTextViewText(R.id.widget_fund_name, fundName)
        views.setTextViewText(R.id.widget_month, monthLabel)
        views.setTextViewText(R.id.widget_balance, balance)
        views.setTextViewText(R.id.widget_expense, expense)
        views.setTextViewText(R.id.widget_updated, if (updatedAt.isNotEmpty()) "Cập nhật $updatedAt" else "")
        views.setTextColor(R.id.widget_balance, ink)
        views.setTextColor(R.id.widget_expense, danger)
        views.setInt(R.id.widget_accent_dot, "setColorFilter", accent)

        val slices = parseCategories(json.optJSONArray("categories"))
        views.setImageViewBitmap(R.id.widget_donut, renderDonutBitmap(slices, accent, ink))

        val rowIds = arrayOf(
          Triple(R.id.legend_row_1, R.id.legend_dot_1, Pair(R.id.legend_name_1, R.id.legend_pct_1)),
          Triple(R.id.legend_row_2, R.id.legend_dot_2, Pair(R.id.legend_name_2, R.id.legend_pct_2)),
          Triple(R.id.legend_row_3, R.id.legend_dot_3, Pair(R.id.legend_name_3, R.id.legend_pct_3)),
          Triple(R.id.legend_row_4, R.id.legend_dot_4, Pair(R.id.legend_name_4, R.id.legend_pct_4))
        )

        if (slices.isEmpty()) {
          hideAllLegendRows(views)
          views.setViewVisibility(R.id.legend_empty, View.VISIBLE)
        } else {
          views.setViewVisibility(R.id.legend_empty, View.GONE)
          for (i in rowIds.indices) {
            val (rowId, dotId, textIds) = rowIds[i]
            if (i < slices.size) {
              val item = slices[i]
              views.setViewVisibility(rowId, View.VISIBLE)
              views.setInt(dotId, "setColorFilter", item.color)
              views.setTextViewText(textIds.first, item.name)
              views.setTextViewText(textIds.second, "${item.percent}%")
              views.setTextColor(textIds.first, ink)
            } else {
              views.setViewVisibility(rowId, View.GONE)
            }
          }
        }
      } catch (_: Throwable) {
        views.setTextViewText(R.id.widget_updated, "Chạm để mở app")
      }

      return views
    }

    private fun renderWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
      manager.updateAppWidget(widgetId, buildRemoteViews(context, widgetId))
    }

    private fun hideAllLegendRows(views: RemoteViews) {
      views.setViewVisibility(R.id.legend_row_1, View.GONE)
      views.setViewVisibility(R.id.legend_row_2, View.GONE)
      views.setViewVisibility(R.id.legend_row_3, View.GONE)
      views.setViewVisibility(R.id.legend_row_4, View.GONE)
      views.setViewVisibility(R.id.legend_empty, View.VISIBLE)
    }

    private data class Slice(val name: String, val percent: Int, val color: Int)

    private fun parseCategories(array: JSONArray?): List<Slice> {
      if (array == null || array.length() == 0) return emptyList()
      val result = mutableListOf<Slice>()
      for (i in 0 until minOf(array.length(), 5)) {
        val obj = array.optJSONObject(i) ?: continue
        val name = obj.optString("name", "Khác")
        val pct = obj.optInt("percent", 0)
        val color = safeColor(obj.optString("color"), Color.parseColor("#4C9AF0"))
        if (pct > 0) result.add(Slice(name, pct, color))
      }
      return result
    }

    private fun renderDonutBitmap(slices: List<Slice>, accentColor: Int, inkColor: Int): Bitmap {
      val size = 240
      val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      val strokeWidth = 34f
      val pad = strokeWidth / 2f + 10f
      val oval = RectF(pad, pad, size - pad, size - pad)

      val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        this.strokeWidth = strokeWidth
        color = Color.argb(36, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
      }
      canvas.drawOval(oval, trackPaint)

      if (slices.isNotEmpty()) {
        val totalPct = slices.sumOf { it.percent }.coerceAtLeast(1)
        val slicePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
          style = Paint.Style.STROKE
          this.strokeWidth = strokeWidth
          strokeCap = Paint.Cap.BUTT
        }
        val gap = if (slices.size > 1) 3f else 0f
        var startAngle = -90f
        for (slice in slices) {
          val sweep = (slice.percent.toFloat() / totalPct.toFloat()) * 360f
          if (sweep > 0.5f) {
            slicePaint.color = slice.color
            canvas.drawArc(oval, startAngle + gap / 2f, (sweep - gap).coerceAtLeast(1f), false, slicePaint)
          }
          startAngle += sweep
        }
      }

      // Draw center label (top category percentage)
      val centerText = if (slices.isNotEmpty()) "${slices[0].percent}%" else "0%"
      val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = inkColor
        textSize = 42f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        textAlign = Paint.Align.CENTER
      }
      val metrics = textPaint.fontMetrics
      val centerY = size / 2f - (metrics.ascent + metrics.descent) / 2f - 8f
      canvas.drawText(centerText, size / 2f, centerY, textPaint)

      val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.argb(150, Color.red(inkColor), Color.green(inkColor), Color.blue(inkColor))
        textSize = 20f
        textAlign = Paint.Align.CENTER
      }
      val subLabel = if (slices.isNotEmpty()) "Top 1" else "Chưa chi"
      canvas.drawText(subLabel, size / 2f, centerY + 26f, subPaint)

      return bitmap
    }
  }
}
