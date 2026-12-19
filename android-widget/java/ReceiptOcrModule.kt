package com.trankien.expensemanager.widget

import android.app.Activity
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

class ReceiptOcrModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  companion object {
    private const val PICK_IMAGE_REQUEST = 41027
    @Volatile
    var pendingWidgetAction: String? = null
    @Volatile
    private var activeContext: ReactApplicationContext? = null

    fun onWidgetActionIntent(intent: Intent?) {
      val action = intent?.getStringExtra("widget_action") ?: return
      if (action.isBlank()) return
      pendingWidgetAction = action
      // Clear extra so configuration changes don't re-trigger it.
      intent.removeExtra("widget_action")
      val ctx = activeContext ?: return
      try {
        if (ctx.hasActiveReactInstance()) {
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("ChiTieuWidgetAction", action)
        }
      } catch (_: Throwable) {
        // Pending action remains queued for consumePendingAction().
      }
    }
  }

  private var pickPromise: Promise? = null

  private val activityListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != PICK_IMAGE_REQUEST) return
      val promise = pickPromise ?: return
      pickPromise = null
      if (resultCode != Activity.RESULT_OK || data?.data == null) {
        promise.resolve(null)
        return
      }
      val uri = data.data!!
      try {
        try {
          reactContext.contentResolver.takePersistableUriPermission(
            uri,
            Intent.FLAG_GRANT_READ_URI_PERMISSION
          )
        } catch (_: Throwable) {
          // Non-persistable URI from gallery/picker is fine for immediate OCR.
        }
        val dims = readImageDimensions(uri)
        val result = Arguments.createMap().apply {
          putString("uri", uri.toString())
          putInt("width", dims.first)
          putInt("height", dims.second)
        }
        promise.resolve(result)
      } catch (e: Throwable) {
        promise.reject("PICK_IMAGE_ERROR", e.message, e)
      }
    }
  }

  init {
    activeContext = reactContext
    reactContext.addActivityEventListener(activityListener)
  }

  override fun getName(): String = "ChiTieuReceiptOcr"

  override fun invalidate() {
    super.invalidate()
    reactContext.removeActivityEventListener(activityListener)
    if (activeContext === reactContext) activeContext = null
  }

  @ReactMethod
  fun consumePendingAction(promise: Promise) {
    val action = pendingWidgetAction
    pendingWidgetAction = null
    promise.resolve(action)
  }

  @ReactMethod
  fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {
    // Required for RN NativeEventEmitter compatibility.
  }

  @ReactMethod
  fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) {
    // Required for RN NativeEventEmitter compatibility.
  }

  @ReactMethod
  fun pickImage(promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "Không tìm thấy màn hình ứng dụng")
      return
    }
    pickPromise?.resolve(null)
    pickPromise = promise
    try {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "image/*"
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      activity.startActivityForResult(intent, PICK_IMAGE_REQUEST)
    } catch (_: Throwable) {
      try {
        val fallback = Intent(Intent.ACTION_GET_CONTENT).apply {
          type = "image/*"
        }
        activity.startActivityForResult(Intent.createChooser(fallback, "Chọn ảnh biên lai"), PICK_IMAGE_REQUEST)
      } catch (e: Throwable) {
        pickPromise = null
        promise.reject("PICK_IMAGE_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun recognizeReceipt(
    uriString: String,
    amountBoxJson: String?,
    noteBoxJson: String?,
    promise: Promise
  ) {
    try {
      val uri = Uri.parse(uriString)
      val image = InputImage.fromFilePath(reactContext, uri)
      val imgW = max(1, image.width).toFloat()
      val imgH = max(1, image.height).toFloat()

      val amountBox = parseBox(amountBoxJson)
      val noteBox = parseBox(noteBoxJson)

      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { visionText ->
          val lines = mutableListOf<NormLine>()
          for (block in visionText.textBlocks) {
            for (line in block.lines) {
              val rect = line.boundingBox ?: continue
              lines.add(
                NormLine(
                  text = line.text.trim(),
                  left = rect.left / imgW,
                  top = rect.top / imgH,
                  right = rect.right / imgW,
                  bottom = rect.bottom / imgH
                )
              )
            }
          }
          lines.sortWith(compareBy<NormLine> { it.top }.thenBy { it.left })

          var usedTemplate = false
          var amountText = ""
          var noteText = ""

          if (amountBox != null) {
            val matched = lines.filter { overlapRatio(it, amountBox) >= 0.25f }
            if (matched.isNotEmpty()) {
              usedTemplate = true
              amountText = extractMoneyDigits(matched.joinToString(" ") { it.text })
            }
          }
          if (noteBox != null) {
            val matched = lines.filter { overlapRatio(it, noteBox) >= 0.25f }
            if (matched.isNotEmpty()) {
              usedTemplate = true
              noteText = cleanNote(matched.joinToString(" ") { it.text })
            }
          }

          val fullText = lines.joinToString("\n") { it.text }
          if (amountText.isEmpty()) {
            amountText = extractBestAmountFromFullText(lines)
          }
          if (noteText.isEmpty()) {
            noteText = extractNoteFromFullText(lines)
          }

          val result = Arguments.createMap().apply {
            putString("amount", amountText)
            putString("note", noteText)
            putString("rawText", fullText)
            putBoolean("usedTemplate", usedTemplate)
          }
          promise.resolve(result)
        }
        .addOnFailureListener { e ->
          promise.reject("OCR_FAILED", e.message, e)
        }
    } catch (e: Throwable) {
      promise.reject("OCR_ERROR", e.message, e)
    }
  }

  private data class NormBox(val x: Float, val y: Float, val w: Float, val h: Float)
  private data class NormLine(val text: String, val left: Float, val top: Float, val right: Float, val bottom: Float)

  private fun parseBox(json: String?): NormBox? {
    if (json.isNullOrBlank()) return null
    return try {
      val obj = JSONObject(json)
      val x = obj.optDouble("x", -1.0).toFloat()
      val y = obj.optDouble("y", -1.0).toFloat()
      val w = obj.optDouble("w", 0.0).toFloat()
      val h = obj.optDouble("h", 0.0).toFloat()
      if (x < 0f || y < 0f || w <= 0.02f || h <= 0.02f) null else NormBox(x, y, w, h)
    } catch (_: Throwable) {
      null
    }
  }

  private fun overlapRatio(line: NormLine, box: NormBox): Float {
    val ix1 = max(line.left, box.x)
    val iy1 = max(line.top, box.y)
    val ix2 = min(line.right, box.x + box.w)
    val iy2 = min(line.bottom, box.y + box.h)
    if (ix2 <= ix1 || iy2 <= iy1) return 0f
    val interArea = (ix2 - ix1) * (iy2 - iy1)
    val lineArea = max(0.00001f, (line.right - line.left) * (line.bottom - line.top))
    return interArea / lineArea
  }

  private fun extractMoneyDigits(text: String): String {
    // Match formatted Vietnamese currency like 185,000 / 185.000 / 1.250.000 VND
    val formatted = Regex("""\d{1,3}(?:[.,]\d{3})+""").findAll(text).map {
      it.value.replace(".", "").replace(",", "")
    }.filter { it.length in 4..12 }.toList()
    if (formatted.isNotEmpty()) {
      return formatted.maxByOrNull { it.toLongOrNull() ?: 0L } ?: ""
    }
    val plain = Regex("""\d{4,10}""").find(text)?.value ?: ""
    return plain
  }

  private fun extractBestAmountFromFullText(lines: List<NormLine>): String {
    // Prefer lines with VND / đ / d or formatted thousand separators in upper 60% of receipt.
    val currencyRegex = Regex("""(?i)(\d{1,3}(?:[.,]\d{3})+)\s*(vnd|vnđ|đ|d)?""")
    val candidates = mutableListOf<Pair<Int, String>>()
    for (line in lines) {
      val hasCurrency = line.text.contains("VND", ignoreCase = true) ||
        line.text.contains("đ", ignoreCase = true) ||
        line.text.contains("VNĐ", ignoreCase = true)
      for (m in currencyRegex.findAll(line.text)) {
        val digits = m.groupValues[1].replace(".", "").replace(",", "")
        val num = digits.toLongOrNull() ?: continue
        if (num < 1000L || num > 999_000_000_000L) continue
        var score = 0
        if (hasCurrency) score += 50
        if (line.top < 0.55f) score += 25
        if ((line.bottom - line.top) > 0.028f) score += 20 // Larger font size = hero amount
        candidates.add(score to digits)
      }
    }
    return candidates.maxByOrNull { it.first }?.second ?: ""
  }

  private fun extractNoteFromFullText(lines: List<NormLine>): String {
    val triggers = listOf("nội dung", "noi dung", "lời nhắn", "loi nhan", "content", "message", "diễn giải", "dien giai")
    for (i in lines.indices) {
      val lower = lines[i].text.lowercase()
      if (triggers.any { lower.contains(it) }) {
        val afterColon = lines[i].text.substringAfter(":", "").trim()
        if (afterColon.length >= 2) return cleanNote(afterColon)
        if (i + 1 < lines.size) return cleanNote(lines[i + 1].text)
      }
    }
    return ""
  }

  private fun cleanNote(raw: String): String {
    return raw
      .replace(Regex("""(?i)^(nội dung|noi dung|lời nhắn|loi nhan|content|diễn giải)\s*:?\s*"""), "")
      .replace(Regex("""\s+"""), " ")
      .trim()
      .take(160)
  }

  private fun readImageDimensions(uri: Uri): Pair<Int, Int> {
    val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    reactContext.contentResolver.openInputStream(uri)?.use { stream ->
      BitmapFactory.decodeStream(stream, null, opts)
    }
    return Pair(max(1, opts.outWidth), max(1, opts.outHeight))
  }
}
