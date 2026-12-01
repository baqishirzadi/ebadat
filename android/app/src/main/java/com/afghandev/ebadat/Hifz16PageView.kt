package com.afghandev.ebadat

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Bundle
import android.util.Log
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityNodeProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.uimanager.events.RCTEventEmitter
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * A fixed-row Indo-Pak mushaf page.  The previous JS layout measured every
 * visible line repeatedly, which made pages reflow on Android.  Canvas owns
 * shaping, fitting and drawing here, so one page is drawn in one native pass.
 */
class Hifz16PageView(context: Context) : View(context) {
  private data class Line(
    val number: Int,
    val type: String,
    val text: String,
    val centered: Boolean,
    val surah: Int?,
    val ayahStart: Int?,
    val ayahEnd: Int?,
  )

  private data class AyahHitTarget(
    val surah: Int,
    val ayah: Int,
    val bounds: RectF,
  )

  private data class MarginMark(
    val kind: String,
    val line: Int,
    val rukuInSurah: Int?,
    val ayahCount: Int?,
    val rukuInJuz: Int?,
    val label: String?,
  )

  private val arabicPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
  private val inkBounds = Rect()
  private val metaPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
  private val digitPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
  private val framePaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val highlightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    strokeJoin = Paint.Join.ROUND
    strokeCap = Paint.Cap.ROUND
  }
  private val ayahHitTargets = mutableListOf<AyahHitTarget>()
  private var lines: List<Line> = emptyList()
  private var marginMarks: List<MarginMark> = emptyList()
  private var pageNumber = 1
  private var juzNumber = 1
  private var headerSurahName = ""
  private var paperColor = Color.rgb(251, 247, 239)
  private var inkColor = Color.rgb(26, 46, 40)
  private var accentColor = Color.rgb(14, 107, 79)
  /** Outer gutter for ruku / rub — outside the gold frame (dp). */
  private val marksGutterDp = 36f
  private val outerPadDp = 6f
  /** Row-height fraction for the body. Prefs: small 0.46, medium 0.58. */
  private var bodyScale = 0.58f
  private val ayahMarkerRegex = Regex("﴿([٠-٩۰-۹0-9]+)﴾")
  private var highlightSurah: Int? = null
  private var highlightAyah: Int? = null
  private var surahHeadings: Map<Int, Pair<String, Int>> = emptyMap()
  private var touchDownX = 0f
  private var touchDownY = 0f
  private var touchMoved = false
  private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
  private var topInset = 0f
  private var bottomInset = 0f
  private var lineCount = 15
  private val indopakTypeface: Typeface = Typeface.createFromAsset(context.assets, "fonts/IndopakNastaleeq-QUL.ttf")
  private var maxTatweelPerWord = 4

  init {
    setWillNotDraw(false)
    isClickable = true
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    arabicPaint.typeface = indopakTypeface
    arabicPaint.isSubpixelText = true
    metaPaint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    digitPaint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    digitPaint.textAlign = Paint.Align.CENTER
  }

  fun setFontFamily(family: String?) {
    val next = indopakTypeface
    val cap = 4
    if (arabicPaint.typeface === next && maxTatweelPerWord == cap) return
    arabicPaint.typeface = next
    maxTatweelPerWord = cap
    invalidate()
  }

  fun setBodyScale(value: Float) {
    val next = value.coerceIn(0.34f, 0.80f).let { if (it <= 0f) 0.50f else it }
    if (abs(bodyScale - next) < 0.001f) return
    bodyScale = next
    invalidate()
  }

  fun setPageJson(raw: String?) {
    if (raw.isNullOrBlank()) return
    try {
      val page = JSONObject(raw)
      pageNumber = page.optInt("page", pageNumber)
      juzNumber = page.optInt("juz", juzNumber)
      headerSurahName = page.optString("headerSurahName", "")
      val parsed = mutableListOf<Line>()
      val source: JSONArray = page.optJSONArray("lines") ?: JSONArray()
      for (index in 0 until source.length()) {
        val item = source.optJSONObject(index) ?: continue
        val type = item.optString("type", "spacer")
        val rawText = item.optString("text", "")
        parsed += Line(
          number = item.optInt("line", index + 1),
          type = type,
          text = rawText,
          centered = item.optBoolean("centered", false),
          surah = item.optIntOrNull("surahNumber"),
          ayahStart = item.optIntOrNull("ayahStart"),
          ayahEnd = item.optIntOrNull("ayahEnd"),
        )
      }
      lines = parsed
      val marks = mutableListOf<MarginMark>()
      val markSource = page.optJSONArray("marginMarks") ?: JSONArray()
      for (index in 0 until markSource.length()) {
        val item = markSource.optJSONObject(index) ?: continue
        marks += MarginMark(
          kind = item.optString("kind", ""),
          line = item.optInt("line", 0),
          rukuInSurah = item.optIntOrNull("rukuInSurah"),
          ayahCount = item.optIntOrNull("ayahCount"),
          rukuInJuz = item.optIntOrNull("rukuInJuz"),
          label = item.optString("label", "").ifBlank { null },
        )
      }
      marginMarks = marks
      val headings = mutableMapOf<Int, Pair<String, Int>>()
      val headingSource = page.optJSONArray("surahHeadings") ?: JSONArray()
      for (index in 0 until headingSource.length()) {
        val item = headingSource.optJSONObject(index) ?: continue
        val surah = item.optInt("surah", 0)
        if (surah <= 0) continue
        headings[surah] = item.optString("revelation", "") to item.optInt("ayahCount", 0)
      }
      surahHeadings = headings
      contentDescription = "Hafiz page $pageNumber"
      invalidate()
    } catch (error: Exception) {
      // A malformed page must never take the reader down. The data integrity
      // check catches it during development and the previous page stays visible.
      Log.e(TAG, "setPageJson failed chars=${raw.length}", error)
    }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    accessibilityDelegate = object : AccessibilityDelegate() {
      override fun getAccessibilityNodeProvider(host: View): AccessibilityNodeProvider = ayahAccessibility
    }
    postInvalidateOnAnimation()
  }

  fun setPaperColor(value: String?) {
    paperColor = parseColor(value, paperColor)
    invalidate()
  }

  fun setInkColor(value: String?) {
    inkColor = parseColor(value, inkColor)
    invalidate()
  }

  fun setAccentColor(value: String?) {
    accentColor = parseColor(value, accentColor)
    invalidate()
  }

  fun setTopInset(value: Float) {
    topInset = max(0f, value) * resources.displayMetrics.density
    invalidate()
  }

  fun setBottomInset(value: Float) {
    bottomInset = max(0f, value) * resources.displayMetrics.density
    invalidate()
  }

  fun setLineCount(value: Int) {
    val normalized = value.coerceIn(1, 32)
    if (lineCount == normalized) return
    lineCount = normalized
    invalidate()
  }

  fun setActiveSurah(value: Int?) {
    if (highlightSurah == value) return
    highlightSurah = value
    invalidate()
  }

  fun setActiveAyah(value: Int?) {
    if (highlightAyah == value) return
    highlightAyah = value
    invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    try {
      drawPage(canvas)
    } catch (error: Exception) {
      Log.e(TAG, "onDraw page=$pageNumber lines=${lines.size} ${width}x$height", error)
    }
  }

  private fun drawPage(canvas: Canvas) {
    canvas.drawColor(paperColor)
    if (width <= 0 || height <= 0 || lines.isEmpty()) return

    val density = resources.displayMetrics.density
    val outerTop = topInset + 7f * density
    val outerBottom = height.toFloat() - bottomInset - 7f * density
    val marksGutter = marksGutterDp * density
    val outerPad = outerPadDp * density
    // Marks gutter sits left of the gold frame so ruku/ربع never collide with ayahs.
    val frameLeft = outerPad + marksGutter
    val frameRight = width.toFloat() - outerPad
    if (outerBottom <= outerTop || frameRight <= frameLeft) return

    val opening = pageNumber <= 2
    if (!opening) {
      framePaint.style = Paint.Style.STROKE
      framePaint.strokeWidth = max(1f, density)
      framePaint.color = Color.rgb(196, 163, 90)
      canvas.drawRect(frameLeft, outerTop, frameRight, outerBottom, framePaint)
    }

    val textTop = outerTop + 30f * density
    val textBottom = outerBottom - 5f * density
    val rowHeight = (textBottom - textTop) / lineCount.toFloat()
    if (rowHeight <= 0f) return
    // Pages 1–2 sit inside the dedication page's floral frame, which React
    // Native draws over this view. The insets must match Hifz16View's OPENING_* values.
    val textLeft = if (opening) OPENING_SIDE_INSET * density else frameLeft + 9f * density
    val textRight = if (opening) width - OPENING_SIDE_INSET * density else frameRight - 9f * density
    val textWidth = textRight - textLeft
    val normalLines = lines.filter { it.type == "ayah" && it.text.isNotBlank() }
    val fontSize = pageFontSize(normalLines, textWidth, rowHeight)
    // Both opening pages share page 2's block height, so the surah plaque and
    // the bismillah start at the same Y. Page 2 still keeps the extra gap
    // before its ayahs, and page 1 simply ends half a row higher.
    val openingRows = mutableMapOf<Int, Float>()
    if (opening) {
      val openingLines = lines.filter { it.type != "spacer" && it.text.isNotBlank() }
      val areaTop = topInset + OPENING_TEXT_TOP * density
      val areaBottom = height - bottomInset - OPENING_TEXT_BOTTOM * density
      var y = areaTop + ((areaBottom - areaTop) - OPENING_SHARED_ROWS * rowHeight) / 2f
      for (line in openingLines) {
        openingRows[line.number] = y
        y += openingRowSpan(line) * rowHeight
      }
    }
    metaPaint.color = accentColor
    metaPaint.textSize = 11f * resources.displayMetrics.scaledDensity
    val metaBaseline = if (opening) topInset + OPENING_META_BASELINE * density else outerTop + 19f * density
    val metaLeft = if (opening) textLeft else frameLeft + 8f * density
    val metaRight = if (opening) textRight else frameRight - 8f * density
    val metaMid = (metaLeft + metaRight) / 2f
    metaPaint.textAlign = Paint.Align.LEFT
    canvas.drawText(toArabicNumerals(pageNumber), metaLeft, metaBaseline, metaPaint)
    if (headerSurahName.isNotBlank()) {
      metaPaint.textAlign = Paint.Align.CENTER
      val nameSize = fitMetaText(headerSurahName, (metaRight - metaLeft) * 0.34f, metaPaint.textSize)
      metaPaint.textSize = nameSize
      canvas.drawText(headerSurahName, metaMid, metaBaseline, metaPaint)
      metaPaint.textSize = 11f * resources.displayMetrics.scaledDensity
    }
    metaPaint.textAlign = Paint.Align.RIGHT
    canvas.drawText("الجزء ${toArabicNumerals(juzNumber)}", metaRight, metaBaseline, metaPaint)
    if (!opening) {
      canvas.drawLine(frameLeft + 7f * density, outerTop + 25f * density, frameRight - 7f * density, outerTop + 25f * density, framePaint)
    }
    ayahHitTargets.clear()

    for (line in lines) {
      if (line.type == "spacer" || line.text.isBlank()) continue
      val top = openingRows[line.number] ?: (textTop + (line.number - 1).coerceIn(0, lineCount - 1) * rowHeight)
      val bottom = top + rowHeight

      val lineSize = when (line.type) {
        "surah_name" -> fontSize * 0.92f
        "basmallah" -> fontSize * 1.02f
        else -> fontSize
      }
      arabicPaint.textSize = lineSize
      arabicPaint.textScaleX = 1f
      arabicPaint.color = if (line.type == "ayah") inkColor else accentColor
      // Wider pause band so صلى / ط / م stay legible above the letters.
      val baseline = letterBaseline(top, rowHeight) + lineSize * 0.40f

      if (line.type == "surah_name") {
        if (opening) {
          drawOpeningNamePlaque(canvas, textLeft, textRight, top, bottom, density, outerBottom)
          val sideWidth = textWidth * 0.18f
          val sideSize = max(8f * density, min(11f * density, (bottom - top) * 0.42f))
          val meta = line.surah?.let { surahHeadings[it] }
          if (meta != null) {
            val (revelation, ayahCount) = meta
            if (revelation.isNotBlank()) {
              drawMetaFitted(canvas, revelation, textRight - sideWidth / 2f, baseline, sideWidth, sideSize, Paint.Align.CENTER)
            }
            if (ayahCount > 0) {
              // Meta/sans — Indopak's Arabic-Indic 1–9 are empty glyphs.
              drawMetaFitted(
                canvas,
                "آياتها ${toArabicNumerals(ayahCount)}",
                textLeft + sideWidth / 2f,
                baseline,
                sideWidth,
                sideSize,
                Paint.Align.CENTER,
              )
            }
          }
          drawFitted(canvas, line.text, (textLeft + textRight) / 2f, baseline, textWidth * 0.64f, lineSize, Paint.Align.CENTER)
        } else {
          drawHeadingBand(canvas, line, top, bottom, textLeft, textRight, baseline, lineSize, density, needsInlineBismillah(line), outerBottom)
        }
        continue
      }

      val fatihaBismillah = isFatihaBismillah(line)
      var centered = line.centered || line.type == "basmallah" || fatihaBismillah
      // Fatihah keeps every ayah centered; other pages still promote wide centered rows to justify.
      if (pageNumber != 1 && line.type == "ayah" && centered && !fatihaBismillah) {
        val natural = arabicPaint.measureText(line.text)
        // A short closing phrase stays centered at the page's normal size.
        if (natural >= textWidth * 0.55f) centered = false
      }
      arabicPaint.textAlign = if (centered) Paint.Align.CENTER else Paint.Align.RIGHT
      val stretched = when {
        line.type != "ayah" -> line.text
        maxTatweelPerWord == 0 -> line.text
        centered -> HifzKashidaPolicy.apply(line.text, 0)
        else -> stretchToWidth(line.text, textWidth)
      }
      val lifted = if (line.type == "ayah") prepareAyahLine(stretched) else PreparedAyah(stretched, emptyList(), emptyList(), emptyList())
      val text = lifted.text
      var drawBaseline = baseline
      arabicPaint.textScaleX = 1f
      if (text.isNotEmpty() && arabicPaint.measureText(text) > textWidth) {
        // Extra width comes off this row's font size. Keep the pause-band optical
        // drop so waqf marks stay readable after a width fit.
        fitAyahBySize(text, textWidth, lineSize)
        drawBaseline = letterBaseline(top, rowHeight) + lineSize * 0.40f
      }
      if (line.type == "ayah" && line.surah != null && text.isNotEmpty()) {
        drawAyahSpans(canvas, line, text, top, bottom, centered, textRight, density, outerBottom)
      }
      val originX = if (centered) (textLeft + textRight) / 2f else textRight
      if (text.isNotEmpty()) {
        canvas.drawText(text, originX, drawBaseline, arabicPaint)
        if (line.type == "ayah") {
          drawAyahOrnaments(canvas, text, originX, drawBaseline, centered, top, bottom, density)
        }
      }
      if (lifted.maddaAnchors.isNotEmpty()) {
        drawRaisedMarks(canvas, text, lifted.maddaAnchors, "\u0653", originX, drawBaseline, centered, 1.00f)
      }
      if (lifted.smallMeemAnchors.isNotEmpty()) {
        drawRaisedMarks(canvas, text, lifted.smallMeemAnchors, "\u06E2", originX, drawBaseline, centered, 1.22f, 0.72f)
      }
      if (lifted.columns.isNotEmpty()) {
        drawPauseColumns(canvas, lifted, originX, drawBaseline, centered, top)
      }
      arabicPaint.textScaleX = 1f
      arabicPaint.textSize = lineSize
    }

    drawMarginMarks(
      canvas = canvas,
      textTop = textTop,
      rowHeight = rowHeight,
      openingRows = openingRows,
      marginLeft = if (opening) max(outerPad, textLeft - marksGutter) else outerPad + density,
      marginRight = if (opening) textLeft - 4f * density else frameLeft - 2f * density,
      density = density,
    )
  }

  private fun fitMetaText(text: String, maxWidth: Float, baseSize: Float): Float {
    var size = baseSize
    val floor = baseSize * 0.72f
    while (size > floor) {
      metaPaint.textSize = size
      if (metaPaint.measureText(text) <= maxWidth) return size
      size -= 0.5f * resources.displayMetrics.scaledDensity
    }
    return floor
  }

  private fun ornamentDiameter(digitCount: Int, body: Float): Float {
    val density = resources.displayMetrics.density
    val ratio = when {
      digitCount >= 3 -> 1.15f
      digitCount == 2 -> 1.05f
      else -> 0.95f
    }
    return max(16f * density, min(30f * density, body * ratio))
  }

  private fun drawAyahOrnaments(
    canvas: Canvas,
    text: String,
    originX: Float,
    baseline: Float,
    centered: Boolean,
    top: Float,
    bottom: Float,
    density: Float,
  ) {
    val matches = ayahMarkerRegex.findAll(text).toList()
    if (matches.isEmpty()) return
    val measured = arabicPaint.measureText(text)
    val rightEdge = if (centered) originX + measured / 2f else originX
    for (match in matches) {
      val start = match.range.first
      val end = match.range.last + 1
      val toEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, end)
      val toStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, start)
      val markerWidth = abs(toEnd - toStart)
      val markerRight = rightEdge - min(toStart, toEnd)
      val centerX = markerRight - markerWidth / 2f
      val digits = match.groupValues[1]
      val diameter = ornamentDiameter(digits.length, arabicPaint.textSize)
      // Sit with the letter body (smaller offset = lower on screen with ayah drop).
      val midY = (baseline - arabicPaint.textSize * 0.08f)
        .coerceIn(top + diameter / 2f + density, bottom - diameter / 2f - density)
      val rect = RectF(centerX - diameter / 2f, midY - diameter / 2f, centerX + diameter / 2f, midY + diameter / 2f)
      highlightPaint.style = Paint.Style.FILL
      highlightPaint.color = Color.argb(235, 255, 255, 255)
      canvas.drawOval(rect, highlightPaint)
      highlightPaint.color = Color.argb(40, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
      canvas.drawOval(rect, highlightPaint)
      highlightPaint.style = Paint.Style.STROKE
      highlightPaint.strokeWidth = max(1.2f, density)
      highlightPaint.color = accentColor
      canvas.drawOval(rect.insetCopy(0.7f * density), highlightPaint)
      val digitSize = diameter * (if (digits.length >= 3) 0.44f else if (digits.length == 2) 0.52f else 0.62f)
      digitPaint.color = accentColor
      digitPaint.textSize = digitSize
      val digitBaseline = midY - (digitPaint.descent() + digitPaint.ascent()) / 2f
      canvas.drawText(digits, centerX, digitBaseline, digitPaint)
    }
  }

  private fun RectF.insetCopy(amount: Float): RectF =
    RectF(left + amount, top + amount, right - amount, bottom - amount)

  private fun drawMarginMarks(
    canvas: Canvas,
    textTop: Float,
    rowHeight: Float,
    openingRows: Map<Int, Float>,
    marginLeft: Float,
    marginRight: Float,
    density: Float,
  ) {
    if (marginRight <= marginLeft + 8f || marginMarks.isEmpty()) return
    val width = marginRight - marginLeft
    val grouped = marginMarks.filter { it.line >= 1 }.groupBy { it.line }
    for ((lineNumber, marks) in grouped) {
      val top = openingRows[lineNumber] ?: (textTop + (lineNumber - 1).coerceIn(0, lineCount - 1) * rowHeight)
      val bottom = top + rowHeight
      var y = top + 2f * density
      for (mark in marks) {
        val height = min(rowHeight - 2f * density, if (mark.kind == "ruku") 40f * density else 18f * density)
        val box = RectF(marginLeft, y, marginRight, y + height)
        if (mark.kind == "ruku") {
          drawRukuMark(canvas, mark, box)
        } else if (mark.kind == "rub" && !mark.label.isNullOrBlank()) {
          drawRubMark(canvas, mark.label, box)
        }
        y += height + 2f * density
        if (y > bottom - 4f * density) break
      }
    }
  }

  private fun drawRukuMark(canvas: Canvas, mark: MarginMark, box: RectF) {
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    val scaled = resources.displayMetrics.scaledDensity
    val h = box.height()
    val ainSize = min(box.width() * 0.92f, h * 0.40f)
    val small = max(8.5f * scaled, min(ainSize * 0.48f, h * 0.18f))
    val cx = box.centerX()
    // Non-overlapping slots; baseline = slotMid − (ascent+descent)/2.
    fun drawInSlot(text: String, size: Float, slotTop: Float, slotBottom: Float) {
      metaPaint.textSize = size
      val mid = (slotTop + slotBottom) / 2f
      val baseline = mid - (metaPaint.descent() + metaPaint.ascent()) / 2f
      canvas.drawText(text, cx, baseline, metaPaint)
    }
    drawInSlot(toArabicNumerals(mark.rukuInSurah ?: 0), small, box.top, box.top + h * 0.18f)
    drawInSlot("ع", ainSize, box.top + h * 0.20f, box.top + h * 0.56f)
    drawInSlot(toArabicNumerals(mark.ayahCount ?: 0), small, box.top + h * 0.58f, box.top + h * 0.76f)
    drawInSlot(toArabicNumerals(mark.rukuInJuz ?: 0), small, box.top + h * 0.78f, box.bottom)
  }

  private fun drawRubMark(canvas: Canvas, label: String, box: RectF) {
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    metaPaint.textSize = max(10f * resources.displayMetrics.scaledDensity, min(14f * resources.displayMetrics.scaledDensity, box.height() * 0.58f))
    val baseline = box.centerY() - (metaPaint.descent() + metaPaint.ascent()) / 2f
    canvas.drawText(label, box.centerX(), baseline, metaPaint)
  }

  /** Al-Fatiha's first ayah is the bismillah. It stays centered at its natural width. */
  private fun isFatihaBismillah(line: Line): Boolean =
    pageNumber == 1 && line.type == "ayah" && line.surah == 1 && line.ayahStart == 1 && line.ayahEnd == 1

  private fun openingRowSpan(line: Line): Float =
    if (line.type == "basmallah") 1f + OPENING_BASMALLAH_GAP else 1f

  /** Surah headings that the fixed-line source left without their own bismillah row. */
  private fun needsInlineBismillah(line: Line): Boolean {
    if (line.type != "surah_name") return false
    val surah = line.surah ?: return false
    if (surah == 1 || surah == 9) return false
    val index = lines.indexOf(line)
    val next = lines.drop(index + 1).firstOrNull { it.type != "spacer" && it.text.isNotBlank() }
    return next?.type != "basmallah"
  }

  /**
   * Standard mushaf heading. The name and, when the source has no bismillah
   * row, the bismillah each keep a normal glyph size. Width is recovered by
   * lowering text size, then by a tiny horizontal scale that never goes below 0.92.
   */
  private fun drawHeadingBand(
    canvas: Canvas,
    line: Line,
    top: Float,
    bottom: Float,
    textLeft: Float,
    textRight: Float,
    baseline: Float,
    baseSize: Float,
    density: Float,
    withBismillah: Boolean,
    frameBottom: Float,
  ) {
    val drop = opticalDrop(bottom - top)
    val ruleGap = 1.5f * density
    // Extra room under the bismillah so yeh and meem do not sit on the stroke.
    val bandBottom = min(bottom - ruleGap + drop + 4f * density, frameBottom - ruleGap)
    val band = RectF(
      textLeft,
      top + ruleGap + drop,
      textRight,
      bandBottom,
    )
    val radius = 7f * density
    highlightPaint.style = Paint.Style.FILL
    highlightPaint.color = Color.argb(28, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
    canvas.drawRoundRect(band, radius, radius, highlightPaint)
    framePaint.style = Paint.Style.STROKE
    framePaint.strokeWidth = max(1f, density)
    framePaint.color = accentColor
    canvas.drawRoundRect(band, radius, radius, framePaint)
    framePaint.color = Color.rgb(196, 163, 90)
    framePaint.strokeWidth = max(1f, 0.6f * density)
    canvas.drawLine(band.left + 10f * density, band.top - 1.5f * density, band.right - 10f * density, band.top - 1.5f * density, framePaint)
    canvas.drawLine(band.left + 10f * density, band.bottom + 1.5f * density, band.right - 10f * density, band.bottom + 1.5f * density, framePaint)
    arabicPaint.color = accentColor
    val meta = line.surah?.let { surahHeadings[it] }
    val sideWidth = band.width() * 0.18f
    val sideSize = max(8f * density, min(11f * density, (band.bottom - band.top) * 0.38f))
    if (meta != null) {
      val (revelation, ayahCount) = meta
      if (revelation.isNotBlank()) {
        drawMetaFitted(canvas, revelation, band.right - sideWidth / 2f, baseline, sideWidth, sideSize, Paint.Align.CENTER)
      }
      if (ayahCount > 0) {
        // Meta/sans — Indopak's Arabic-Indic 1–9 are empty glyphs.
        drawMetaFitted(
          canvas,
          "آياتها ${toArabicNumerals(ayahCount)}",
          band.left + sideWidth / 2f,
          baseline,
          sideWidth,
          sideSize,
          Paint.Align.CENTER,
        )
      }
    }
    val centerLeft = band.left + sideWidth + 2f * density
    val centerRight = band.right - sideWidth - 2f * density
    val centerWidth = max(8f, centerRight - centerLeft)
    if (!withBismillah) {
      drawFitted(canvas, line.text, (centerLeft + centerRight) / 2f, baseline, centerWidth, baseSize, Paint.Align.CENTER)
      return
    }
    val nameWidth = centerWidth * 0.38f
    val bismWidth = centerWidth - nameWidth - 6f * density
    drawFitted(canvas, line.text, centerRight, baseline, nameWidth, baseSize, Paint.Align.RIGHT)
    drawFitted(canvas, INLINE_BISMILLAH, centerLeft + bismWidth / 2f, baseline, bismWidth, baseSize, Paint.Align.CENTER)
  }

  /** Gold plaque under the surah name inside the opening mihrab. */
  private fun drawOpeningNamePlaque(
    canvas: Canvas,
    textLeft: Float,
    textRight: Float,
    top: Float,
    bottom: Float,
    density: Float,
    frameBottom: Float,
  ) {
    val width = textRight - textLeft
    val drop = opticalDrop(bottom - top)
    val plaque = RectF(
      textLeft + width * 0.18f,
      top + density + drop,
      textRight - width * 0.18f,
      min(bottom - density + drop, frameBottom),
    )
    highlightPaint.style = Paint.Style.FILL
    highlightPaint.color = Color.argb(36, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
    val path = plaquePath(plaque, 8f * density)
    canvas.drawPath(path, highlightPaint)
    framePaint.style = Paint.Style.STROKE
    framePaint.strokeWidth = max(1f, 0.9f * density)
    framePaint.color = Color.rgb(196, 163, 90)
    canvas.drawPath(path, framePaint)
  }

  private fun plaquePath(plaque: RectF, notch: Float): Path = Path().apply {
    moveTo(plaque.left + notch, plaque.top)
    lineTo(plaque.right - notch, plaque.top)
    lineTo(plaque.right, plaque.centerY())
    lineTo(plaque.right - notch, plaque.bottom)
    lineTo(plaque.left + notch, plaque.bottom)
    lineTo(plaque.left, plaque.centerY())
    close()
  }

  /** Shrink text size down to 72%, then scale horizontally no lower than 0.92. Leaves the paint fitted. */
  private fun applyFit(text: String, available: Float, baseSize: Float) {
    var size = baseSize
    val floor = baseSize * 0.72f
    arabicPaint.textScaleX = 1f
    arabicPaint.textSize = size
    while (size > floor && arabicPaint.measureText(text) > available) {
      size -= resources.displayMetrics.scaledDensity
      arabicPaint.textSize = size
    }
    val measured = arabicPaint.measureText(text)
    if (measured > available) {
      arabicPaint.textScaleX = (available / max(1f, measured)).coerceIn(0.92f, 1f)
    }
  }

  /** Shrink text size down to 72%, then scale horizontally no lower than 0.92. */
  private fun drawFitted(
    canvas: Canvas,
    text: String,
    x: Float,
    baseline: Float,
    available: Float,
    baseSize: Float,
    align: Paint.Align,
  ) {
    arabicPaint.textAlign = align
    applyFit(text, available, baseSize)
    canvas.drawText(text, x, baseline, arabicPaint)
    arabicPaint.textScaleX = 1f
    arabicPaint.textSize = baseSize
  }

  /** Side notes (آياتها / مكية) — never Indopak; its U+0661–9 glyphs are empty. */
  private fun drawMetaFitted(
    canvas: Canvas,
    text: String,
    x: Float,
    baseline: Float,
    available: Float,
    baseSize: Float,
    align: Paint.Align,
  ) {
    val savedSize = metaPaint.textSize
    val savedAlign = metaPaint.textAlign
    val savedColor = metaPaint.color
    metaPaint.color = accentColor
    metaPaint.textAlign = align
    var size = baseSize
    metaPaint.textSize = size
    while (size > 7f && metaPaint.measureText(text) > available) {
      size -= 0.5f
      metaPaint.textSize = size
    }
    canvas.drawText(text, x, baseline, metaPaint)
    metaPaint.textSize = savedSize
    metaPaint.textAlign = savedAlign
    metaPaint.color = savedColor
  }

  /** Paint and hit-test each ayah span while shaping the complete Arabic row in context. */
  private fun drawAyahSpans(
    canvas: Canvas,
    line: Line,
    text: String,
    top: Float,
    bottom: Float,
    centered: Boolean,
    textRight: Float,
    density: Float,
    frameBottom: Float,
  ) {
    val surah = line.surah ?: return
    val spans = HifzAyahSegments.split(text, line.ayahStart, line.ayahEnd)
    if (spans.isEmpty()) return

    val measuredWidth = arabicPaint.measureText(text)
    // Advance is measured inside the shaped line, so kashida stays in the same
    // boxes as the glyphs. Isolated substring widths drift.
    val shapedWidths = spans.map { span ->
      val toEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, span.end)
      val toStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, span.start)
      abs(toEnd - toStart)
    }
    val shapedSum = shapedWidths.sum()
    val segmentWidths = if (shapedSum > 1f && abs(shapedSum - measuredWidth) <= measuredWidth * 0.25f) {
      shapedWidths
    } else {
      val isolated = spans.map { span -> arabicPaint.measureText(text.substring(span.start, span.end)) }
      val isolatedSum = max(1f, isolated.sum())
      isolated.map { it * measuredWidth / isolatedSum }
    }
    val center = width / 2f
    var cursorRight = if (centered) center + measuredWidth / 2f else textRight
    // The band follows the glyph ink. Advance is wider than the ink, so the old
    // box ran past the last letter. Hit testing still uses the advance.
    val hitPad = 2f * density
    val side = 4f * density
    val drop = opticalDrop(bottom - top)
    val visualBottom = min(bottom + drop, frameBottom)
    val highlights = mutableListOf<RectF>()
    val ink = Rect()

    for ((index, span) in spans.withIndex()) {
      val spanWidth = max(0f, segmentWidths[index])
      val spanLeft = cursorRight - spanWidth
      val hitBounds = RectF(spanLeft - hitPad, top, cursorRight + hitPad, bottom)
      if (highlightSurah == surah && highlightAyah == span.ayah && span.end > span.start) {
        arabicPaint.getTextBounds(text, span.start, span.end, ink)
        val advance = max(spanWidth, arabicPaint.measureText(text, span.start, span.end))
        // Bounds are measured from the left of the run. The right-aligned draw
        // point is cursorRight, so the ink's right edge stays on that point.
        val originLeft = cursorRight - advance
        val visual = RectF(
          originLeft + ink.left - side,
          top + drop,
          originLeft + ink.right + side,
          visualBottom,
        )
        if (visual.width() > density && visual.height() > density) {
          val previous = highlights.lastOrNull()
          if (
            previous != null &&
            abs(previous.top - visual.top) < 1f &&
            visual.right >= previous.left - density
          ) {
            previous.left = min(previous.left, visual.left)
            previous.right = max(previous.right, visual.right)
          } else {
            highlights += visual
          }
        }
      }
      ayahHitTargets += AyahHitTarget(surah, span.ayah, hitBounds)
      cursorRight = spanLeft
    }
    highlights.forEach { drawAyahHighlight(canvas, it, density) }
  }

  /** Light mint band. The border is drawn inside the fill so it cannot meet the next line. */
  private fun drawAyahHighlight(canvas: Canvas, rect: RectF, density: Float) {
    val radius = 6f * density
    highlightPaint.style = Paint.Style.FILL
    highlightPaint.color = Color.argb(100, 184, 230, 204)
    canvas.drawRoundRect(rect, radius, radius, highlightPaint)
    val stroke = 1.25f * density
    val border = RectF(
      rect.left + stroke / 2f,
      rect.top + stroke / 2f,
      rect.right - stroke / 2f,
      rect.bottom - stroke / 2f,
    )
    if (border.width() <= stroke || border.height() <= stroke) return
    highlightPaint.style = Paint.Style.STROKE
    highlightPaint.strokeWidth = stroke
    highlightPaint.color = Color.argb(210, 36, 140, 100)
    canvas.drawRoundRect(border, max(0f, radius - stroke / 2f), max(0f, radius - stroke / 2f), highlightPaint)
  }

  private fun pageFontSize(pageLines: List<Line>, textWidth: Float, rowHeight: Float): Float {
    val scaled = resources.displayMetrics.scaledDensity
    val preferred = min(rowHeight * bodyScale, min(rowHeight * 0.82f, 38f * scaled))
    if (pageLines.isEmpty()) return min(preferred, 25f * scaled)
    // Keep hifzFontSize steps visible: never shrink below ~92% of preferred.
    var size = preferred
    val minSize = max(13f * scaled, preferred * 0.92f)
    val inkCap = rowHeight * when {
      bodyScale >= 0.60f -> 0.76f
      bodyScale >= 0.48f -> 0.70f
      else -> 0.66f
    }
    while (size > minSize) {
      arabicPaint.textSize = size
      arabicPaint.textScaleX = 1f
      val widest = pageLines.maxOf { arabicPaint.measureText(it.text) }
      val ink = size * 1.10f
      if (widest <= textWidth && ink <= inkCap) break
      size -= scaled
    }
    return max(minSize, size)
  }

  /** Indo-Pak pause signs + sajdah. Madda and harakat are not in this set. */
  private fun isPauseMark(codePoint: Int): Boolean =
    codePoint == 0x0614 || codePoint == 0x0615 || codePoint in 0x06D6..0x06DC || codePoint == 0x06E9

  private fun pauseLabel(codePoint: Int): String = when (codePoint) {
    0x06D6 -> "صلى"
    0x06D7 -> "قلى"
    0x06D8 -> "م"
    0x06D9 -> "لا"
    0x06DA -> "ج"
    0x06DB -> "ۛ"
    0x06DC -> "ص"
    0x0614, 0x0615 -> "ط"
    0x06E9 -> "سجدة"
    else -> String(Character.toChars(codePoint))
  }

  private data class PauseColumn(val anchor: Int, val marks: List<Int>)
  private data class PreparedAyah(
    val text: String,
    val columns: List<PauseColumn>,
    val maddaAnchors: List<Int>,
    val smallMeemAnchors: List<Int>,
  )

  /**
   * Pause clusters leave the run. A madda or small meem that shares its
   * letter with a shadda leaves too, so each can be drawn just above it.
   */
  private fun prepareAyahLine(text: String): PreparedAyah {
    if (text.isEmpty()) return PreparedAyah(text, emptyList(), emptyList(), emptyList())
    val out = StringBuilder(text.length)
    val columns = mutableListOf<PauseColumn>()
    val maddaAnchors = mutableListOf<Int>()
    val smallMeemAnchors = mutableListOf<Int>()
    val cluster = mutableListOf<Int>()
    var index = 0
    fun flushPause() {
      if (cluster.isEmpty()) return
      columns += PauseColumn(out.length, cluster.toList())
      cluster.clear()
    }
    while (index < text.length) {
      val codePoint = text.codePointAt(index)
      val charCount = Character.charCount(codePoint)
      if (isPauseMark(codePoint)) {
        cluster += codePoint
        index += charCount
        continue
      }
      flushPause()
      if (!isArabicBase(codePoint)) {
        out.appendCodePoint(codePoint)
        index += charCount
        continue
      }
      val anchor = out.length
      out.appendCodePoint(codePoint)
      index += charCount
      val marks = mutableListOf<Int>()
      while (index < text.length) {
        val mark = text.codePointAt(index)
        if (!isAttachedMark(mark)) break
        marks += mark
        index += Character.charCount(mark)
      }
      val stackedMadda = marks.any { it == 0x0651 } && marks.any { it == 0x0653 }
      val stackedMeem = marks.any { it == 0x0651 } && marks.any { it == 0x06E2 }
      if (stackedMadda) maddaAnchors += anchor
      if (stackedMeem) smallMeemAnchors += anchor
      for (mark in marks) {
        if (stackedMadda && mark == 0x0653) continue
        if (stackedMeem && mark == 0x06E2) continue
        out.appendCodePoint(mark)
      }
    }
    flushPause()
    return PreparedAyah(out.toString(), columns, maddaAnchors, smallMeemAnchors)
  }

  private fun isArabicBase(codePoint: Int): Boolean =
    codePoint in 0x0621..0x064A || codePoint == 0x0671 || codePoint == 0x06CC

  private fun isAttachedMark(codePoint: Int): Boolean {
    if (isPauseMark(codePoint)) return false
    if (codePoint == 0x06E2) return true
    val type = Character.getType(codePoint)
    return type == Character.NON_SPACING_MARK.toInt() ||
      type == Character.COMBINING_SPACING_MARK.toInt() ||
      type == Character.ENCLOSING_MARK.toInt()
  }

  /** Horizontal center of the letter at `anchor`, measured at the body size. */
  private fun letterCenterX(text: String, anchor: Int, originRight: Float): Float {
    if (text.isEmpty()) return originRight
    val start = anchor.coerceIn(0, text.length - 1)
    val end = (start + Character.charCount(text.codePointAt(start))).coerceAtMost(text.length)
    val advanceStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, start)
    val advanceEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, end)
    return originRight - (advanceStart + advanceEnd) / 2f
  }

  /**
   * Draw a combining mark just above the shadda of its own letter.
   * `riseEm` is how far that mark's ink sits above the baseline.
   */
  private fun drawRaisedMarks(
    canvas: Canvas,
    text: String,
    anchors: List<Int>,
    glyph: String,
    originX: Float,
    baseline: Float,
    centered: Boolean,
    riseEm: Float,
    glyphScale: Float = 1f,
  ) {
    if (text.isEmpty() || anchors.isEmpty()) return
    val bodySize = arabicPaint.textSize
    val align = arabicPaint.textAlign
    val scaleX = arabicPaint.textScaleX
    val measured = arabicPaint.measureText(text)
    val originRight = if (centered) originX + measured / 2f else originX
    val centers = anchors.map { letterCenterX(text, it, originRight) }
    arabicPaint.textAlign = Paint.Align.CENTER
    arabicPaint.textScaleX = 1f
    arabicPaint.textSize = bodySize * glyphScale
    arabicPaint.getTextBounds(glyph, 0, glyph.length, inkBounds)
    val targetBottom = baseline - bodySize * riseEm
    val drawY = targetBottom - inkBounds.bottom
    for (x in centers) {
      canvas.drawText(glyph, x, drawY, arabicPaint)
    }
    arabicPaint.textSize = bodySize
    arabicPaint.textAlign = align
    arabicPaint.textScaleX = scaleX
  }

  /** Center the column in the whitespace around the pause, measured at the body size. */
  private fun pauseAnchorX(text: String, anchor: Int, originRight: Float): Float {
    var start = anchor.coerceIn(0, text.length)
    var end = start
    while (start > 0) {
      val previous = text.codePointBefore(start)
      if (!Character.isWhitespace(previous)) break
      start -= Character.charCount(previous)
    }
    while (end < text.length && Character.isWhitespace(text.codePointAt(end))) {
      end += Character.charCount(text.codePointAt(end))
    }
    val advanceStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, start)
    val advanceEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, end)
    return originRight - (advanceStart + advanceEnd) / 2f
  }

  /** Nudge row frames down so the letter body, kept low for pause marks, sits in the middle. */
  private fun opticalDrop(rowHeight: Float): Float = rowHeight * 0.09f

  /**
   * Sit the letter on the lower part of the row. Jeem and meem descend about
   * 0.54em; the band above lam is left for the pause column.
   */
  private fun letterBaseline(top: Float, rowHeight: Float): Float {
    val descent = arabicPaint.textSize * 0.52f
    val pad = resources.displayMetrics.density * 1.5f
    return top + rowHeight - descent - pad
  }

  /**
   * Draw each pause glyph in a vertical column just above the shadda band.
   * The first stays nearest the word and later marks step upward. The font
   * size fits the whole stack inside its own row.
   */
  private fun drawPauseColumns(
    canvas: Canvas,
    lifted: PreparedAyah,
    originX: Float,
    baseline: Float,
    centered: Boolean,
    rowTop: Float,
  ) {
    val bodySize = arabicPaint.textSize
    val align = arabicPaint.textAlign
    val scaleX = arabicPaint.textScaleX
    val text = lifted.text
    if (text.isEmpty()) return
    val measured = arabicPaint.measureText(text)
    val originRight = if (centered) originX + measured / 2f else originX
    val density = resources.displayMetrics.density
    val preferred = 0.85f
    val floor = 0.60f
    val columnBottom = baseline - bodySize * 0.55f
    val ornamentTop = baseline - bodySize * 0.08f - ornamentDiameter(2, bodySize) / 2f
    val rowLimit = rowTop + density
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    for (column in lifted.columns) {
      var x = pauseAnchorX(text, column.anchor, originRight)
      var stackBottom = columnBottom
      if (column.anchor < text.length) {
        val rest = text.substring(column.anchor, min(text.length, column.anchor + 12))
        val match = ayahMarkerRegex.find(rest)
        if (match != null && match.range.first <= 2) {
          val start = column.anchor + match.range.first
          val end = start + match.value.length
          val toEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, end)
          val toStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, start)
          x = originRight - (min(toStart, toEnd) + max(toStart, toEnd)) / 2f
          stackBottom = min(columnBottom, ornamentTop - density)
        }
      }
      val labels = column.marks.map(::pauseLabel).filter { it.isNotEmpty() }
      if (labels.isEmpty()) continue
      val room = (stackBottom - rowLimit).coerceAtLeast(0f)
      val gap = min(1.2f * density, bodySize * 0.04f).coerceAtLeast(0.4f * density)
      val unit = bodySize * 0.48f
      val gaps = gap * max(0, labels.size - 1)
      val inkStack = max(1f, unit * labels.size)
      val fitted = if (room > gaps) (room - gaps) / inkStack else floor
      val scale = fitted.coerceIn(floor, preferred)
      metaPaint.textSize = bodySize * scale
      var inkBottom = stackBottom
      for (label in labels) {
        val height = bodySize * scale * (if (label.length > 2) 0.55f else 0.48f)
        val drawY = inkBottom - metaPaint.descent()
        canvas.drawText(label, x, drawY, metaPaint)
        inkBottom -= height + gap
      }
    }
    arabicPaint.textSize = bodySize
    arabicPaint.textAlign = align
    arabicPaint.textScaleX = scaleX
  }

  /** Shrink an ayah row only slightly so the page size preference stays visible. */
  private fun fitAyahBySize(text: String, available: Float, baseSize: Float) {
    var size = baseSize
    val floor = baseSize * 0.92f
    arabicPaint.textScaleX = 1f
    arabicPaint.textSize = size
    while (size > floor && arabicPaint.measureText(text) > available) {
      size -= resources.displayMetrics.scaledDensity
      arabicPaint.textSize = size
    }
    // Last resort: light horizontal squeeze instead of crushing the body.
    if (arabicPaint.measureText(text) > available && available > 1f) {
      val scale = (available / arabicPaint.measureText(text)).coerceIn(0.92f, 1f)
      arabicPaint.textScaleX = scale
    }
  }

  private fun stretchToWidth(text: String, available: Float): String {
    arabicPaint.textScaleX = 1f
    val minimum = HifzKashidaPolicy.apply(text, 0)
    if (arabicPaint.measureText(minimum) > available) return minimum
    val slots = HifzKashidaPolicy.slots(text)
    if (slots.isEmpty()) return fillWordSpacing(minimum, available)
    var low = 0
    var high = slots.size * maxTatweelPerWord
    var best = minimum
    while (low <= high) {
      val count = (low + high) / 2
      val candidate = HifzKashidaPolicy.apply(text, count, maxTatweelPerWord)
      if (arabicPaint.measureText(candidate) <= available) {
        best = candidate
        low = count + 1
      } else {
        high = count - 1
      }
    }
    return fillWordSpacing(best, available)
  }

  /** Fill small remaining gaps at safe word boundaries; never separate a pause mark or ayah number. */
  private fun fillWordSpacing(text: String, available: Float): String {
    if (text.isEmpty() || arabicPaint.measureText(text) >= available * 0.97f) return text
    val chars = text.toCharArray()
    val slots = mutableListOf<Int>()
    for (index in 1 until chars.lastIndex) {
      if (chars[index] != ' ') continue
      val leftStart = (index - 1 downTo 0).firstOrNull { chars[it] == ' ' }?.plus(1) ?: 0
      val rightEnd = (index + 1 until chars.size).firstOrNull { chars[it] == ' ' } ?: chars.size
      val left = text.substring(leftStart, index)
      val right = text.substring(index + 1, rightEnd)
      if (!containsArabicBase(left) || !containsArabicBase(right)) continue
      if (containsProtectedMarkerOrPause(left) || containsProtectedMarkerOrPause(right)) continue
      slots += index
    }
    if (slots.isEmpty()) return text

    fun candidate(count: Int): String {
      val additions = IntArray(chars.size)
      repeat(count) { offset -> additions[slots[offset % slots.size]]++ }
      return buildString(chars.size + count) {
        chars.forEachIndexed { index, ch ->
          append(ch)
          repeat(additions[index]) { append(' ') }
        }
      }
    }

    var low = 0
    var high = slots.size * 2
    var best = text
    while (low <= high) {
      val count = (low + high) / 2
      val next = candidate(count)
      if (arabicPaint.measureText(next) <= available) {
        best = next
        low = count + 1
      } else {
        high = count - 1
      }
    }
    return best
  }

  private fun containsArabicBase(text: String): Boolean = text.any { ch ->
    ch in '\u0621'..'\u064A' || ch == '\u0671' || ch == '\u06CC'
  }

  private fun containsProtectedMarkerOrPause(text: String): Boolean = text.any { ch ->
    ch == '﴿' || ch == '﴾' || ch == '\u0614' || ch == '\u0615' || ch in '\u06D6'..'\u06DC' || ch == '\u06E9'
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        touchDownX = event.x
        touchDownY = event.y
        touchMoved = false
        return true
      }
      MotionEvent.ACTION_MOVE -> {
        if (abs(event.x - touchDownX) > touchSlop || abs(event.y - touchDownY) > touchSlop) {
          touchMoved = true
        }
        return true
      }
      MotionEvent.ACTION_CANCEL -> {
        touchMoved = true
        return true
      }
      MotionEvent.ACTION_UP -> {
        val moved = touchMoved
          || abs(event.x - touchDownX) > touchSlop
          || abs(event.y - touchDownY) > touchSlop
        touchMoved = false
        if (moved) return true
        val ayahHit = ayahHitTargets.firstOrNull { it.bounds.contains(event.x, event.y) }
        if (ayahHit != null) {
          emit("topHifzLinePress", ayahHit.surah, ayahHit.ayah)
        } else {
          performClick()
          emit("topHifzPagePress", null, null)
        }
        return true
      }
    }
    return true
  }

  override fun getAccessibilityNodeProvider(): AccessibilityNodeProvider = ayahAccessibility

  /**
   * Maestro's point tap clicks the accessibility node under the point instead of
   * injecting a motion event. Each ayah span is its own node so that click plays it.
   */
  private val ayahAccessibility = object : AccessibilityNodeProvider() {
    override fun createAccessibilityNodeInfo(virtualViewId: Int): AccessibilityNodeInfo? {
      if (virtualViewId == HOST_VIEW_ID) {
        val host = AccessibilityNodeInfo.obtain(this@Hifz16PageView)
        onInitializeAccessibilityNodeInfo(host)
        ayahHitTargets.indices.forEach { host.addChild(this@Hifz16PageView, it) }
        return host
      }
      val hit = ayahHitTargets.getOrNull(virtualViewId) ?: return null
      val node = AccessibilityNodeInfo.obtain(this@Hifz16PageView, virtualViewId)
      node.className = "android.widget.Button"
      node.contentDescription = "ayah ${hit.surah}:${hit.ayah}"
      node.text = "ayah ${hit.surah}:${hit.ayah}"
      node.isClickable = true
      node.isEnabled = true
      node.isFocusable = true
      node.isVisibleToUser = true
      node.addAction(AccessibilityNodeInfo.ACTION_CLICK)
      val rect = android.graphics.Rect()
      hit.bounds.roundOut(rect)
      node.setBoundsInParent(rect)
      val screen = android.graphics.Rect(rect)
      val location = IntArray(2)
      getLocationOnScreen(location)
      screen.offset(location[0], location[1])
      node.setBoundsInScreen(screen)
      node.setParent(this@Hifz16PageView)
      return node
    }

    override fun performAction(virtualViewId: Int, action: Int, arguments: Bundle?): Boolean {
      if (virtualViewId == HOST_VIEW_ID) return performAccessibilityAction(action, arguments)
      if (action != AccessibilityNodeInfo.ACTION_CLICK) return false
      val hit = ayahHitTargets.getOrNull(virtualViewId) ?: return false
      emit("topHifzLinePress", hit.surah, hit.ayah)
      return true
    }
  }

  init {
    accessibilityDelegate = object : AccessibilityDelegate() {
      override fun getAccessibilityNodeProvider(host: View): AccessibilityNodeProvider = ayahAccessibility
    }
  }

  override fun performClick(): Boolean {
    super.performClick()
    return true
  }

  private fun emit(name: String, surah: Int?, ayah: Int?) {
    val reactContext = context as? ReactContext ?: return
    val map = Arguments.createMap().apply {
      putInt("page", pageNumber)
      if (surah != null) putInt("surah", surah)
      if (ayah != null) putInt("ayah", ayah)
    }
    reactContext.getJSModule(RCTEventEmitter::class.java)
      .receiveEvent(id, name, map)
  }

  private fun JSONObject.optIntOrNull(name: String): Int? =
    if (has(name) && !isNull(name)) optInt(name).takeIf { it > 0 } else null

  private fun parseColor(value: String?, fallback: Int): Int = try {
    if (value.isNullOrBlank()) fallback else Color.parseColor(value)
  } catch (_: Exception) {
    fallback
  }

  private fun toArabicNumerals(value: Int): String = value.toString().map { "٠١٢٣٤٥٦٧٨٩"[it.digitToInt()] }.joinToString("")

  private companion object {
    const val TAG = "Hifz16Draw"
    const val OPENING_SIDE_INSET = 44f
    const val OPENING_TEXT_TOP = 60f
    const val OPENING_TEXT_BOTTOM = 46f
    const val OPENING_META_BASELINE = 52f
    const val OPENING_BASMALLAH_GAP = 0.5f
    const val OPENING_SHARED_ROWS = 7.5f
    const val INLINE_BISMILLAH = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِیْمِ"
  }
}
