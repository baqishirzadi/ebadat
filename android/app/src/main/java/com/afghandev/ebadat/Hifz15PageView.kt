package com.afghandev.ebadat

import android.content.Context
import android.graphics.Bitmap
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
class Hifz15PageView(context: Context) : View(context) {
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
    val index: Int? = null,
    val endAyah: Int? = null,
  )

  private data class CircleWaqf(
    val ayah: Int,
    val labels: List<String>,
  )

  // No SUBPIXEL_TEXT_FLAG: subpixel AA shimmers under HW-texture page turns.
  private val arabicPaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val inkBounds = Rect()
  private val metaPaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val digitPaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val framePaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val highlightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    strokeJoin = Paint.Join.ROUND
    strokeCap = Paint.Cap.ROUND
  }
  private val ayahHitTargets = mutableListOf<AyahHitTarget>()
  /** Highlight bands keyed by surah/ayah, built with the frozen body (no text redraw). */
  private val highlightBands = mutableMapOf<Pair<Int, Int>, MutableList<RectF>>()
  private var lines: List<Line> = emptyList()
  private var marginMarks: List<MarginMark> = emptyList()
  private var circleWaqf: List<CircleWaqf> = emptyList()
  /** Top of glued waqf stacks above ayah circles (ayah → Y). */
  private val circleWaqfTop = mutableMapOf<Int, Float>()
  private var pageNumber = 1
  private var juzNumber = 1
  private var headerSurah = 1
  private var headerSurahName = ""
  private var paperColor = Color.rgb(251, 247, 239)
  private var inkColor = Color.rgb(26, 46, 40)
  private var accentColor = Color.rgb(14, 107, 79)
  /** Match iOS gutter; slightly wider so density-scaled ruku digits stay readable. */
  private val marksGutterDp = 26f
  private val leftOuterPadDp = 2f
  private val rightOuterPadDp = 4f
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
  /**
   * Frozen page body (text + ornaments + frame). Ayah highlight changes must not
   * rebuild this — that re-rasterized tatweel and looked like expansion.
   */
  private var bodyBitmap: Bitmap? = null
  private var bodyGeneration = 0
  private var cachedBodyGeneration = -1
  private var cachedBodyWidth = 0
  private var cachedBodyHeight = 0

  init {
    setWillNotDraw(false)
    isClickable = true
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    arabicPaint.typeface = indopakTypeface
    arabicPaint.isSubpixelText = false
    metaPaint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    digitPaint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
    digitPaint.textAlign = Paint.Align.CENTER
  }

  private fun markBodyDirty() {
    bodyGeneration += 1
  }

  fun setFontFamily(family: String?) {
    val next = indopakTypeface
    val cap = 4
    if (arabicPaint.typeface === next && maxTatweelPerWord == cap) return
    arabicPaint.typeface = next
    maxTatweelPerWord = cap
    markBodyDirty()
    invalidate()
  }

  fun setBodyScale(value: Float) {
    val next = value.coerceIn(0.34f, 0.80f).let { if (it <= 0f) 0.50f else it }
    if (abs(bodyScale - next) < 0.001f) return
    bodyScale = next
    markBodyDirty()
    invalidate()
  }

  fun setPageJson(raw: String?) {
    if (raw.isNullOrBlank()) return
    try {
      val page = JSONObject(raw)
      pageNumber = page.optInt("page", pageNumber)
      juzNumber = page.optInt("juz", juzNumber)
      headerSurah = page.optInt("headerSurah", headerSurah)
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
          index = item.optIntOrNull("index"),
          endAyah = item.optIntOrNull("endAyah"),
        )
      }
      marginMarks = marks
      val waqf = mutableListOf<CircleWaqf>()
      val waqfSource = page.optJSONArray("circleWaqf") ?: JSONArray()
      for (index in 0 until waqfSource.length()) {
        val item = waqfSource.optJSONObject(index) ?: continue
        val ayah = item.optInt("ayah", 0)
        if (ayah < 1) continue
        val labelsArr = item.optJSONArray("labels") ?: JSONArray()
        val labels = buildList {
          for (i in 0 until labelsArr.length()) {
            val label = labelsArr.optString(i, "")
            if (label.isNotBlank()) add(label)
          }
        }
        if (labels.isNotEmpty()) waqf += CircleWaqf(ayah, labels)
      }
      circleWaqf = waqf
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
      markBodyDirty()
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
    val next = parseColor(value, paperColor)
    if (next == paperColor) return
    paperColor = next
    markBodyDirty()
    invalidate()
  }

  fun setInkColor(value: String?) {
    val next = parseColor(value, inkColor)
    if (next == inkColor) return
    inkColor = next
    markBodyDirty()
    invalidate()
  }

  fun setAccentColor(value: String?) {
    val next = parseColor(value, accentColor)
    if (next == accentColor) return
    accentColor = next
    markBodyDirty()
    invalidate()
  }

  fun setTopInset(value: Float) {
    val next = max(0f, value) * resources.displayMetrics.density
    if (abs(topInset - next) < 0.1f) return
    topInset = next
    markBodyDirty()
    invalidate()
  }

  fun setBottomInset(value: Float) {
    val next = max(0f, value) * resources.displayMetrics.density
    if (abs(bottomInset - next) < 0.1f) return
    bottomInset = next
    markBodyDirty()
    invalidate()
  }

  fun setLineCount(value: Int) {
    val normalized = value.coerceIn(1, 32)
    if (lineCount == normalized) return
    lineCount = normalized
    markBodyDirty()
    invalidate()
  }

  fun setActiveSurah(value: Int?) {
    if (highlightSurah == value) return
    highlightSurah = value
    // Highlight only — do not rebuild the frozen body bitmap.
    invalidate()
  }

  fun setActiveAyah(value: Int?) {
    if (highlightAyah == value) return
    highlightAyah = value
    // Highlight only — do not rebuild the frozen body bitmap.
    invalidate()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    if (w != oldw || h != oldh) markBodyDirty()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    bodyBitmap?.recycle()
    bodyBitmap = null
    cachedBodyGeneration = -1
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    try {
      // Paper → highlight → glyphs (like iOS). Mint must sit behind text, not over it.
      canvas.drawColor(paperColor)
      ensureBodyBitmap()
      drawActiveHighlights(canvas)
      val frozen = bodyBitmap
      if (frozen != null && !frozen.isRecycled) {
        canvas.drawBitmap(frozen, 0f, 0f, null)
      } else {
        drawPageBody(canvas)
      }
    } catch (error: Exception) {
      Log.e(TAG, "onDraw page=$pageNumber lines=${lines.size} ${width}x$height", error)
    }
  }

  private fun ensureBodyBitmap() {
    if (width <= 0 || height <= 0 || lines.isEmpty()) return
    val existing = bodyBitmap
    if (
      existing != null &&
      !existing.isRecycled &&
      cachedBodyGeneration == bodyGeneration &&
      cachedBodyWidth == width &&
      cachedBodyHeight == height
    ) {
      return
    }
    existing?.recycle()
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val bodyCanvas = Canvas(bitmap)
    drawPageBody(bodyCanvas)
    bodyBitmap = bitmap
    cachedBodyGeneration = bodyGeneration
    cachedBodyWidth = width
    cachedBodyHeight = height
  }

  private fun drawActiveHighlights(canvas: Canvas) {
    val surah = highlightSurah ?: return
    val ayah = highlightAyah ?: return
    if (ayah < 1) return
    val bands = highlightBands[surah to ayah] ?: return
    val density = resources.displayMetrics.density
    bands.forEach { drawAyahHighlight(canvas, it, density) }
  }

  private fun drawPageBody(canvas: Canvas) {
    // Transparent body so onDraw can paint mint highlights under the glyphs.
    canvas.drawColor(Color.TRANSPARENT, android.graphics.PorterDuff.Mode.CLEAR)
    if (width <= 0 || height <= 0 || lines.isEmpty()) return

    val density = resources.displayMetrics.density
    val outerTop = topInset + 8f * density
    // Lower the gold frame 4dp (24dp → 20dp) while keeping textBottom anchored
    // below so line 15 kasra clears the bottom border, with room left for المنزل.
    val manzilBand = 20f * density
    val outerBottom = height.toFloat() - bottomInset - manzilBand
    val marksGutter = marksGutterDp * density
    val leftOuterPad = leftOuterPadDp * density
    val rightOuterPad = rightOuterPadDp * density
    // Marks gutter sits left of the gold frame so ruku/ربع never collide with ayahs.
    val frameLeft = leftOuterPad + marksGutter
    val frameRight = width.toFloat() - rightOuterPad
    if (outerBottom <= outerTop + 40f * density || frameRight <= frameLeft + 40f * density) return

    val opening = pageNumber <= 2
    if (!opening) {
      framePaint.style = Paint.Style.STROKE
      framePaint.strokeWidth = max(1f, density)
      framePaint.color = Color.rgb(196, 163, 90)
      canvas.drawRect(frameLeft, outerTop, frameRight, outerBottom, framePaint)
    }

    val textLeft = if (opening) OPENING_SIDE_INSET * density else frameLeft + 9f * density
    val textRight = if (opening) width - OPENING_SIDE_INSET * density else frameRight - 9f * density
    val textWidth = textRight - textLeft

    // Header: الجزء left | page center | surah right (RTL mushaf) — iOS thirds.
    metaPaint.color = accentColor
    metaPaint.textSize = 13f * resources.displayMetrics.scaledDensity
    val metaY = if (opening) topInset + OPENING_META_BASELINE * density else outerTop + 3f * density
    val metaStripH = 18f * density
    val metaThird = textWidth / 3f
    val metaBaseline = metaY + metaStripH * 0.72f
    drawMetaInBox(
      canvas,
      "الجزء ${toArabicNumerals(juzNumber)}",
      textLeft,
      metaY,
      metaThird,
      metaStripH,
      Paint.Align.LEFT,
    )
    drawMetaInBox(
      canvas,
      toArabicNumerals(pageNumber),
      textLeft + metaThird,
      metaY,
      metaThird,
      metaStripH,
      Paint.Align.CENTER,
    )
    if (headerSurahName.isNotBlank()) {
      drawMetaInBox(
        canvas,
        headerSurahName,
        textLeft + metaThird * 2f,
        metaY,
        metaThird,
        metaStripH,
        Paint.Align.RIGHT,
      )
    }
    val ruleY = metaY + metaStripH + 4f * density
    if (!opening) {
      framePaint.style = Paint.Style.STROKE
      framePaint.strokeWidth = max(1f, density)
      framePaint.color = Color.rgb(196, 163, 90)
      canvas.drawLine(frameLeft + 7f * density, ruleY, frameRight - 7f * density, ruleY, framePaint)
    }

    val textTop = ruleY + 6f * density
    val textBottom = outerBottom - 9f * density
    val rowHeight = (textBottom - textTop) / lineCount.toFloat()
    if (rowHeight <= 8f * density) return

    val normalLines = lines.filter { it.type == "ayah" && it.text.isNotBlank() }
    val fontSize = pageFontSize(normalLines, textWidth, rowHeight)

    // Opening: center real span (basmallah = 1.5) like iOS — not a fixed 7.5 slot.
    val openingRows = mutableMapOf<Int, Float>()
    if (opening) {
      val openingLines = lines.filter { it.type != "spacer" && it.text.isNotBlank() }
      val areaTop = topInset + OPENING_TEXT_TOP * density
      val areaBottom = height - bottomInset - OPENING_TEXT_BOTTOM * density
      val span = openingLines.sumOf { openingRowSpan(it).toDouble() }.toFloat()
      val blockHeight = span * rowHeight
      val band = max(0f, areaBottom - areaTop)
      var y = areaTop + max(0f, (band - blockHeight) / 2f)
      for (line in openingLines) {
        openingRows[line.number] = y
        y += openingRowSpan(line) * rowHeight
      }
    }
    ayahHitTargets.clear()
    highlightBands.clear()
    circleWaqfTop.clear()

    // Track ornament centers for deferred circle waqf / ruku ع.
    val ornamentCenters = mutableMapOf<Int, Pair<Float, Float>>() // ayah → (cx, midY)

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
      // Wider pause band so صلى / ط / م stay legible above the letters (iOS ~0.42).
      val baseline = letterBaseline(top, rowHeight) + lineSize * 0.42f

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
      val isBasmallah = line.type == "basmallah" || fatihaBismillah
      // iOS: opening pages justify every non-basmallah ayah; short surah-ends stay centered.
      var centered = isBasmallah || (line.centered && !opening)
      if (!opening && line.type == "ayah" && centered && !isBasmallah) {
        val natural = arabicPaint.measureText(line.text)
        if (natural >= textWidth * 0.55f) centered = false
      }
      if (opening && line.type == "ayah" && !isBasmallah) {
        centered = false
      }
      arabicPaint.textAlign = if (centered) Paint.Align.CENTER else Paint.Align.RIGHT

      // iOS order: lift pauses → stretch with anchors → forceFill.
      var lifted = if (line.type == "ayah") {
        prepareAyahLine(line.text)
      } else {
        PreparedAyah(line.text, emptyList(), emptyList(), emptyList(), emptyList())
      }
      if (line.type == "ayah" && !centered && maxTatweelPerWord > 0) {
        lifted = stretchPrepared(lifted, textWidth, opening)
      } else if (line.type == "ayah" && centered) {
        val minText = HifzKashidaPolicy.apply(lifted.text, 0)
        if (minText != lifted.text) {
          lifted = remapPrepared(lifted, minText)
        }
      }
      val text = lifted.text
      var drawBaseline = baseline
      // Never force-fill with textScaleX — scaled strokes shimmer under HW page turns.
      // Short lines stay slightly short; stretchPrepared / fillWordSpacing own the width.
      arabicPaint.textScaleX = 1f
      if (text.isNotEmpty() && arabicPaint.measureText(text) > textWidth) {
        fitAyahBySize(text, textWidth, lineSize)
        drawBaseline = letterBaseline(top, rowHeight) + lineSize * 0.42f
      }
      if (line.type == "ayah" && line.surah != null && text.isNotEmpty()) {
        collectAyahSpans(line, text, top, bottom, centered, textRight, density, outerBottom, drawBaseline)
      }
      val originX = if (centered) (textLeft + textRight) / 2f else textRight
      if (text.isNotEmpty()) {
        if (line.type == "ayah" && ayahMarkerRegex.containsMatchIn(text)) {
          // Blank ﴿n﴾ ink (keep advance) so only the circle ornament remains.
          drawAyahLineBlankMarkers(canvas, text, originX, drawBaseline, centered)
        } else {
          canvas.drawText(text, originX, drawBaseline, arabicPaint)
        }
        if (line.type == "ayah") {
          drawAyahOrnaments(canvas, text, originX, drawBaseline, centered, top, bottom, density, ornamentCenters)
        }
      }
      if (lifted.maddaAnchors.isNotEmpty()) {
        drawRaisedMarks(canvas, text, lifted.maddaAnchors, "\u0653", originX, drawBaseline, centered, 1.00f)
      }
      if (lifted.smallMeemAnchors.isNotEmpty()) {
        drawRaisedMarks(canvas, text, lifted.smallMeemAnchors, "\u06E2", originX, drawBaseline, centered, 1.08f, 1f)
      }
      if (lifted.highMeemAnchors.isNotEmpty()) {
        drawRaisedMarks(canvas, text, lifted.highMeemAnchors, "\u06E2", originX, drawBaseline, centered, 1.32f, 0.72f)
      }
      if (lifted.columns.isNotEmpty()) {
        drawPauseColumns(canvas, lifted, originX, drawBaseline, centered, top, ornamentCenters)
      }
      arabicPaint.textScaleX = 1f
      arabicPaint.textSize = lineSize
    }

    placeDeferredCircleWaqf(canvas, ornamentCenters, density)
    placeRukuAinAboveCircles(canvas, ornamentCenters, density)

    drawMarginMarks(
      canvas = canvas,
      textTop = textTop,
      rowHeight = rowHeight,
      openingRows = openingRows,
      pageBottom = outerBottom,
      marginLeft = if (opening) 1f * density else leftOuterPad + density,
      marginRight = if (opening) 28f * density else frameLeft - 2f * density,
      density = density,
    )

    // المنزل centered below the lowered gold frame, clear of the audio player dock.
    val manzilSurah = if (headerSurah > 0) headerSurah else firstSurahOnPage()
    val manzil = manzilNumber(manzilSurah)
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    metaPaint.textSize = 13f * resources.displayMetrics.scaledDensity
    val manzilBoxTop = outerBottom + 1.5f * density
    val manzilBoxH = 16f * density
    val manzilBaseline = manzilBoxTop + manzilBoxH * 0.72f
    canvas.drawText("المنزل ${toArabicNumerals(manzil)}", (frameLeft + frameRight) / 2f, manzilBaseline, metaPaint)
  }

  private fun drawMetaInBox(
    canvas: Canvas,
    text: String,
    left: Float,
    top: Float,
    width: Float,
    height: Float,
    align: Paint.Align,
  ) {
    if (text.isEmpty() || width < 4f) return
    var size = 13f * resources.displayMetrics.scaledDensity
    val floor = max(10f * resources.displayMetrics.scaledDensity, size * 0.78f)
    metaPaint.textAlign = align
    while (size > floor) {
      metaPaint.textSize = size
      if (metaPaint.measureText(text) <= width * 0.98f) break
      size -= 0.5f * resources.displayMetrics.scaledDensity
    }
    metaPaint.textSize = size
    if (metaPaint.measureText(text) > width && width > 1f) {
      metaPaint.textScaleX = (width / metaPaint.measureText(text)).coerceIn(0.92f, 1f)
    }
    val x = when (align) {
      Paint.Align.LEFT -> left
      Paint.Align.RIGHT -> left + width
      else -> left + width / 2f
    }
    val baseline = top + height * 0.72f
    canvas.drawText(text, x, baseline, metaPaint)
    metaPaint.textScaleX = 1f
  }

  private fun manzilNumber(surah: Int): Int = when (surah) {
    in Int.MIN_VALUE..4 -> 1
    in 5..9 -> 2
    in 10..16 -> 3
    in 17..25 -> 4
    in 26..36 -> 5
    in 37..49 -> 6
    else -> 7
  }

  private fun firstSurahOnPage(): Int {
    for (line in lines) {
      val surah = line.surah
      if (surah != null && surah > 0) return surah
    }
    return 1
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

  /**
   * Replace each ﴿n﴾ with NBSP padding of roughly the same advance so Indopak
   * ornate parentheses never paint, while line width stays close for ornaments.
   */
  private fun blankAyahMarkersForDraw(text: String): String {
    if (!ayahMarkerRegex.containsMatchIn(text)) return text
    val out = StringBuilder(text.length + 8)
    var last = 0
    for (match in ayahMarkerRegex.findAll(text)) {
      out.append(text, last, match.range.first)
      val target = arabicPaint.measureText(match.value).coerceAtLeast(1f)
      val unitW = arabicPaint.measureText("\u00A0").coerceAtLeast(1f)
      val count = max(1, kotlin.math.round(target / unitW).toInt())
      repeat(count) { out.append('\u00A0') }
      last = match.range.last + 1
    }
    out.append(text, last, text.length)
    return out.toString()
  }

  private fun drawAyahLineBlankMarkers(
    canvas: Canvas,
    text: String,
    originX: Float,
    baseline: Float,
    centered: Boolean,
  ) {
    if (text.isEmpty()) return
    val display = blankAyahMarkersForDraw(text)
    canvas.drawText(display, originX, baseline, arabicPaint)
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
    ornamentCenters: MutableMap<Int, Pair<Float, Float>>,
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
      val ayah = parseAyahDigits(digits) ?: continue
      val diameter = ornamentDiameter(digits.length, arabicPaint.textSize)
      val midY = (baseline - arabicPaint.textSize * 0.08f)
        .coerceIn(top + diameter / 2f + density, bottom - diameter / 2f - density)
      // Markers are blanked to NBSP before drawText — no paper wipe outside the
      // circle (a paperColor patch there read as a cube against the page).
      val rect = RectF(centerX - diameter / 2f, midY - diameter / 2f, centerX + diameter / 2f, midY + diameter / 2f)
      highlightPaint.style = Paint.Style.FILL
      // Paper fill (not hard white) so dark pages do not flash a cream disc.
      highlightPaint.color = paperColor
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
      ornamentCenters[ayah] = centerX to midY
    }
  }

  private fun parseAyahDigits(digits: String): Int? {
    var n = 0
    var any = false
    for (ch in digits) {
      val d = when (ch) {
        in '0'..'9' -> ch - '0'
        in '٠'..'٩' -> ch - '٠'
        in '۰'..'۹' -> ch - '۰'
        else -> return null
      }
      any = true
      n = n * 10 + d
    }
    return if (any && n > 0) n else null
  }

  private fun RectF.insetCopy(amount: Float): RectF =
    RectF(left + amount, top + amount, right - amount, bottom - amount)

  private fun drawMarginMarks(
    canvas: Canvas,
    textTop: Float,
    rowHeight: Float,
    openingRows: Map<Int, Float>,
    pageBottom: Float,
    marginLeft: Float,
    marginRight: Float,
    density: Float,
  ) {
    if (marginRight <= marginLeft + 8f || marginMarks.isEmpty()) return
    fun kindRank(kind: String): Int = when (kind) {
      "ruku" -> 0
      "sajdah" -> 1
      "muanaqa" -> 2
      "rub" -> 3
      else -> 4
    }
    val ordered = marginMarks
      .filter { it.line >= 1 }
      .sortedWith(compareBy({ it.line }, { kindRank(it.kind) }))
    val occupied = mutableListOf<RectF>()
    for (mark in ordered) {
      val rowTop = openingRows[mark.line] ?: (textTop + (mark.line - 1).coerceIn(0, lineCount - 1) * rowHeight)
      val rukuH = min(rowHeight * 0.95f, 34f * density)
      val noteH = max(10f * density, min(14f * density, rowHeight * 0.36f))
      val height = if (mark.kind == "ruku") rukuH else noteH
      var box = RectF(
        marginLeft,
        rowTop + (rowHeight - height) / 2f,
        marginRight,
        rowTop + (rowHeight - height) / 2f + height,
      )
      for (prior in occupied) {
        if (RectF.intersects(box, inflate(prior, 1f * density, 4f * density))) {
          box.offset(0f, prior.bottom + 4f * density - box.top)
        }
      }
      if (box.bottom > pageBottom - 2f * density) {
        box.bottom = max(box.top + 8f * density, pageBottom - 2f * density)
      }
      for (prior in occupied) {
        if (RectF.intersects(box, inflate(prior, 1f * density, 4f * density))) {
          box.offset(0f, prior.bottom + 4f * density - box.top)
          box.bottom = min(box.bottom, pageBottom - 2f * density)
          box.bottom = max(box.bottom, box.top + 8f * density)
        }
      }
      if (box.height() < 8f * density || box.top >= pageBottom - 4f * density) continue
      when (mark.kind) {
        "ruku" -> drawRukuMark(canvas, mark, box)
        "sajdah" -> {
          val index = mark.index ?: 0
          val text = if (index > 0) "سجدة ${toArabicNumerals(index)}" else (mark.label ?: "سجدة")
          drawSideNoteMark(canvas, text, box)
        }
        "muanaqa" -> drawSideNoteMark(canvas, mark.label ?: "معانقة", box)
        "rub" -> if (!mark.label.isNullOrBlank()) drawRubMark(canvas, mark.label, box)
      }
      occupied += RectF(box)
    }
  }

  private fun inflate(rect: RectF, dx: Float, dy: Float): RectF =
    RectF(rect.left - dx, rect.top - dy, rect.right + dx, rect.bottom + dy)

  private fun drawSideNoteMark(canvas: Canvas, label: String, box: RectF) {
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    var size = max(7.5f * resources.displayMetrics.scaledDensity, min(9.5f * resources.displayMetrics.scaledDensity, box.width() * 0.32f))
    val floor = 7f * resources.displayMetrics.scaledDensity
    while (size > floor && metaPaint.also { it.textSize = size }.measureText(label) > box.width() * 0.98f) {
      size -= 0.3f * resources.displayMetrics.scaledDensity
    }
    metaPaint.textSize = size
    if (metaPaint.measureText(label) > box.width() && box.width() > 1f) {
      metaPaint.textScaleX = (box.width() / metaPaint.measureText(label)).coerceIn(0.85f, 1f)
    }
    val baseline = box.centerY() - (metaPaint.descent() + metaPaint.ascent()) / 2f
    canvas.drawText(label, box.centerX(), baseline, metaPaint)
    metaPaint.textScaleX = 1f
  }

  private fun drawRukuMark(canvas: Canvas, mark: MarginMark, box: RectF) {
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    val density = resources.displayMetrics.density
    val h = box.height()
    val hairClear = 2f * density
    val contentTop = box.top + hairClear
    val contentH = max(8f * density, h - hairClear * 2f)
    val slotH = contentH / 4f
    // iOS uses 7–8 / 10–11.5 pt; multiply by density so ink stays readable on xxhdpi+.
    var digitSize = max(7f * density, min(8f * density, box.width() * 0.30f))
    var ainSize = max(10f * density, min(11.5f * density, box.width() * 0.42f))
    val labels = listOf(
      toArabicNumerals(mark.rukuInSurah ?: 0),
      "ع",
      toArabicNumerals(mark.ayahCount ?: 0),
      toArabicNumerals(mark.rukuInJuz ?: 0),
    )
    val minGap = 1.6f * density
    // Shrink until each label's ink fits inside its vertical slot (same loop as iOS).
    for (attempt in 0 until 12) {
      val sizes = floatArrayOf(digitSize, ainSize, digitSize, digitSize)
      val fits = labels.indices.all { index ->
        metaPaint.textSize = sizes[index]
        val inkH = metaPaint.descent() - metaPaint.ascent()
        inkH + minGap <= slotH || digitSize <= 5.5f * density
      }
      if (fits) break
      digitSize -= 0.3f * density
      ainSize -= 0.35f * density
    }
    // Faint hairlines like iOS.
    framePaint.style = Paint.Style.STROKE
    framePaint.strokeWidth = 0.35f * density
    framePaint.color = Color.argb(90, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
    canvas.drawLine(box.left + 2f * density, box.top + 0.4f * density, box.right - 2f * density, box.top + 0.4f * density, framePaint)
    canvas.drawLine(box.left + 2f * density, box.bottom - 0.4f * density, box.right - 2f * density, box.bottom - 0.4f * density, framePaint)
    val cx = box.centerX()
    for (i in 0 until 4) {
      val size = if (i == 1) ainSize else digitSize
      metaPaint.textSize = size
      val slotTop = contentTop + i * slotH
      val mid = slotTop + slotH / 2f
      val baseline = mid - (metaPaint.descent() + metaPaint.ascent()) / 2f
      canvas.drawText(labels[i], cx, baseline, metaPaint)
    }
  }

  private fun drawRubMark(canvas: Canvas, label: String, box: RectF) {
    val printed = when (label) {
      "ربع" -> "الربع"
      "نصف" -> "النصف"
      "ثلاثة" -> "الثلثة"
      else -> label
    }
    drawSideNoteMark(canvas, printed, box)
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
    // Nudge only the card rectangle (not the title glyphs) clear of the ayah above.
    val cardNudge = 3f * density
    val contentTop = top + ruleGap + drop
    // Extra room under the bismillah so yeh and meem do not sit on the stroke.
    val bandBottom = min(bottom - ruleGap + drop + 4f * density + cardNudge, frameBottom - ruleGap)
    val band = RectF(
      textLeft,
      contentTop + cardNudge,
      textRight,
      bandBottom,
    )
    val radius = 7f * density
    highlightPaint.style = Paint.Style.FILL
    highlightPaint.color = Color.argb(28, Color.red(accentColor), Color.green(accentColor), Color.blue(accentColor))
    canvas.drawRoundRect(band, radius, radius, highlightPaint)
    // Neat double border like iOS: outer accent + inset gold rounded stroke.
    framePaint.style = Paint.Style.STROKE
    framePaint.strokeWidth = max(1f, 1.2f * density)
    framePaint.color = accentColor
    canvas.drawRoundRect(band, radius, radius, framePaint)
    val inset = 2.2f * density
    val inner = RectF(
      band.left + inset,
      band.top + inset,
      band.right - inset,
      band.bottom - inset,
    )
    framePaint.color = Color.rgb(196, 163, 90)
    framePaint.strokeWidth = max(1f, 0.9f * density)
    canvas.drawRoundRect(inner, max(2f * density, radius - inset), max(2f * density, radius - inset), framePaint)
    arabicPaint.color = accentColor
    val meta = line.surah?.let { surahHeadings[it] }
    val sideWidth = band.width() * 0.18f
    val sideSize = max(8f * density, min(11f * density, (band.bottom - band.top) * 0.38f))
    // Vertically center side chips in the card so they sit flush with the border.
    val savedMetaSize = metaPaint.textSize
    metaPaint.textSize = sideSize
    val metaBaseline = (band.top + band.bottom) / 2f -
      (metaPaint.descent() + metaPaint.ascent()) / 2f
    metaPaint.textSize = savedMetaSize
    if (meta != null) {
      val (revelation, ayahCount) = meta
      if (revelation.isNotBlank()) {
        drawMetaFitted(canvas, revelation, band.right - sideWidth / 2f, metaBaseline, sideWidth, sideSize, Paint.Align.CENTER)
      }
      if (ayahCount > 0) {
        // Meta/sans — Indopak's Arabic-Indic 1–9 are empty glyphs.
        drawMetaFitted(
          canvas,
          "آياتها ${toArabicNumerals(ayahCount)}",
          band.left + sideWidth / 2f,
          metaBaseline,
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
    // Stack name over bismillah like iOS (not side-by-side).
    // Anchor glyphs to the pre-nudge content top so only the card rect moves down.
    val contentH = max(1f, band.bottom - contentTop)
    val nameH = contentH * 0.52f
    val bismH = contentH * 0.48f
    val nameBaseline = contentTop + nameH * 0.72f
    val bismBaseline = contentTop + nameH + bismH * 0.72f
    drawFitted(canvas, line.text, (centerLeft + centerRight) / 2f, nameBaseline, centerWidth, baseSize * 0.92f, Paint.Align.CENTER)
    drawFitted(canvas, INLINE_BISMILLAH, (centerLeft + centerRight) / 2f, bismBaseline, centerWidth, baseSize * 0.88f, Paint.Align.CENTER)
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

  /**
   * Hit-test + cache highlight bands for every ayah on the row. Bands are painted
   * from [drawActiveHighlights] under the transparent body bitmap so ayah changes
   * never re-rasterize glyphs and mint never covers ink.
   */
  private fun collectAyahSpans(
    line: Line,
    text: String,
    top: Float,
    bottom: Float,
    centered: Boolean,
    textRight: Float,
    density: Float,
    frameBottom: Float,
    drawBaseline: Float,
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
    // The band hugs glyph ink at the same baseline used for drawText. Hit
    // testing still uses the full advance box so taps stay generous.
    val hitPad = 2f * density
    // RTL: start is on the right — keep enough pad so the mint stroke clears glyph ink
    // at line starts; end (left) stays tighter with a fixed gap before the ornament.
    val side = 3f * density
    val startPad = 5f * density
    val ornamentGap = 4f * density
    // Extra bottom pad so the mint stroke clears kasra / zer under the letters.
    val topPad = 5f * density
    val bottomPad = 8f * density
    val rowClipTop = top + 0.5f * density
    val rowClipBottom = min(bottom + opticalDrop(bottom - top) * 1.6f, frameBottom)
    val ink = Rect()

    for ((index, span) in spans.withIndex()) {
      val spanWidth = max(0f, segmentWidths[index])
      val spanLeft = cursorRight - spanWidth
      val hitBounds = RectF(spanLeft - hitPad, top, cursorRight + hitPad, bottom)
      if (span.end > span.start) {
        // Exclude ﴿n﴾ from ink bounds — Indopak ornate brackets leave a square
        // pad under the circle that dirties the playback band.
        val marker = ayahMarkerRegex.findAll(text).firstOrNull { match ->
          match.range.first >= span.start && match.range.last < span.end
        }
        var bodyEnd = marker?.range?.first ?: span.end
        while (bodyEnd > span.start && text[bodyEnd - 1].isWhitespace()) bodyEnd -= 1
        if (bodyEnd > span.start) {
          arabicPaint.getTextBounds(text, span.start, bodyEnd, ink)
          val lineMeasured = arabicPaint.measureText(text)
          val rightEdge = if (centered) width / 2f + lineMeasured / 2f else textRight
          val toBodyEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, bodyEnd)
          val toBodyStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, span.start)
          val bodyRight = rightEdge - min(toBodyStart, toBodyEnd)
          val bodyLeft = rightEdge - max(toBodyStart, toBodyEnd)
          val inkTop = drawBaseline + ink.top - topPad
          val inkBottom = drawBaseline + ink.bottom + bottomPad
          val visual = RectF(
            bodyLeft - side,
            max(inkTop, rowClipTop),
            bodyRight + startPad,
            min(inkBottom, rowClipBottom),
          )
          // Keep a fixed gap before the ornament; never stretch the band toward it.
          if (marker != null) {
            val digits = marker.groupValues[1]
            val diameter = ornamentDiameter(digits.length, arabicPaint.textSize)
            val toMarkEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, marker.range.last + 1)
            val toMarkStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, marker.range.first)
            val markerWidth = abs(toMarkEnd - toMarkStart)
            val markerRight = rightEdge - min(toMarkStart, toMarkEnd)
            val centerX = markerRight - markerWidth / 2f
            val stopBeforeCircle = centerX + diameter / 2f + ornamentGap
            if (visual.left < stopBeforeCircle) {
              visual.left = stopBeforeCircle
            }
          }
          if (visual.width() > density && visual.height() > density) {
            val key = surah to span.ayah
            val bands = highlightBands.getOrPut(key) { mutableListOf() }
            val previous = bands.lastOrNull()
            if (
              previous != null &&
              abs(previous.top - visual.top) < 1f &&
              visual.right >= previous.left - density
            ) {
              previous.left = min(previous.left, visual.left)
              previous.right = max(previous.right, visual.right)
              previous.top = min(previous.top, visual.top)
              previous.bottom = max(previous.bottom, visual.bottom)
            } else {
              bands += visual
            }
          }
        }
      }
      ayahHitTargets += AyahHitTarget(surah, span.ayah, hitBounds)
      cursorRight = spanLeft
    }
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
    val highMeemAnchors: List<Int>,
  )

  /**
   * Pause clusters leave the run. A madda or small meem that shares its
   * letter with a shadda leaves too, so each can be drawn just above it.
   */
  private fun prepareAyahLine(text: String): PreparedAyah {
    if (text.isEmpty()) return PreparedAyah(text, emptyList(), emptyList(), emptyList(), emptyList())
    val out = StringBuilder(text.length)
    val columns = mutableListOf<PauseColumn>()
    val maddaAnchors = mutableListOf<Int>()
    val smallMeemAnchors = mutableListOf<Int>()
    val highMeemAnchors = mutableListOf<Int>()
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
      // Empty-centre companions (ؕ۫) must not remain beside the ط label.
      if (codePoint in 0x06EA..0x06ED) {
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
      val hasSmallMeem = marks.any { it == 0x06E2 }
      // Shadda or dammatan already fills the band the meem wants (iOS highStack).
      val highStack = hasSmallMeem && (marks.any { it == 0x0651 } || marks.any { it == 0x064C })
      if (stackedMadda) maddaAnchors += anchor
      if (highStack) highMeemAnchors += anchor
      else if (hasSmallMeem) smallMeemAnchors += anchor
      for (mark in marks) {
        if (stackedMadda && mark == 0x0653) continue
        if (hasSmallMeem && mark == 0x06E2) continue
        out.appendCodePoint(mark)
      }
    }
    flushPause()
    return PreparedAyah(out.toString(), columns, maddaAnchors, smallMeemAnchors, highMeemAnchors)
  }

  /** Remap pause/madda anchors after tatweel/space insertion. */
  private fun mapIndex(original: String, stretched: String, index: Int): Int {
    val target = index.coerceIn(0, original.length)
    var s = 0
    var d = 0
    while (s < target && s < original.length && d < stretched.length) {
      val dstCp = stretched.codePointAt(d)
      val srcCp = original.codePointAt(s)
      if (dstCp == 0x0640 && srcCp != 0x0640) {
        d += Character.charCount(dstCp)
        continue
      }
      s += Character.charCount(srcCp)
      d += Character.charCount(dstCp)
    }
    while (d < stretched.length) {
      val cp = stretched.codePointAt(d)
      if (cp != 0x0640) break
      if (s < original.length && original.codePointAt(s) == 0x0640) break
      d += Character.charCount(cp)
    }
    return d.coerceAtMost(stretched.length)
  }

  private fun remapPrepared(prepared: PreparedAyah, stretched: String): PreparedAyah {
    if (stretched == prepared.text) return prepared
    fun map(i: Int) = mapIndex(prepared.text, stretched, i)
    return PreparedAyah(
      text = stretched,
      columns = prepared.columns.map { PauseColumn(map(it.anchor), it.marks) },
      maddaAnchors = prepared.maddaAnchors.map(::map),
      smallMeemAnchors = prepared.smallMeemAnchors.map(::map),
      highMeemAnchors = prepared.highMeemAnchors.map(::map),
    )
  }

  private fun stretchPrepared(prepared: PreparedAyah, width: Float, opening: Boolean): PreparedAyah {
    val firstCap = if (opening) 10 else 6
    val secondCap = if (opening) 16 else 8
    val maxExtra = if (opening) 5 else 3
    val pauseAnchors = prepared.columns.map { it.anchor }
    var stretched = stretchToWidth(prepared.text, width, firstCap, secondCap, pauseAnchors)
    var result = if (stretched != prepared.text) remapPrepared(prepared, stretched) else prepared
    val spaced = fillWordSpacing(result.text, width, maxExtra)
    if (spaced != result.text) {
      // Word spaces only insert U+0020; mapIndex treats non-tatweel 1:1 via code points —
      // re-map by counting inserted spaces.
      fun mapSpace(index: Int): Int {
        var s = 0
        var d = 0
        while (s < index && s < result.text.length && d < spaced.length) {
          if (spaced[d] == ' ' && (s >= result.text.length || result.text[s] != ' ')) {
            // Count only extras: walk carefully
          }
          val srcCp = result.text.codePointAt(s)
          val dstCp = spaced.codePointAt(d)
          if (dstCp == ' '.code && srcCp != ' '.code) {
            d += 1
            continue
          }
          s += Character.charCount(srcCp)
          d += Character.charCount(dstCp)
        }
        while (d < spaced.length && spaced[d] == ' ' && (s >= result.text.length || result.text.getOrNull(s) != ' ')) {
          d += 1
        }
        return d.coerceAtMost(spaced.length)
      }
      result = PreparedAyah(
        text = spaced,
        columns = result.columns.map { PauseColumn(mapSpace(it.anchor), it.marks) },
        maddaAnchors = result.maddaAnchors.map(::mapSpace),
        smallMeemAnchors = result.smallMeemAnchors.map(::mapSpace),
        highMeemAnchors = result.highMeemAnchors.map(::mapSpace),
      )
    }
    return result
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
  private fun isShortPauseLabel(label: String): Boolean =
    label == "لا" || label == "ج" || label == "ط" || label == "م" || label == "ص" || label == "ۛ"

  private fun isLongPauseLabel(label: String): Boolean =
    label == "صلى" || label == "قلى" || label == "سجدة"

  private fun orderedPauseLabels(marks: List<Int>): List<String> {
    val labels = marks.map(::pauseLabel).filter { it.isNotEmpty() }
    val short = labels.filter(::isShortPauseLabel)
    val long = labels.filter(::isLongPauseLabel)
    val other = labels.filter { !isShortPauseLabel(it) && !isLongPauseLabel(it) }
    return short + long + other
  }

  private fun midAyahPreferredScale(label: String): Float = when {
    isLongPauseLabel(label) -> 0.36f
    label == "ۛ" -> 0.44f
    else -> 0.46f
  }

  private fun onCirclePreferredScale(label: String): Float = when {
    isLongPauseLabel(label) -> 0.28f
    label == "ۛ" -> 0.38f
    else -> 0.34f
  }

  private fun pauseFloorScale(label: String): Float =
    if (isLongPauseLabel(label)) 0.24f else 0.28f

  private fun drawPauseColumns(
    canvas: Canvas,
    lifted: PreparedAyah,
    originX: Float,
    baseline: Float,
    centered: Boolean,
    rowTop: Float,
    ornamentCenters: MutableMap<Int, Pair<Float, Float>>,
  ) {
    val bodySize = arabicPaint.textSize
    val align = arabicPaint.textAlign
    val scaleX = arabicPaint.textScaleX
    val text = lifted.text
    if (text.isEmpty()) return
    val measured = arabicPaint.measureText(text)
    val originRight = if (centered) originX + measured / 2f else originX
    val density = resources.displayMetrics.density
    val columnBottom = baseline - bodySize * 0.58f
    val ornamentTop = baseline - bodySize * 0.08f - ornamentDiameter(2, bodySize) / 2f
    val rowLimit = rowTop - 4f * density
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    for (column in lifted.columns) {
      var x = pauseAnchorX(text, column.anchor, originRight)
      var stackBottom = columnBottom
      var onCircle = false
      // Glue to ﴿n﴾ skipping spaces / tatweel / decorative stops.
      var scan = column.anchor
      while (scan < text.length) {
        val cp = text.codePointAt(scan)
        if (cp == 0x20 || cp == 0x0640 || cp in 0x06EA..0x06ED) {
          scan += Character.charCount(cp)
          continue
        }
        break
      }
      if (scan < text.length) {
        val rest = text.substring(scan, min(text.length, scan + 28))
        val match = ayahMarkerRegex.find(rest)
        if (match != null && match.range.first == 0) {
          val start = scan + match.range.first
          val end = start + match.value.length
          val toEnd = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, end)
          val toStart = arabicPaint.getRunAdvance(text, 0, text.length, 0, text.length, true, start)
          x = originRight - (min(toStart, toEnd) + max(toStart, toEnd)) / 2f
          stackBottom = min(columnBottom, ornamentTop - 3f * density)
          onCircle = true
          parseAyahDigits(match.groupValues[1])?.let { ayah ->
            val topY = stackBottom
            circleWaqfTop[ayah] = min(circleWaqfTop[ayah] ?: Float.MAX_VALUE, topY)
          }
        }
      }
      val labels = orderedPauseLabels(column.marks)
      if (labels.isEmpty()) continue
      var inkBottom = stackBottom
      var previousLabel: String? = null
      for (label in labels) {
        val preferred = if (onCircle) onCirclePreferredScale(label) else midAyahPreferredScale(label)
        val floor = pauseFloorScale(label)
        val gap = when {
          previousLabel == null -> 0f
          label == "ۛ" || previousLabel == "ۛ" -> 3.8f * density
          isShortPauseLabel(previousLabel) && isLongPauseLabel(label) -> 4.2f * density
          onCircle -> 2.2f * density
          else -> 3.0f * density
        }
        if (previousLabel != null) inkBottom -= gap
        val heightRatio = if (label.length > 2) 0.55f else 0.48f
        var scale = preferred
        val needed = bodySize * scale * heightRatio
        if (inkBottom - needed < rowLimit) {
          scale = ((inkBottom - rowLimit) / max(1f, bodySize * heightRatio)).coerceIn(floor, preferred)
        }
        if (inkBottom - bodySize * scale * heightRatio < rowLimit - 6f * density) break
        val markSize = bodySize * scale
        metaPaint.textSize = markSize
        val height = bodySize * scale * heightRatio
        if (label == "ۛ") {
          drawMuanaqaDots(canvas, x, inkBottom, markSize)
        } else {
          val drawY = inkBottom - metaPaint.descent()
          canvas.drawText(label, x, drawY, metaPaint)
        }
        inkBottom -= height
        previousLabel = label
      }
    }
    arabicPaint.textSize = bodySize
    arabicPaint.textAlign = align
    arabicPaint.textScaleX = scaleX
  }

  /** Indo-Pak muʿānaqa: two dots above, one below — iOS spread ~0.15×size. */
  private fun drawMuanaqaDots(canvas: Canvas, centerX: Float, inkBottom: Float, pointSize: Float) {
    val radius = max(1.05f * resources.displayMetrics.density, pointSize * 0.125f)
    val spread = pointSize * 0.15f
    val topY = inkBottom - pointSize * 0.48f + radius
    val bottomY = inkBottom - radius
    val paint = metaPaint
    val oldStyle = paint.style
    paint.style = Paint.Style.FILL
    paint.color = accentColor
    canvas.drawCircle(centerX - spread, topY, radius, paint)
    canvas.drawCircle(centerX + spread, topY, radius, paint)
    canvas.drawCircle(centerX, bottomY, radius, paint)
    paint.style = oldStyle
  }

  private fun placeDeferredCircleWaqf(
    canvas: Canvas,
    ornamentCenters: Map<Int, Pair<Float, Float>>,
    density: Float,
  ) {
    if (circleWaqf.isEmpty()) return
    val bodySize = arabicPaint.textSize.takeIf { it > 1f } ?: (20f * density)
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    for (entry in circleWaqf) {
      val center = ornamentCenters[entry.ayah] ?: continue
      val (cx, midY) = center
      val diameter = ornamentDiameter(toArabicNumerals(entry.ayah).length, bodySize)
      var inkBottom = midY - diameter / 2f - 3f * density
      val ordered = orderedPauseLabelsFromStrings(entry.labels)
      var previous: String? = null
      for (label in ordered) {
        val preferred = onCirclePreferredScale(label)
        val floor = pauseFloorScale(label)
        val gap = when {
          previous == null -> 0f
          label == "ۛ" || previous == "ۛ" -> 3.2f * density
          isShortPauseLabel(previous) && isLongPauseLabel(label) -> 2.8f * density
          else -> 2.2f * density
        }
        if (previous != null) inkBottom -= gap
        val scale = preferred.coerceAtLeast(floor)
        val markSize = bodySize * scale
        metaPaint.textSize = markSize
        val height = bodySize * scale * (if (label.length > 2) 0.55f else 0.48f)
        if (label == "ۛ") drawMuanaqaDots(canvas, cx, inkBottom, markSize)
        else canvas.drawText(label, cx, inkBottom - metaPaint.descent(), metaPaint)
        circleWaqfTop[entry.ayah] = min(circleWaqfTop[entry.ayah] ?: Float.MAX_VALUE, inkBottom - height)
        inkBottom -= height
        previous = label
      }
    }
  }

  private fun orderedPauseLabelsFromStrings(labels: List<String>): List<String> {
    val short = labels.filter(::isShortPauseLabel)
    val long = labels.filter(::isLongPauseLabel)
    val other = labels.filter { !isShortPauseLabel(it) && !isLongPauseLabel(it) }
    return short + long + other
  }

  private fun placeRukuAinAboveCircles(
    canvas: Canvas,
    ornamentCenters: Map<Int, Pair<Float, Float>>,
    density: Float,
  ) {
    val bodySize = arabicPaint.textSize.takeIf { it > 1f } ?: (20f * density)
    metaPaint.color = accentColor
    metaPaint.textAlign = Paint.Align.CENTER
    for (mark in marginMarks) {
      if (mark.kind != "ruku") continue
      val endAyah = mark.endAyah ?: continue
      val center = ornamentCenters[endAyah] ?: continue
      val (cx, midY) = center
      val diameter = ornamentDiameter(toArabicNumerals(endAyah).length, bodySize)
      val ornamentTop = midY - diameter / 2f
      val hasWaqf = circleWaqfTop.containsKey(endAyah)
      val waqfTop = circleWaqfTop[endAyah] ?: (ornamentTop - 3f * density)
      val scale = 0.28f
      val markSize = bodySize * scale
      metaPaint.textSize = markSize
      val height = bodySize * scale * 0.48f
      val inkBottom = if (hasWaqf) waqfTop - 2.2f * density else ornamentTop - 3f * density
      if (inkBottom - height < midY - diameter) continue
      canvas.drawText("ع", cx, inkBottom - metaPaint.descent(), metaPaint)
    }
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

  private fun stretchToWidth(
    text: String,
    available: Float,
    firstCap: Int,
    secondCap: Int,
    pauseAnchors: List<Int> = emptyList(),
  ): String {
    arabicPaint.textScaleX = 1f
    val minimum = HifzKashidaPolicy.apply(text, 0, pauseAnchors = pauseAnchors)
    if (arabicPaint.measureText(minimum) > available) return minimum
    val slots = HifzKashidaPolicy.slots(text, pauseAnchors)
    if (slots.isEmpty()) return fillWordSpacing(minimum, available, maxExtra = 3)
    fun fill(cap: Int): String {
      var low = 0
      var high = slots.size * cap
      var best = minimum
      while (low <= high) {
        val count = (low + high) / 2
        val candidate = HifzKashidaPolicy.apply(text, count, cap, pauseAnchors)
        if (arabicPaint.measureText(candidate) <= available) {
          best = candidate
          low = count + 1
        } else {
          high = count - 1
        }
      }
      return best
    }
    val filled = fill(firstCap)
    return if (arabicPaint.measureText(filled) >= available * 0.97f) filled else fill(secondCap)
  }

  /** Fill small remaining gaps at safe word boundaries; never separate a pause mark or ayah number. */
  private fun fillWordSpacing(text: String, available: Float, maxExtra: Int = 3): String {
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
    val perSlot = max(1, maxExtra)

    fun candidate(count: Int): String {
      val additions = IntArray(chars.size)
      repeat(count) { offset ->
        val slot = slots[offset % slots.size]
        if (additions[slot] < perSlot) additions[slot]++
      }
      return buildString(chars.size + count) {
        chars.forEachIndexed { index, ch ->
          append(ch)
          repeat(additions[index]) { append(' ') }
        }
      }
    }

    var low = 0
    var high = slots.size * perSlot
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
        val host = AccessibilityNodeInfo.obtain(this@Hifz15PageView)
        onInitializeAccessibilityNodeInfo(host)
        ayahHitTargets.indices.forEach { host.addChild(this@Hifz15PageView, it) }
        return host
      }
      val hit = ayahHitTargets.getOrNull(virtualViewId) ?: return null
      val node = AccessibilityNodeInfo.obtain(this@Hifz15PageView, virtualViewId)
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
      node.setParent(this@Hifz15PageView)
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
    const val TAG = "Hifz15Draw"
    const val OPENING_SIDE_INSET = 58f
    const val OPENING_TEXT_TOP = 60f
    const val OPENING_TEXT_BOTTOM = 46f
    const val OPENING_META_BASELINE = 52f
    const val OPENING_BASMALLAH_GAP = 0.5f
    const val INLINE_BISMILLAH = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِیْمِ"
  }
}
