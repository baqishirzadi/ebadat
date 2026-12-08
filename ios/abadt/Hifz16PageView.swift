import UIKit
import CoreText

/**
 * Fixed-line Indo-Pak page drawn with Core Text. React Native Text cannot
 * lengthen Arabic joins on iOS; CTLineCreateJustifiedLine uses the font's
 * kashida, and leftover width is filled with tatweel measured in Core Text.
 * Surah names stay inside the heading band, pause marks sit above the
 * letters, and playback highlight covers only the active ayah's glyphs.
 */
final class Hifz15PageView: UIView {
  @objc var onHifzLinePress: RCTDirectEventBlock?
  @objc var onHifzPagePress: RCTDirectEventBlock?

  private struct Line {
    let number: Int
    let type: String
    let text: String
    let centered: Bool
    let surah: Int?
    let ayahStart: Int?
    let ayahEnd: Int?
  }

  private struct Hit {
    let surah: Int
    let ayah: Int
    let rect: CGRect
  }

  private struct PauseColumn {
    let anchor: Int
    let marks: [Int]
    /// True when the pause sat immediately before `﴿n﴾` in source (end-ayah waqf).
    let gluesToAyah: Bool
    /// Digits of that `﴿n﴾` when `gluesToAyah` (empty otherwise).
    let gluedDigits: String
  }

  private struct PreparedAyah {
    let text: String
    let columns: [PauseColumn]
    let maddaAnchors: [Int]
    let smallMeemAnchors: [Int]
    let highMeemAnchors: [Int]
  }

  private struct AyahSpan {
    let start: Int
    let end: Int
    let ayah: Int
  }

  private struct MarginMark {
    let kind: String
    let line: Int
    let rukuInSurah: Int?
    let ayahCount: Int?
    let rukuInJuz: Int?
    let endAyah: Int?
    let label: String?
    let index: Int?
  }

  /// A shaped line plus the Core Text origin used both to paint and to hit-test.
  private struct DrawnRun {
    let text: NSString
    let line: CTLine
    let font: UIFont
    let originX: CGFloat
    let baseline: CGFloat
    /// Horizontal stretch so short opening ayahs meet both column edges.
    let scaleX: CGFloat
  }

  private enum BoxAlign {
    case left
    case center
    case right
  }

  private static let ayahMarkerRegex: NSRegularExpression = {
    try! NSRegularExpression(pattern: "﴿([٠-٩۰-۹0-9]+)﴾")
  }()

  private static let inlineBismillah = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِیْمِ"
  private static let gold = UIColor(red: 196 / 255, green: 163 / 255, blue: 90 / 255, alpha: 1)

  private var lines: [Line] = []
  private var marginMarks: [MarginMark] = []
  private var pageNumber = 1
  private var juzNumber = 1
  private var headerSurah = 1
  private var headerSurahName = ""
  private var paperColor = UIColor(red: 251 / 255, green: 247 / 255, blue: 239 / 255, alpha: 1)
  private var inkColor = UIColor(red: 26 / 255, green: 46 / 255, blue: 40 / 255, alpha: 1)
  private var accentColor = UIColor(red: 14 / 255, green: 107 / 255, blue: 79 / 255, alpha: 1)
  /// Dark paper (page tone dark / night auto) — ornaments must not use white fills.
  private var isDarkPaper: Bool {
    var r: CGFloat = 0
    var g: CGFloat = 0
    var b: CGFloat = 0
    var a: CGFloat = 0
    paperColor.getRed(&r, green: &g, blue: &b, alpha: &a)
    return (0.299 * r + 0.587 * g + 0.114 * b) < 0.45
  }
  private var topInset: CGFloat = 0
  private var bottomInset: CGFloat = 0
  private var lineCount: CGFloat = 15
  private var fontFamily = "AlQuran IndoPak by QuranWBW"
  /// Row-height fraction for the body. Single size: small 0.46.
  private var bodyScale: CGFloat = 0.46
  private var highlightSurah = 0
  private var highlightAyah = 0
  private var hits: [Hit] = []
  private var touchMoved = false
  private var touchStart = CGPoint.zero
  /// Outer gutter for ruku / rub marks — outside the gold frame, flush left.
  private let marksGutter: CGFloat = 26
  private let leftOuterPad: CGFloat = 2
  private let rightOuterPad: CGFloat = 4
  /// Surah-start notes: مكية/مدنية + ayah count, keyed by surah number.
  private var surahHeadings: [Int: (revelation: String, ayahCount: Int)] = [:]
  /// Top of glued waqf stacks above ayah circles (ayah number → ink Y), for stacking ع.
  private var circleWaqfTop: [Int: CGFloat] = [:]
  /// Drawn ayah runs keyed by page line number (for ruku-on-circle).
  private var runsByLine: [Int: DrawnRun] = [:]
  /// Pause / ع label rects on the current page (for horizontal collision resolve).
  private var pauseLabelRects: [PauseLabelRect] = []
  /// End-ayah ج/لا/… from stripped wrap markers — painted above terminal ﴿n﴾.
  private var circleWaqf: [(ayah: Int, labels: [String])] = []

  private struct PauseLabelRect {
    var rect: CGRect
    let label: String
    let centerX: CGFloat
    var fontSize: CGFloat
    let isLong: Bool
    let onCircle: Bool
    let ayah: Int?
  }

  override init(frame: CGRect) {
    super.init(frame: frame)
    isOpaque = true
    contentMode = .redraw
    isMultipleTouchEnabled = false
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

  @objc func setPageJson(_ raw: String?) {
    guard let raw, let data = raw.data(using: .utf8),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
    pageNumber = json["page"] as? Int ?? pageNumber
    juzNumber = json["juz"] as? Int ?? juzNumber
    headerSurah = json["headerSurah"] as? Int ?? headerSurah
    headerSurahName = json["headerSurahName"] as? String ?? ""
    var parsed: [Line] = []
    if let source = json["lines"] as? [[String: Any]] {
      for (index, item) in source.enumerated() {
        parsed.append(Line(
          number: item["line"] as? Int ?? index + 1,
          type: item["type"] as? String ?? "spacer",
          text: item["text"] as? String ?? "",
          centered: item["centered"] as? Bool ?? false,
          surah: item["surahNumber"] as? Int,
          ayahStart: item["ayahStart"] as? Int,
          ayahEnd: item["ayahEnd"] as? Int
        ))
      }
    }
    lines = parsed
    var marks: [MarginMark] = []
    if let source = json["marginMarks"] as? [[String: Any]] {
      for item in source {
        marks.append(MarginMark(
          kind: item["kind"] as? String ?? "",
          line: item["line"] as? Int ?? 0,
          rukuInSurah: item["rukuInSurah"] as? Int,
          ayahCount: item["ayahCount"] as? Int,
          rukuInJuz: item["rukuInJuz"] as? Int,
          endAyah: item["endAyah"] as? Int,
          label: item["label"] as? String,
          index: item["index"] as? Int
        ))
      }
    }
    marginMarks = marks
    var headings: [Int: (revelation: String, ayahCount: Int)] = [:]
    if let source = json["surahHeadings"] as? [[String: Any]] {
      for item in source {
        guard let surah = item["surah"] as? Int else { continue }
        headings[surah] = (
          revelation: item["revelation"] as? String ?? "",
          ayahCount: item["ayahCount"] as? Int ?? 0
        )
      }
    }
    surahHeadings = headings
    var waqf: [(ayah: Int, labels: [String])] = []
    if let source = json["circleWaqf"] as? [[String: Any]] {
      for item in source {
        guard let ayah = item["ayah"] as? Int, ayah > 0 else { continue }
        let labels = (item["labels"] as? [String] ?? []).filter { !$0.isEmpty }
        if !labels.isEmpty { waqf.append((ayah, labels)) }
      }
    }
    circleWaqf = waqf
    isAccessibilityElement = true
    accessibilityLabel = "Hafiz page \(pageNumber)"
    setNeedsDisplay()
  }

  @objc func setFontFamily(_ family: String?) {
    fontFamily = family?.isEmpty == false ? family! : "AlQuran IndoPak by QuranWBW"
    setNeedsDisplay()
  }

  @objc func setBodyScale(_ value: NSNumber?) {
    // Fixed small size — ignore stale larger payloads so text stays in frame.
    bodyScale = 0.46
    setNeedsDisplay()
  }

  @objc func setPaperColor(_ value: String?) {
    paperColor = Self.color(value, fallback: paperColor)
    backgroundColor = paperColor
    setNeedsDisplay()
  }

  @objc func setInkColor(_ value: String?) {
    inkColor = Self.color(value, fallback: inkColor)
    setNeedsDisplay()
  }

  @objc func setAccentColor(_ value: String?) {
    accentColor = Self.color(value, fallback: accentColor)
    setNeedsDisplay()
  }

  @objc func setContentTop(_ value: NSNumber?) {
    topInset = CGFloat(truncating: value ?? 0)
    setNeedsDisplay()
  }

  @objc func setContentBottom(_ value: NSNumber?) {
    bottomInset = CGFloat(truncating: value ?? 0)
    setNeedsDisplay()
  }

  @objc func setLineCount(_ value: NSNumber?) {
    lineCount = CGFloat(min(max(value?.intValue ?? 15, 1), 32))
    setNeedsDisplay()
  }

  @objc func setActiveSurah(_ value: NSNumber?) {
    highlightSurah = value?.intValue ?? 0
    setNeedsDisplay()
  }

  @objc func setActiveAyah(_ value: NSNumber?) {
    highlightAyah = value?.intValue ?? 0
    setNeedsDisplay()
  }

  override func draw(_ rect: CGRect) {
    guard let ctx = UIGraphicsGetCurrentContext() else { return }
    paperColor.setFill()
    ctx.fill(bounds)

    let outerTop = topInset + 8
    // Leave a band under the gold frame for centered المنزل (outside the board).
    let manzilBand: CGFloat = 20
    let outerBottom = bounds.height - bottomInset - 8 - manzilBand
    // Marks gutter sits left of the gold frame so ruku/ربع never collide with ayahs.
    let frameLeft = leftOuterPad + marksGutter
    let frameRight = bounds.width - rightOuterPad
    guard outerBottom > outerTop + 40, frameRight > frameLeft + 40 else { return }

    let opening = pageNumber <= 2
    let gold = UIColor(red: 196 / 255, green: 163 / 255, blue: 90 / 255, alpha: 1)
    if !opening {
      gold.setStroke()
      ctx.setLineWidth(1)
      ctx.stroke(CGRect(x: frameLeft, y: outerTop, width: frameRight - frameLeft, height: outerBottom - outerTop))
    }

    // Opening column sits inside the floral frame's inner wall (Hifz16View OPENING_ORNAMENT_INSET + band).
    let openingSideInset: CGFloat = 58
    let textLeft: CGFloat = opening ? openingSideInset : frameLeft + 9
    let textRight: CGFloat = opening ? bounds.width - openingSideInset : frameRight - 9
    let textWidth = textRight - textLeft

    // Single-row header: الجزء left | page center | surah right (RTL mushaf).
    let metaFont = UIFont.systemFont(ofSize: 13, weight: .semibold)
    let metaY = opening ? topInset + 52 : outerTop + 3
    let metaStrip = CGRect(x: textLeft, y: metaY, width: textWidth, height: 18)
    let metaThird = metaStrip.width / 3
    drawFittedText(
      "الجزء \(arabicDigits(juzNumber))",
      font: metaFont,
      color: accentColor,
      in: CGRect(x: metaStrip.minX, y: metaStrip.minY, width: metaThird, height: metaStrip.height),
      align: .left
    )
    drawFittedText(
      arabicDigits(pageNumber),
      font: metaFont,
      color: accentColor,
      in: CGRect(x: metaStrip.minX + metaThird, y: metaStrip.minY, width: metaThird, height: metaStrip.height),
      align: .center
    )
    if !headerSurahName.isEmpty {
      drawFittedText(
        headerSurahName,
        font: metaFont,
        color: accentColor,
        in: CGRect(x: metaStrip.maxX - metaThird, y: metaStrip.minY, width: metaThird, height: metaStrip.height),
        align: .right
      )
    }
    let ruleY = metaStrip.maxY + 4
    if !opening {
      gold.setStroke()
      ctx.setLineWidth(1)
      ctx.move(to: CGPoint(x: frameLeft + 7, y: ruleY))
      ctx.addLine(to: CGPoint(x: frameRight - 7, y: ruleY))
      ctx.strokePath()
    }

    // Body starts 6pt under the gold rule.
    let textTop = ruleY + 6
    let textBottom = outerBottom - 5
    let rowHeight = (textBottom - textTop) / lineCount
    guard rowHeight > 8 else { return }

    let ayahLines = lines.filter { $0.type == "ayah" && !$0.text.isEmpty }
    let family = resolvedFontName()
    // Indopak's em box is much taller than its point size. A body at half
    // the row overlaps the next line, so final yeh is cut and the gaps look uneven.
    let fontSize = bodySize(rowHeight: rowHeight, textWidth: textWidth, family: family, samples: ayahLines.map(\.text))
    let bodyFont = UIFont(name: family, size: fontSize) ?? UIFont.systemFont(ofSize: fontSize)

    var openingRows: [Int: CGFloat] = [:]
    if opening {
      let openingLines = lines.filter { $0.type != "spacer" && !$0.text.isEmpty }
      let areaTop = topInset + 60
      let areaBottom = bounds.height - bottomInset - 46
      // Real span (Fatiha name+7 ayahs, Baqarah name+1.5 bismillah+6 ayahs), not a fixed 7.5 slot.
      let span = openingLines.reduce(CGFloat(0)) { partial, line in
        partial + (line.type == "basmallah" ? 1.5 : 1)
      }
      let blockHeight = span * rowHeight
      let band = max(0, areaBottom - areaTop)
      let startY = areaTop + max(0, (band - blockHeight) / 2)
      var y = startY
      for line in openingLines {
        openingRows[line.number] = y
        y += (line.type == "basmallah" ? 1.5 : 1) * rowHeight
      }
    }

    hits.removeAll()
    circleWaqfTop.removeAll(keepingCapacity: true)
    runsByLine.removeAll(keepingCapacity: true)
    pauseLabelRects.removeAll(keepingCapacity: true)
    for line in lines {
      if line.type == "spacer" || line.text.isEmpty { continue }
      let top = openingRows[line.number] ?? (textTop + CGFloat(max(0, min(15, line.number - 1))) * rowHeight)
      let bottom = top + rowHeight
      let lineSize: CGFloat = {
        switch line.type {
        case "surah_name": return fontSize * 0.92
        case "basmallah": return fontSize * 1.02
        default: return fontSize
        }
      }()
      let font = UIFont(name: family, size: lineSize) ?? UIFont.systemFont(ofSize: lineSize)

      if line.type == "surah_name" {
        if opening {
          drawOpeningPlaque(line: line, font: font, textLeft: textLeft, textRight: textRight, top: top, bottom: bottom)
        } else {
          drawHeadingBand(line: line, top: top, bottom: bottom, textLeft: textLeft, textRight: textRight, font: font)
        }
        continue
      }

      let isBasmallah = line.type == "basmallah"
        || (pageNumber == 1 && line.type == "ayah" && line.surah == 1 && line.ayahStart == 1 && line.ayahEnd == 1)
      // Opening pages justify ayahs edge-to-edge; plaque/bismillah stay centered.
      var centered = isBasmallah || (line.centered && !opening)
      if !opening && line.type == "ayah" && centered && !isBasmallah {
        if measure(line.text, font: font) >= textWidth * 0.55 { centered = false }
      }
      if opening && line.type == "ayah" && !isBasmallah {
        centered = false
      }

      let color = line.type == "ayah" ? inkColor : accentColor
      var prepared = line.type == "ayah"
        ? prepareAyahLine(line.text)
        : PreparedAyah(text: line.text, columns: [], maddaAnchors: [], smallMeemAnchors: [], highMeemAnchors: [])
      // Keep the source page breaks, but justify ordinary rows with safe
      // joining-letter kashida. Opening pages stretch harder so short Fatiha
      // lines meet both inner edges.
      if line.type == "ayah" && !centered {
        prepared = stretchPrepared(prepared, font: font, width: textWidth, opening: opening)
      }

      var usedFont = font
      // Width-fit may shrink a dense line; preferred body is the fixed small size.
      let floor = max(11, font.pointSize * 0.88)
      while usedFont.pointSize > floor && measure(prepared.text, font: usedFont) > textWidth {
        let next = usedFont.pointSize - 0.5
        usedFont = UIFont(name: family, size: next) ?? usedFont.withSize(next)
      }
      let lineBaseline = letterBaseline(top: top, rowHeight: rowHeight, font: bodyFont)
      // Wider pause band so صلى / ط / م stay legible above the letters.
      let baseline = line.type == "ayah" ? lineBaseline + bodyFont.pointSize * 0.42 : lineBaseline
      // Non-centered ayahs must meet the right column edge; opening pages may
      // stretch harder. Surah-ending short lines stay centered (no forceFill).
      guard let run = makeDrawnRun(
        prepared.text,
        font: usedFont,
        color: color,
        in: CGRect(x: textLeft, y: baseline, width: textWidth, height: rowHeight),
        centered: centered,
        forceFill: line.type == "ayah" && !centered,
        forceFillCap: opening ? 1.35 : 1.12
      ) else { continue }

      if line.type == "ayah", let surah = line.surah, let start = line.ayahStart {
        paintAyahSpans(
          run: run,
          surah: surah,
          ayahStart: start,
          ayahEnd: line.ayahEnd ?? start,
          rowTop: top,
          rowBottom: bottom
        )
      }
      drawRun(run)
      if line.type == "ayah" {
        runsByLine[line.number] = run
        drawAyahOrnaments(run: run, color: accentColor, rowTop: top, rowBottom: bottom)
        drawRaisedMarks(run: run, anchors: prepared.maddaAnchors, glyph: "\u{0653}", riseEm: 1.0, glyphScale: 1, color: color)
        // Iqlab meem sits in the same band as sukoon. A small lift clears it
        // without climbing into the line above.
        drawRaisedMarks(run: run, anchors: prepared.smallMeemAnchors, glyph: "\u{06E2}", riseEm: 1.08, glyphScale: 1, color: color)
        drawRaisedMarks(run: run, anchors: prepared.highMeemAnchors, glyph: "\u{06E2}", riseEm: 1.32, glyphScale: 0.72, color: color)
        placePauseColumns(run: run, columns: prepared.columns, rowTop: top, rowBottom: bottom)
      }
    }

    placeDeferredCircleWaqf(
      rowTopForLine: { lineNumber in
        openingRows[lineNumber] ?? (textTop + CGFloat(max(0, min(14, lineNumber - 1))) * rowHeight)
      },
      rowHeight: rowHeight
    )
    placeRukuAinAboveCircles(
      rowTopForLine: { lineNumber in
        openingRows[lineNumber] ?? (textTop + CGFloat(max(0, min(14, lineNumber - 1))) * rowHeight)
      },
      rowHeight: rowHeight
    )
    resolvePauseCollisions()
    drawPlacedPauseLabels(color: inkColor, accent: accentColor)

    drawMarginMarks(
      textTop: textTop,
      rowHeight: rowHeight,
      openingRows: openingRows,
      pageBottom: outerBottom,
      marginLeft: opening ? 1 : 1,
      // Opening: margin marks live in the strip left of the floral frame (30pt).
      marginRight: opening ? 28 : frameLeft - 2,
      accent: accentColor,
      opening: opening
    )

    // المنزل centered under the gold frame — outside the Quran board.
    let manzilN = manzilNumber(forSurah: headerSurah > 0 ? headerSurah : firstSurahOnPage())
    let manzilFont = UIFont.systemFont(ofSize: 13, weight: .semibold)
    let manzilBox = CGRect(x: frameLeft, y: outerBottom + 3, width: frameRight - frameLeft, height: 16)
    drawFittedText(
      "المنزل \(arabicDigits(manzilN))",
      font: manzilFont,
      color: accentColor,
      in: manzilBox,
      align: .center
    )
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
    touchMoved = false
    touchStart = touches.first?.location(in: self) ?? .zero
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
    guard let point = touches.first?.location(in: self) else { return }
    if hypot(point.x - touchStart.x, point.y - touchStart.y) > 8 { touchMoved = true }
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
    touchMoved = true
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
    guard let point = touches.first?.location(in: self) else { return }
    if touchMoved || hypot(point.x - touchStart.x, point.y - touchStart.y) > 8 { return }
    if let hit = hits.first(where: { $0.rect.contains(point) }) {
      onHifzLinePress?(["page": pageNumber, "surah": hit.surah, "ayah": hit.ayah])
    } else {
      onHifzPagePress?(["page": pageNumber])
    }
  }

  private func drawHeadingBand(line: Line, top: CGFloat, bottom: CGFloat, textLeft: CGFloat, textRight: CGFloat, font: UIFont) {
    // Nudge the band 2pt down vs ayah rows so it sits clearer under the line above.
    // Height stays bottom - top - 8 (Fatiha/Baqarah use drawOpeningPlaque instead).
    let band = CGRect(x: textLeft, y: top + 6, width: textRight - textLeft, height: max(10, bottom - top - 8))
    let radius: CGFloat = 8
    let dark = isDarkPaper
    accentColor.withAlphaComponent(dark ? 0.16 : 0.10).setFill()
    UIBezierPath(roundedRect: band, cornerRadius: radius).fill()
    accentColor.withAlphaComponent(dark ? 0.70 : 1).setStroke()
    let outer = UIBezierPath(roundedRect: band, cornerRadius: radius)
    outer.lineWidth = 1.4
    outer.stroke()
    Self.gold.withAlphaComponent(dark ? 0.80 : 1).setStroke()
    let inner = UIBezierPath(roundedRect: band.insetBy(dx: 2.2, dy: 2.2), cornerRadius: max(2, radius - 2))
    inner.lineWidth = 0.9
    inner.stroke()

    let withBismillah = needsInlineBismillah(line)
    let meta = line.surah.flatMap { surahHeadings[$0] }
    let cartouchePad: CGFloat = 3
    let cartoucheH = max(14, band.height - 8)
    let cartoucheY = band.midY - cartoucheH / 2
    let sideSize = max(10, min(13, cartoucheH * 0.58))
    let sideFont = UIFont.systemFont(ofSize: sideSize, weight: .semibold)
    let slots = surahSideSlots(
      bandWidth: band.width,
      revelation: meta?.revelation ?? "",
      ayahCount: meta?.ayahCount ?? 0,
      sideFont: sideFont,
      pad: cartouchePad
    )

    if let revelation = meta?.revelation, !revelation.isEmpty, slots.rightWidth > 8 {
      let box = CGRect(x: band.maxX - slots.rightWidth - cartouchePad, y: cartoucheY, width: slots.rightWidth, height: cartoucheH)
      drawSideCartouche(in: box)
      drawInkFittedText(revelation, font: sideFont, color: accentColor, in: box.insetBy(dx: 3, dy: 1), align: .center, minScale: 0.62, clip: true)
    }
    if let count = meta?.ayahCount, count > 0, slots.leftWidth > 8 {
      let box = CGRect(x: band.minX + cartouchePad, y: cartoucheY, width: slots.leftWidth, height: cartoucheH)
      drawSideCartouche(in: box)
      drawInkFittedText(
        "آياتها \(arabicDigits(count))",
        font: sideFont,
        color: accentColor,
        in: box.insetBy(dx: 3, dy: 1),
        align: .center,
        minScale: 0.62,
        clip: true
      )
    }

    let nameFont = UIFont(name: font.fontName, size: font.pointSize) ?? font
    let center = CGRect(
      x: band.minX + slots.leftWidth + cartouchePad + 6,
      y: band.minY + 3,
      width: max(20, band.width - slots.leftWidth - slots.rightWidth - cartouchePad * 2 - 12),
      height: max(8, band.height - 6)
    )
    drawSurahCenterContent(
      name: line.text,
      withBismillah: withBismillah,
      font: nameFont,
      in: center
    )
  }

  private func drawSideCartouche(in box: CGRect) {
    let path = UIBezierPath(roundedRect: box, cornerRadius: max(4, box.height * 0.28))
    if isDarkPaper {
      UIColor.white.withAlphaComponent(0.06).setFill()
    } else {
      UIColor.white.withAlphaComponent(0.88).setFill()
    }
    path.fill()
    Self.gold.withAlphaComponent(isDarkPaper ? 0.85 : 1).setStroke()
    path.lineWidth = 0.8
    path.stroke()
  }

  /// Measured side chips; center keeps at least 42% of the band.
  private func surahSideSlots(
    bandWidth: CGFloat,
    revelation: String,
    ayahCount: Int,
    sideFont: UIFont,
    pad: CGFloat
  ) -> (leftWidth: CGFloat, rightWidth: CGFloat) {
    let maxSide = min(78, max(40, bandWidth * 0.24))
    let minCenter = bandWidth * 0.42
    var right: CGFloat = 0
    var left: CGFloat = 0
    if !revelation.isEmpty {
      right = min(maxSide, measure(revelation, font: sideFont) + 8)
    }
    if ayahCount > 0 {
      left = min(maxSide, measure("آياتها \(arabicDigits(ayahCount))", font: sideFont) + 8)
    }
    let used = left + right + pad * 2 + 12
    if used > bandWidth - minCenter {
      let scale = max(0.55, (bandWidth - minCenter - pad * 2 - 12) / max(1, left + right))
      left *= scale
      right *= scale
    }
    return (left, right)
  }

  /// Surah name (and optional stacked bismillah) clipped to the center slot.
  private func drawSurahCenterContent(name: String, withBismillah: Bool, font: UIFont, in center: CGRect) {
    guard center.width > 4, center.height > 4 else { return }
    if !withBismillah {
      drawInkFittedText(name, font: font, color: accentColor, in: center, align: .center, minScale: 0.62, clip: true)
      return
    }
    let gap: CGFloat = 2
    let nameH = max(8, (center.height - gap) * 0.52)
    let bismH = max(8, center.height - gap - nameH)
    drawInkFittedText(
      name,
      font: font,
      color: accentColor,
      in: CGRect(x: center.minX, y: center.minY, width: center.width, height: nameH),
      align: .center,
      minScale: 0.62,
      clip: true
    )
    drawInkFittedText(
      Self.inlineBismillah,
      font: font,
      color: accentColor,
      in: CGRect(x: center.minX, y: center.maxY - bismH, width: center.width, height: bismH),
      align: .center,
      minScale: 0.62,
      clip: true
    )
  }

  private func drawOpeningPlaque(line: Line, font: UIFont, textLeft: CGFloat, textRight: CGFloat, top: CGFloat, bottom: CGFloat) {
    let width = textRight - textLeft
    let meta = line.surah.flatMap { surahHeadings[$0] }
    let sideProbe = UIFont.systemFont(ofSize: 12, weight: .semibold)
    let slots = surahSideSlots(
      bandWidth: width,
      revelation: meta?.revelation ?? "",
      ayahCount: meta?.ayahCount ?? 0,
      sideFont: sideProbe,
      pad: 2
    )
    let sideGap: CGFloat = 4
    let plaque = CGRect(
      x: textLeft + slots.leftWidth + sideGap,
      y: top + 4,
      width: max(40, width - slots.leftWidth - slots.rightWidth - sideGap * 2),
      height: max(10, bottom - top - 8)
    )
    let notch = plaque.height * 0.35
    let path = UIBezierPath()
    path.move(to: CGPoint(x: plaque.minX + notch, y: plaque.minY))
    path.addLine(to: CGPoint(x: plaque.maxX - notch, y: plaque.minY))
    path.addLine(to: CGPoint(x: plaque.maxX, y: plaque.midY))
    path.addLine(to: CGPoint(x: plaque.maxX - notch, y: plaque.maxY))
    path.addLine(to: CGPoint(x: plaque.minX + notch, y: plaque.maxY))
    path.addLine(to: CGPoint(x: plaque.minX, y: plaque.midY))
    path.close()
    accentColor.withAlphaComponent(0.12).setFill()
    path.fill()
    accentColor.setStroke()
    path.lineWidth = 1.2
    path.stroke()
    let inset = plaque.insetBy(dx: 2.5, dy: 2.5)
    let notch2 = inset.height * 0.35
    let inner = UIBezierPath()
    inner.move(to: CGPoint(x: inset.minX + notch2, y: inset.minY))
    inner.addLine(to: CGPoint(x: inset.maxX - notch2, y: inset.minY))
    inner.addLine(to: CGPoint(x: inset.maxX, y: inset.midY))
    inner.addLine(to: CGPoint(x: inset.maxX - notch2, y: inset.maxY))
    inner.addLine(to: CGPoint(x: inset.minX + notch2, y: inset.maxY))
    inner.addLine(to: CGPoint(x: inset.minX, y: inset.midY))
    inner.close()
    Self.gold.setStroke()
    inner.lineWidth = 0.9
    inner.stroke()

    guard let ctx = UIGraphicsGetCurrentContext() else { return }
    ctx.saveGState()
    ctx.addPath(path.cgPath)
    ctx.clip()
    let nameFont = UIFont(name: font.fontName, size: font.pointSize) ?? font
    drawInkFittedText(
      line.text,
      font: nameFont,
      color: accentColor,
      in: plaque.insetBy(dx: notch * 0.45, dy: 2),
      align: .center,
      minScale: 0.62,
      clip: true
    )
    ctx.restoreGState()

    let sideSize = max(10, min(13, plaque.height * 0.55))
    let sideFont = UIFont.systemFont(ofSize: sideSize, weight: .semibold)
    let cartoucheH = max(14, plaque.height - 4)
    let cartoucheY = plaque.midY - cartoucheH / 2
    if let meta {
      if !meta.revelation.isEmpty, slots.rightWidth > 8 {
        let box = CGRect(x: textRight - slots.rightWidth, y: cartoucheY, width: slots.rightWidth, height: cartoucheH)
        drawSideCartouche(in: box)
        drawInkFittedText(meta.revelation, font: sideFont, color: accentColor, in: box.insetBy(dx: 3, dy: 1), align: .center, minScale: 0.62, clip: true)
      }
      if meta.ayahCount > 0, slots.leftWidth > 8 {
        let box = CGRect(x: textLeft, y: cartoucheY, width: slots.leftWidth, height: cartoucheH)
        drawSideCartouche(in: box)
        drawInkFittedText(
          "آياتها \(arabicDigits(meta.ayahCount))",
          font: sideFont,
          color: accentColor,
          in: box.insetBy(dx: 3, dy: 1),
          align: .center,
          minScale: 0.62,
          clip: true
        )
      }
    }
  }

  private func needsInlineBismillah(_ line: Line) -> Bool {
    guard line.type == "surah_name", let surah = line.surah, surah != 1, surah != 9 else { return false }
    guard let index = lines.firstIndex(where: { $0.number == line.number && $0.type == "surah_name" }) else { return false }
    let next = lines.dropFirst(index + 1).first { $0.type != "spacer" && !$0.text.isEmpty }
    return next?.type != "basmallah"
  }

  private func stretch(_ text: String, font: UIFont, width: CGFloat, pauseAnchors: [Int] = [], opening: Bool = false) -> String {
    let firstCap = opening ? 10 : 6
    let secondCap = opening ? 16 : 8
    let filled = fill(text, font: font, width: width, maxPerSlot: firstCap, pauseAnchors: pauseAnchors)
    if measure(filled, font: font) >= width * 0.97 { return filled }
    return fill(text, font: font, width: width, maxPerSlot: secondCap, pauseAnchors: pauseAnchors)
  }

  /// Widest tatweel fill that still fits. A second, slightly longer cap is used
  /// only when four per join still leaves a visible gap.
  private func fill(_ text: String, font: UIFont, width: CGFloat, maxPerSlot: Int, pauseAnchors: [Int]) -> String {
    let natural = measure(text, font: font)
    if natural >= width { return text }
    let slots = HifzKashida.slots(text, pauseAnchors: pauseAnchors)
    if slots.isEmpty { return text }
    var low = 0
    var high = max(slots.count * maxPerSlot, 8)
    var best = text
    while low <= high {
      let count = (low + high) / 2
      let candidate = HifzKashida.apply(text, count: count, maxPerSlot: maxPerSlot, pauseAnchors: pauseAnchors)
      if measure(candidate, font: font) <= width {
        best = candidate
        low = count + 1
      } else {
        high = count - 1
      }
    }
    return best
  }

  /// Stretch the body after pause marks are lifted, and keep column anchors on the new string.
  private func stretchPrepared(_ prepared: PreparedAyah, font: UIFont, width: CGFloat, opening: Bool = false) -> PreparedAyah {
    let stretched = stretch(
      prepared.text,
      font: font,
      width: width,
      pauseAnchors: prepared.columns.map(\.anchor),
      opening: opening
    )
    var result = prepared
    if stretched != prepared.text {
      func map(_ index: Int) -> Int { mapIndex(prepared.text, stretched, index) }
      result = PreparedAyah(
        text: stretched,
        columns: prepared.columns.map {
          PauseColumn(anchor: map($0.anchor), marks: $0.marks, gluesToAyah: $0.gluesToAyah, gluedDigits: $0.gluedDigits)
        },
        maddaAnchors: prepared.maddaAnchors.map(map),
        smallMeemAnchors: prepared.smallMeemAnchors.map(map),
        highMeemAnchors: prepared.highMeemAnchors.map(map)
      )
    }

    let spaced = fillWordSpacing(result.text, font: font, width: width, maxExtra: opening ? 5 : 3)
    guard spaced.text != result.text else { return result }
    func mapSpacing(_ index: Int) -> Int {
      index + spaced.insertions.reduce(0) { total, entry in
        total + (entry.key < index ? entry.value : 0)
      }
    }
    return PreparedAyah(
      text: spaced.text,
      columns: result.columns.map {
        PauseColumn(anchor: mapSpacing($0.anchor), marks: $0.marks, gluesToAyah: $0.gluesToAyah, gluedDigits: $0.gluedDigits)
      },
      maddaAnchors: result.maddaAnchors.map(mapSpacing),
      smallMeemAnchors: result.smallMeemAnchors.map(mapSpacing),
      highMeemAnchors: result.highMeemAnchors.map(mapSpacing)
    )
  }

  /// Adds evenly distributed word spaces after safe kashida has been exhausted.
  /// Pause clusters and ayah-number boundaries stay attached.
  private func fillWordSpacing(
    _ text: String,
    font: UIFont,
    width: CGFloat,
    maxExtra: Int = 2
  ) -> (text: String, insertions: [Int: Int]) {
    guard !text.isEmpty, measure(text, font: font) < width * 0.97 else { return (text, [:]) }
    let source = text as NSString
    var slots: [Int] = []
    if source.length > 2 {
      for index in 1..<(source.length - 1) where source.character(at: index) == 0x20 {
        let left = source.substring(with: NSRange(location: 0, length: index)).components(separatedBy: " ").last ?? ""
        let right = source.substring(from: index + 1).components(separatedBy: " ").first ?? ""
        guard containsArabicBase(left), containsArabicBase(right),
              !containsProtectedMarkerOrPause(left), !containsProtectedMarkerOrPause(right) else { continue }
        slots.append(index)
      }
    }
    guard !slots.isEmpty else { return (text, [:]) }
    let perSlot = max(1, maxExtra)

    func candidate(_ count: Int) -> (text: String, insertions: [Int: Int]) {
      var insertions: [Int: Int] = [:]
      for offset in 0..<count {
        let slot = slots[offset % slots.count]
        let current = insertions[slot, default: 0]
        if current < perSlot { insertions[slot] = current + 1 }
      }
      var output = ""
      output.reserveCapacity(source.length + count)
      for index in 0..<source.length {
        output.append(contentsOf: source.substring(with: NSRange(location: index, length: 1)))
        if let extra = insertions[index], extra > 0 {
          output.append(String(repeating: " ", count: extra))
        }
      }
      return (output, insertions)
    }

    var low = 0
    var high = slots.count * perSlot
    var best = (text, [Int: Int]())
    while low <= high {
      let count = (low + high) / 2
      let next = candidate(count)
      if measure(next.text, font: font) <= width {
        best = next
        low = count + 1
      } else {
        high = count - 1
      }
    }
    return best
  }

  private func containsArabicBase(_ text: String) -> Bool {
    text.unicodeScalars.contains { scalar in
      (0x0621...0x064A).contains(scalar.value) || scalar.value == 0x0671 || scalar.value == 0x06CC
    }
  }

  private func containsProtectedMarkerOrPause(_ text: String) -> Bool {
    text.unicodeScalars.contains { scalar in
      scalar.value == 0xFD3F || scalar.value == 0xFD3E || scalar.value == 0x0614 || scalar.value == 0x0615 || (0x06D6...0x06DC).contains(scalar.value)
    }
  }

  /// UTF-16 index in `original` after tatweel has been inserted in `stretched`.
  private func mapIndex(_ original: String, _ stretched: String, _ index: Int) -> Int {
    let src = original as NSString
    let dst = stretched as NSString
    let target = min(max(0, index), src.length)
    var s = 0
    var d = 0
    while s < target && s < src.length && d < dst.length {
      let dstUnit = dst.character(at: d)
      let srcUnit = src.character(at: s)
      if dstUnit == 0x0640 && srcUnit != 0x0640 {
        d += 1
        continue
      }
      s += 1
      d += 1
    }
    while d < dst.length && dst.character(at: d) == 0x0640 && (s >= src.length || src.character(at: s) != 0x0640) {
      d += 1
    }
    return min(d, dst.length)
  }

  private func makeDrawnRun(
    _ text: String,
    font: UIFont,
    color: UIColor,
    in box: CGRect,
    centered: Bool,
    forceFill: Bool = false,
    forceFillCap: CGFloat = 1.35
  ) -> DrawnRun? {
    if text.isEmpty { return nil }
    // Tatweel fills the line. Core Text justification stretches final yeh into a dash.
    // Ayah markers use a clear system-font slot so Indopak's decorative brackets do not hide the digits.
    let drawLine = makeAyahLine(text, font: font, color: color)
    var ascent: CGFloat = 0
    var descent: CGFloat = 0
    let natural = CGFloat(CTLineGetTypographicBounds(drawLine, &ascent, &descent, nil))
    var scaleX: CGFloat = 1
    if forceFill && !centered && natural > 1 && natural < box.width * 0.985 {
      scaleX = min(forceFillCap, box.width / natural)
    }
    let layoutWidth = natural * scaleX
    let flush: CGFloat = centered ? 0.5 : 1
    let pen = CGFloat(CTLineGetPenOffsetForFlush(drawLine, flush, Double(box.width / max(scaleX, 0.01))))
    // For scaled RTL flush-right, keep the right edge on the column.
    let originX: CGFloat
    if scaleX != 1 && !centered {
      originX = box.maxX - layoutWidth
    } else {
      originX = box.minX + pen * scaleX
    }
    return DrawnRun(
      text: text as NSString,
      line: drawLine,
      font: font,
      originX: originX,
      baseline: box.minY,
      scaleX: scaleX
    )
  }

  private func ornamentDiameter(digitCount: Int, body: CGFloat) -> CGFloat {
    let base = body * (digitCount >= 3 ? 1.15 : digitCount == 2 ? 1.05 : 0.95)
    return max(16, min(30, base))
  }

  private func makeAyahLine(_ text: String, font: UIFont, color: UIColor) -> CTLine {
    let paragraph = NSMutableParagraphStyle()
    paragraph.baseWritingDirection = .rightToLeft
    paragraph.alignment = .right
    let attr = NSMutableAttributedString(string: text, attributes: [
      .font: font,
      .foregroundColor: color,
      .paragraphStyle: paragraph,
      NSAttributedString.Key(kCTLanguageAttributeName as String): "ar",
    ])
    let ns = text as NSString
    let matches = Self.ayahMarkerRegex.matches(in: text, range: NSRange(location: 0, length: ns.length))
    for match in matches {
      let digits = ns.substring(with: match.range(at: 1))
      let diameter = ornamentDiameter(digitCount: digits.count, body: font.pointSize)
      let slotFont = UIFont.monospacedDigitSystemFont(ofSize: diameter * 0.72, weight: .semibold)
      attr.addAttributes([
        .font: slotFont,
        .foregroundColor: UIColor.clear,
      ], range: match.range)
    }
    return CTLineCreateWithAttributedString(attr)
  }

  private func drawAyahOrnaments(run: DrawnRun, color: UIColor, rowTop: CGFloat, rowBottom: CGFloat) {
    let ns = run.text
    if ns.length == 0 { return }
    let matches = Self.ayahMarkerRegex.matches(in: ns as String, range: NSRange(location: 0, length: ns.length))
    for match in matches {
      let digits = ns.substring(with: match.range(at: 1))
      let startX = CGFloat(CTLineGetOffsetForStringIndex(run.line, match.range.location, nil))
      let endX = CGFloat(CTLineGetOffsetForStringIndex(run.line, match.range.location + match.range.length, nil))
      let centerX = run.originX + ((startX + endX) / 2) * run.scaleX
      let diameter = ornamentDiameter(digitCount: digits.count, body: run.font.pointSize)
      // Sit with the letter body (UIKit Y grows down; smaller k = lower on screen).
      let midY = run.baseline - run.font.pointSize * 0.08
      let clampedY = min(max(midY, rowTop + diameter / 2 + 1), rowBottom - diameter / 2 - 1)
      let rect = CGRect(x: centerX - diameter / 2, y: clampedY - diameter / 2, width: diameter, height: diameter)
      // Light page: cream fill + tint wash. Dark page: paper + soft accent (no white discs).
      if isDarkPaper {
        paperColor.setFill()
        UIBezierPath(ovalIn: rect).fill()
        color.withAlphaComponent(0.22).setFill()
        UIBezierPath(ovalIn: rect).fill()
        color.withAlphaComponent(0.85).setStroke()
      } else {
        UIColor.white.withAlphaComponent(0.92).setFill()
        UIBezierPath(ovalIn: rect).fill()
        color.withAlphaComponent(0.16).setFill()
        UIBezierPath(ovalIn: rect).fill()
        color.setStroke()
      }
      let ring = UIBezierPath(ovalIn: rect.insetBy(dx: 0.7, dy: 0.7))
      ring.lineWidth = 1.2
      ring.stroke()
      let digitSize = diameter * (digits.count >= 3 ? 0.44 : digits.count == 2 ? 0.52 : 0.62)
      let digitFont = UIFont.systemFont(ofSize: digitSize, weight: .semibold)
      drawFittedText(digits, font: digitFont, color: color, in: rect.insetBy(dx: 2, dy: 2), align: .center)
    }
  }

  private func drawMarginMarks(
    textTop: CGFloat,
    rowHeight: CGFloat,
    openingRows: [Int: CGFloat],
    pageBottom: CGFloat,
    marginLeft: CGFloat,
    marginRight: CGFloat,
    accent: UIColor,
    opening: Bool = false
  ) {
    guard marginRight > marginLeft + 8, !marginMarks.isEmpty else { return }
    let width = marginRight - marginLeft
    // Sort by line so collision push is deterministic top-to-bottom.
    func kindRank(_ kind: String) -> Int {
      switch kind {
      case "ruku": return 0
      case "sajdah": return 1
      case "muanaqa": return 2
      case "rub": return 3
      default: return 4
      }
    }
    let ordered = marginMarks.filter { $0.line >= 1 }.sorted {
      $0.line < $1.line || ($0.line == $1.line && kindRank($0.kind) < kindRank($1.kind))
    }
    var occupied: [CGRect] = []
    for mark in ordered {
      let rowTop = openingRows[mark.line] ?? (textTop + CGFloat(max(0, min(14, mark.line - 1))) * rowHeight)
      let rukuH = min(rowHeight * 0.95, 34)
      let noteH = max(10, min(14, rowHeight * 0.36))
      // Opening pages: give معانقة a two-line box so the full word fits in the left gutter.
      let muanaqaH = opening ? max(noteH * 2, min(28, rowHeight * 0.72)) : noteH
      let height = mark.kind == "ruku" ? rukuH : (mark.kind == "muanaqa" ? muanaqaH : noteH)
      // Center ruku / notes on the ending row.
      let y = rowTop + (rowHeight - height) / 2
      var box = CGRect(x: marginLeft, y: y, width: width, height: height)
      // Push down with 4pt air; shrink height instead of pulling onto a prior mark.
      for prior in occupied {
        if box.intersects(prior.insetBy(dx: -1, dy: -4)) {
          box.origin.y = prior.maxY + 4
        }
      }
      if box.maxY > pageBottom - 2 {
        box.size.height = max(8, pageBottom - 2 - box.minY)
      }
      for prior in occupied {
        if box.intersects(prior.insetBy(dx: -1, dy: -4)) {
          box.origin.y = prior.maxY + 4
          box.size.height = max(8, min(box.height, pageBottom - 2 - box.minY))
        }
      }
      if box.height < 8 || box.minY >= pageBottom - 4 { continue }
      if mark.kind == "ruku" {
        drawRukuMark(mark, in: box, accent: accent)
      } else if mark.kind == "sajdah" {
        drawSajdahMarginMark(mark, in: box, accent: accent)
      } else if mark.kind == "muanaqa" {
        drawSideNoteMark(label: mark.label ?? "معانقة", in: box, accent: accent)
      } else if mark.kind == "rub", let label = mark.label {
        drawRubMark(label: label, in: box, accent: accent)
      }
      occupied.append(box)
    }
  }

  private func drawSajdahMarginMark(_ mark: MarginMark, in box: CGRect, accent: UIColor) {
    let index = mark.index ?? 0
    let text = index > 0 ? "سجدة \(arabicDigits(index))" : (mark.label ?? "سجدة")
    drawSideNoteMark(label: text, in: box, accent: accent)
  }

  private func drawSideNoteMark(label: String, in box: CGRect, accent: UIColor) {
    // Taller opening-page boxes can use a slightly larger face so «معانقة» stays readable.
    let base = box.height >= 20
      ? max(8.5, min(11, box.width * 0.36))
      : max(7.5, min(9.5, box.width * 0.32))
    let font = UIFont.systemFont(ofSize: base, weight: .semibold)
    drawInkFittedText(label, font: font, color: accent, in: box, align: .center)
  }

  private func drawRukuMark(_ mark: MarginMark, in box: CGRect, accent: UIColor) {
    // Four equal slots: surah-ruku / ع / ayah-count / juz-ruku — ink centered, never overlaps.
    let cx = box.midX
    let hairClear: CGFloat = 2
    let content = CGRect(x: box.minX, y: box.minY + hairClear, width: box.width, height: max(8, box.height - hairClear * 2))
    let slotH = content.height / 4
    // ≥2.2pt empty band between slot centers implies slot pad from measured ink.
    let minGap: CGFloat = 2.2
    var digitSize = max(7.0, min(8.0, box.width * 0.30))
    var ainSize = max(10, min(11.5, box.width * 0.42))
    let top = arabicDigits(mark.rukuInSurah ?? 0)
    let inner = arabicDigits(mark.ayahCount ?? 0)
    let bottom = arabicDigits(mark.rukuInJuz ?? 0)
    let labels = [top, "ع", inner, bottom]
    var digitFont = UIFont.systemFont(ofSize: digitSize, weight: .semibold)
    var ainFont = UIFont.systemFont(ofSize: ainSize, weight: .semibold)
    for _ in 0..<12 {
      digitFont = UIFont.systemFont(ofSize: digitSize, weight: .semibold)
      ainFont = UIFont.systemFont(ofSize: ainSize, weight: .semibold)
      let fonts = [digitFont, ainFont, digitFont, digitFont]
      let heights = labels.enumerated().map { markInk($0.element, font: fonts[$0.offset]).height }
      let fits = heights.allSatisfy { $0 + minGap <= slotH } || digitSize <= 5.5
      if fits { break }
      digitSize -= 0.3
      ainSize -= 0.35
    }
    if let ctx = UIGraphicsGetCurrentContext() {
      ctx.saveGState()
      accent.withAlphaComponent(0.35).setStroke()
      ctx.setLineWidth(0.35)
      ctx.move(to: CGPoint(x: box.minX + 2, y: box.minY + 0.4))
      ctx.addLine(to: CGPoint(x: box.maxX - 2, y: box.minY + 0.4))
      ctx.strokePath()
      ctx.move(to: CGPoint(x: box.minX + 2, y: box.maxY - 0.4))
      ctx.addLine(to: CGPoint(x: box.maxX - 2, y: box.maxY - 0.4))
      ctx.strokePath()
      ctx.restoreGState()
    }
    let fonts = [digitFont, ainFont, digitFont, digitFont]
    for index in 0..<4 {
      let slot = CGRect(x: content.minX, y: content.minY + CGFloat(index) * slotH, width: content.width, height: slotH)
      let h = markInk(labels[index], font: fonts[index]).height
      let inkBottom = slot.midY + h / 2
      drawInkLabel(labels[index], font: fonts[index], color: accent, centerX: cx, inkBottom: inkBottom)
    }
  }

  private func drawRubMark(label: String, in box: CGRect, accent: UIColor) {
    let printed: String
    switch label {
    case "ربع": printed = "الربع"
    case "نصف": printed = "النصف"
    case "ثلاثة": printed = "الثلثة"
    default: printed = label
    }
    let font = UIFont.systemFont(ofSize: max(8, min(9.5, box.width * 0.34)), weight: .semibold)
    drawInkFittedText(printed, font: font, color: accent, in: box, align: .center)
  }

  private func drawRun(_ run: DrawnRun) {
    guard let ctx = UIGraphicsGetCurrentContext() else { return }
    ctx.saveGState()
    ctx.translateBy(x: run.originX, y: run.baseline)
    ctx.scaleBy(x: run.scaleX, y: -1)
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
    CTLineDraw(run.line, ctx)
    ctx.restoreGState()
  }

  /// Highlight and hit-test each ayah's own glyphs. Fill hugs ink bounds, soft-clipped to the row.
  private func paintAyahSpans(run: DrawnRun, surah: Int, ayahStart: Int, ayahEnd: Int, rowTop: CGFloat, rowBottom: CGFloat) {
    let spans = ayahSpans(run.text, startAyah: ayahStart, endAyah: ayahEnd)
    let rowH = max(1, rowBottom - rowTop)
    // Soft clip: leave pause-band room above, allow a little bowl bleed below.
    // Looser than the ink pad so the taller band is not clipped back to ink.
    let paintClipTop = rowTop + rowH * 0.20
    let paintClipBottom = rowBottom + rowH * 0.14
    var highlights: [CGRect] = []
    for span in spans where span.end > span.start {
      let startX = CGFloat(CTLineGetOffsetForStringIndex(run.line, span.start, nil)) * run.scaleX
      let endX = CGFloat(CTLineGetOffsetForStringIndex(run.line, span.end, nil)) * run.scaleX
      let glyphLeft = run.originX + min(startX, endX)
      let glyphRight = run.originX + max(startX, endX)
      let hit = CGRect(x: glyphLeft, y: rowTop, width: max(1, glyphRight - glyphLeft), height: max(1, rowBottom - rowTop))
      if hit.width > 1 { hits.append(Hit(surah: surah, ayah: span.ayah, rect: hit)) }
      guard highlightSurah == surah && highlightAyah == span.ayah && highlightAyah > 0 else { continue }
      let ink = spanInkBounds(run: run, start: span.start, end: span.end)
        ?? CGRect(x: glyphLeft, y: rowTop + rowH * 0.35, width: max(1, glyphRight - glyphLeft), height: max(8, rowH * 0.55))
      // Extra side pad so ﴿n﴾ does not sit flush on the border; taller dy for readability.
      // RTL: ayah ends on the left — trim a hair there so the band does not invade the next ayah.
      let sidePad: CGFloat = 7
      let endTrim: CGFloat = 3
      var visual = ink.insetBy(dx: -sidePad, dy: -4.5)
      visual = CGRect(
        x: visual.minX + endTrim,
        y: visual.minY,
        width: max(1, visual.width - endTrim),
        height: visual.height
      )
      let clippedTop = max(visual.minY, paintClipTop)
      let clippedBottom = min(visual.maxY, paintClipBottom)
      visual = CGRect(
        x: visual.minX,
        y: clippedTop,
        width: max(1, visual.width),
        height: max(8, clippedBottom - clippedTop)
      )
      if let previous = highlights.last,
         abs(previous.minY - visual.minY) < 1,
         visual.maxX >= previous.minX - 1 {
        let merged = previous.union(visual)
        highlights[highlights.count - 1] = merged
      } else {
        highlights.append(visual)
      }
    }
    for visual in highlights {
      let radius: CGFloat = min(6, visual.height * 0.35)
      if isDarkPaper {
        accentColor.withAlphaComponent(0.22).setFill()
      } else {
        UIColor(red: 184 / 255, green: 230 / 255, blue: 204 / 255, alpha: 0.55).setFill()
      }
      UIBezierPath(roundedRect: visual, cornerRadius: radius).fill()
      let strokeWidth: CGFloat = 1.5
      let border = visual.insetBy(dx: strokeWidth / 2, dy: strokeWidth / 2)
      if border.width > strokeWidth && border.height > strokeWidth {
        let stroke = UIBezierPath(roundedRect: border, cornerRadius: max(0, radius - strokeWidth / 2))
        stroke.lineWidth = strokeWidth
        if isDarkPaper {
          accentColor.withAlphaComponent(0.90).setStroke()
        } else {
          UIColor(red: 36 / 255, green: 140 / 255, blue: 100 / 255, alpha: 0.9).setStroke()
        }
        stroke.stroke()
      }
    }
  }

  /// View-space ink box for a UTF-16 substring of a drawn run (CT y-up → UIKit y-down).
  private func spanInkBounds(run: DrawnRun, start: Int, end: Int) -> CGRect? {
    guard end > start, let runs = CTLineGetGlyphRuns(run.line) as? [CTRun], !runs.isEmpty else { return nil }
    var union = CGRect.null
    for ctRun in runs {
      let runRange = CTRunGetStringRange(ctRun)
      let s = max(runRange.location, start)
      let e = min(runRange.location + runRange.length, end)
      if e <= s { continue }
      let local = CFRange(location: s - runRange.location, length: e - s)
      let bounds = CTRunGetImageBounds(ctRun, nil, local)
      if bounds.isNull || bounds.isInfinite || bounds.height < 0.5 { continue }
      let view = CGRect(
        x: run.originX + bounds.minX * run.scaleX,
        y: run.baseline - bounds.maxY,
        width: max(1, bounds.width * run.scaleX),
        height: max(1, bounds.height)
      )
      union = union.isNull ? view : union.union(view)
    }
    return union.isNull ? nil : union
  }

  private func ayahSpans(_ text: NSString, startAyah: Int, endAyah: Int) -> [AyahSpan] {
    if text.length == 0 { return [] }
    let matches = Self.ayahMarkerRegex.matches(in: text as String, range: NSRange(location: 0, length: text.length))
    if matches.isEmpty { return [AyahSpan(start: 0, end: text.length, ayah: startAyah)] }
    var result: [AyahSpan] = []
    var last = 0
    for match in matches {
      let end = match.range.location + match.range.length
      let digits = text.substring(with: match.range(at: 1))
      let ayah = parseAyahDigits(digits) ?? startAyah
      if end > last { result.append(AyahSpan(start: last, end: end, ayah: ayah)) }
      last = end
    }
    if last < text.length {
      result.append(AyahSpan(start: last, end: text.length, ayah: endAyah))
    }
    return result
  }

  private func parseAyahDigits(_ value: String) -> Int? {
    var result = 0
    var any = false
    for scalar in value.unicodeScalars {
      let digit: Int
      switch scalar.value {
      case 0x0660...0x0669: digit = Int(scalar.value - 0x0660)
      case 0x06F0...0x06F9: digit = Int(scalar.value - 0x06F0)
      case 48...57: digit = Int(scalar.value - 48)
      default: return nil
      }
      any = true
      result = result * 10 + digit
    }
    return any && result > 0 ? result : nil
  }

  private func prepareAyahLine(_ raw: String) -> PreparedAyah {
    let source = raw as NSString
    if source.length == 0 {
      return PreparedAyah(text: raw, columns: [], maddaAnchors: [], smallMeemAnchors: [], highMeemAnchors: [])
    }
    let out = NSMutableString()
    var columns: [PauseColumn] = []
    var madda: [Int] = []
    var meem: [Int] = []
    var highMeem: [Int] = []
    var cluster: [Int] = []
    /// Source index just after the pause cluster — used to detect end-ayah glue in the original line.
    var clusterEndInSource = 0
    func flushPause() {
      if cluster.isEmpty { return }
      let glue = endAyahDigitsAfterPause(in: source, from: clusterEndInSource)
      columns.append(PauseColumn(
        anchor: out.length,
        marks: cluster,
        gluesToAyah: glue != nil,
        gluedDigits: glue ?? ""
      ))
      cluster.removeAll(keepingCapacity: true)
    }
    var index = 0
    while index < source.length {
      let (cp, len) = codePoint(in: source, at: index)
      if isPauseMark(cp) {
        if cluster.isEmpty { clusterEndInSource = index + len }
        else { clusterEndInSource = index + len }
        cluster.append(cp)
        index += len
        continue
      }
      // Empty-centre / decorative stop dots (ؕ۫ companions) never enter the body run.
      if isDecorativeStopMark(cp) {
        if !cluster.isEmpty { clusterEndInSource = index + len }
        index += len
        continue
      }
      flushPause()
      if !isArabicBase(cp) {
        out.append(source.substring(with: NSRange(location: index, length: len)))
        index += len
        continue
      }
      let anchor = out.length
      out.append(source.substring(with: NSRange(location: index, length: len)))
      index += len
      var marks: [Int] = []
      while index < source.length {
        let (mark, markLen) = codePoint(in: source, at: index)
        if !isAttachedMark(mark) { break }
        marks.append(mark)
        index += markLen
      }
      let stackedMadda = marks.contains(0x0651) && marks.contains(0x0653)
      let hasSmallMeem = marks.contains(0x06E2)
      // Shadda or dammatan already fills the band the meem wants.
      let highStack = hasSmallMeem && (marks.contains(0x0651) || marks.contains(0x064C))
      if stackedMadda { madda.append(anchor) }
      if highStack { highMeem.append(anchor) }
      else if hasSmallMeem { meem.append(anchor) }
      for mark in marks {
        if stackedMadda && mark == 0x0653 { continue }
        if hasSmallMeem && mark == 0x06E2 { continue }
        if let scalar = scalarValue(mark) { out.append(String(scalar)) }
      }
    }
    flushPause()
    return PreparedAyah(text: out as String, columns: columns, maddaAnchors: madda, smallMeemAnchors: meem, highMeemAnchors: highMeem)
  }

  /// In the *source* line (pauses still present), return digits of `﴿n﴾` if it follows only ignorables.
  private func endAyahDigitsAfterPause(in text: NSString, from index: Int) -> String? {
    var i = min(max(0, index), text.length)
    while i < text.length {
      let (cp, len) = codePoint(in: text, at: i)
      if isWhitespace(cp) || cp == 0x0640 || isSkipAfterPause(cp) || isPauseMark(cp) {
        i += len
        continue
      }
      break
    }
    guard i < text.length else { return nil }
    let restLen = min(28, text.length - i)
    guard let match = Self.ayahMarkerRegex.firstMatch(
      in: text as String,
      range: NSRange(location: i, length: restLen)
    ), match.range.location == i else { return nil }
    return text.substring(with: match.range(at: 1))
  }

  private func scalarValue(_ codePoint: Int) -> Unicode.Scalar? {
    guard (0...0x10FFFF).contains(codePoint) else { return nil }
    return Unicode.Scalar(UInt32(codePoint))
  }

  private func isPauseMark(_ codePoint: Int) -> Bool {
    codePoint == 0x0614 || codePoint == 0x0615
      || (0x06D6...0x06DC).contains(codePoint)
      || codePoint == 0x06E9
  }

  /// U+06EA–U+06ED decorate pauses (e.g. ؕ۫) and must not collide with ط labels.
  private func isDecorativeStopMark(_ codePoint: Int) -> Bool {
    (0x06EA...0x06ED).contains(codePoint)
  }

  /// Short printed labels for Indo-Pak stop/wasl signs (and sajdah).
  private func pauseLabel(_ codePoint: Int) -> String {
    switch codePoint {
    case 0x06D6: return "صلى"
    case 0x06D7: return "قلى"
    case 0x06D8: return "م"
    case 0x06D9: return "لا"
    case 0x06DA: return "ج"
    case 0x06DB: return "ۛ"
    case 0x06DC: return "ص"
    case 0x0615, 0x0614: return "ط"
    case 0x06E9: return "سجدة"
    default: return scalarValue(codePoint).map(String.init) ?? ""
    }
  }

  private func isArabicBase(_ codePoint: Int) -> Bool {
    (0x0621...0x064A).contains(codePoint) || codePoint == 0x0671 || codePoint == 0x06CC
  }

  private func isAttachedMark(_ codePoint: Int) -> Bool {
    if isPauseMark(codePoint) { return false }
    if codePoint == 0x06E2 { return true }
    guard let scalar = scalarValue(codePoint) else { return false }
    switch scalar.properties.generalCategory {
    case .nonspacingMark, .spacingMark, .enclosingMark: return true
    default: return false
    }
  }

  private func codePoint(in text: NSString, at index: Int) -> (value: Int, length: Int) {
    let unit = Int(text.character(at: index))
    if (0xD800...0xDBFF).contains(unit), index + 1 < text.length {
      let low = Int(text.character(at: index + 1))
      if (0xDC00...0xDFFF).contains(low) {
        return (((unit - 0xD800) << 10) + (low - 0xDC00) + 0x10000, 2)
      }
    }
    return (unit, 1)
  }

  private func codePointBefore(_ text: NSString, _ index: Int) -> (value: Int, length: Int)? {
    if index <= 0 || index > text.length { return nil }
    let previous = index - 1
    let unit = Int(text.character(at: previous))
    if (0xDC00...0xDFFF).contains(unit), previous > 0 {
      let high = Int(text.character(at: previous - 1))
      if (0xD800...0xDBFF).contains(high) {
        return (((high - 0xD800) << 10) + (unit - 0xDC00) + 0x10000, 2)
      }
    }
    return (unit, 1)
  }

  private func isWhitespace(_ codePoint: Int) -> Bool {
    guard let scalar = scalarValue(codePoint) else { return false }
    return CharacterSet.whitespacesAndNewlines.contains(scalar)
  }

  private func rangeCenter(_ run: DrawnRun, start: Int, end: Int) -> CGFloat {
    let safeEnd = min(max(end, start), run.text.length)
    let safeStart = min(max(0, start), safeEnd)
    let a = CGFloat(CTLineGetOffsetForStringIndex(run.line, safeStart, nil))
    let b = CGFloat(CTLineGetOffsetForStringIndex(run.line, safeEnd, nil))
    return run.originX + ((a + b) / 2) * run.scaleX
  }

  private func pauseCenter(_ run: DrawnRun, anchor: Int) -> CGFloat {
    let text = run.text
    var start = min(max(0, anchor), text.length)
    var end = start
    while start > 0, let previous = codePointBefore(text, start), isWhitespace(previous.value) {
      start -= previous.length
    }
    while end < text.length {
      let (cp, len) = codePoint(in: text, at: end)
      if !isWhitespace(cp) { break }
      end += len
    }
    return rangeCenter(run, start: start, end: end)
  }

  private func drawRaisedMarks(run: DrawnRun, anchors: [Int], glyph: String, riseEm: CGFloat, glyphScale: CGFloat, color: UIColor) {
    if anchors.isEmpty || run.text.length == 0 { return }
    let size = run.font.pointSize * glyphScale
    let font = UIFont(name: run.font.fontName, size: size) ?? run.font.withSize(size)
    let inkBottom = run.baseline - run.font.pointSize * riseEm
    for anchor in anchors where anchor >= 0 && anchor < run.text.length {
      let (_, len) = codePoint(in: run.text, at: anchor)
      let x = rangeCenter(run, start: anchor, end: anchor + len)
      drawMark(glyph, font: font, color: color, centerX: x, inkBottom: inkBottom)
    }
  }

  /// Short Indo-Pak stop/wasl signs (nearest the circle).
  private func isShortPauseLabel(_ label: String) -> Bool {
    label == "لا" || label == "ج" || label == "ط" || label == "م" || label == "ص" || label == "ۛ"
  }

  /// U+06DB muʿānaqa — nonspacing Mn is unreadable via system font; we draw three dots.
  private func isMuanaqaLabel(_ label: String) -> Bool {
    label == "ۛ"
  }

  /// Longer printed signs (صلى / قلى / سجدة) sit above short ones.
  private func isLongPauseLabel(_ label: String) -> Bool {
    label == "صلى" || label == "قلى" || label == "سجدة"
  }

  /// Bottom→top order on an ayah circle: short, then long. Keep source order within each band.
  private func orderedPauseLabels(_ marks: [Int]) -> [String] {
    let labels = marks.map(pauseLabel).filter { !$0.isEmpty }
    let short = labels.filter(isShortPauseLabel)
    let long = labels.filter(isLongPauseLabel)
    let other = labels.filter { !isShortPauseLabel($0) && !isLongPauseLabel($0) }
    return short + long + other
  }

  /// Mid-ayah gap between stacked pause labels (larger than on-circle — faces are bigger).
  private func midAyahPauseGap(between lower: String, and upper: String) -> CGFloat {
    if isMuanaqaLabel(lower) || isMuanaqaLabel(upper) { return 3.8 }
    let crossBand = (isShortPauseLabel(lower) && isLongPauseLabel(upper))
      || (isLongPauseLabel(lower) && isShortPauseLabel(upper))
    // صلى/قلى above ج/لا — clear of each other without climbing into the line above.
    return crossBand ? 4.2 : 3.0
  }

  private func midAyahPreferredScale(for label: String) -> CGFloat {
    if isMuanaqaLabel(label) { return 0.44 }
    // Long marks smaller so ج/لا under صلى/قلى stay readable in the inter-row band.
    return isLongPauseLabel(label) ? 0.36 : 0.46
  }

  private func midAyahFloorScale(for label: String) -> CGFloat {
    if isMuanaqaLabel(label) { return 0.28 }
    return isLongPauseLabel(label) ? 0.24 : 0.28
  }

  /// Place pause labels (mid-ayah or glued to ﴿n﴾) into `pauseLabelRects` — drawn after collision resolve.
  private func placePauseColumns(run: DrawnRun, columns: [PauseColumn], rowTop: CGFloat, rowBottom: CGFloat) {
    if columns.isEmpty || run.text.length == 0 { return }
    let body = run.font.pointSize
    for column in columns {
      var x = pauseCenter(run, anchor: column.anchor)
      var gluedAyah: Int? = nil
      var onCircle = false
      var rowLimit = rowTop + 1
      // Prefer the prepare-time glue flag (survives kashida remap); fall back to live scan.
      let gluedRange: (range: NSRange, digits: String)? = {
        if column.gluesToAyah, !column.gluedDigits.isEmpty,
           let ayah = parseAyahDigits(column.gluedDigits),
           let marker = findAyahMarker(in: run.text, ayah: ayah) {
          return (marker, column.gluedDigits)
        }
        return ayahMarkerAfterPause(in: run.text, from: column.anchor)
      }()
      let upcoming = orderedPauseLabels(column.marks)
      let multi = upcoming.count >= 2
      // Single marks sit above the body; multi stacks lift clear of harakat and borrow
      // a little inter-row gap so صلى/قلى above ج stay separated without hitting the line above.
      var stackBottom = run.baseline - body * (multi ? 0.68 : 0.58)
      if multi { rowLimit = rowTop - 4 }
      if let glued = gluedRange {
        x = rangeCenter(run, start: glued.range.location, end: glued.range.location + glued.range.length)
        let digitCount = max(1, glued.digits.count)
        let ornamentTop = paintedOrnamentTop(run: run, digitCount: digitCount, rowTop: rowTop, rowBottom: rowBottom)
        gluedAyah = parseAyahDigits(glued.digits)
        onCircle = true
        stackBottom = ornamentTop - (multi ? 3.5 : 3)
        rowLimit = rowTop - (multi ? 8 : 4)
      }
      let labels = upcoming
      if labels.isEmpty { continue }

      if onCircle {
        let packed = packCircleWaqfStack(
          labels: labels,
          centerX: x,
          stackBottom: stackBottom,
          rowLimit: rowLimit,
          body: body,
          ayah: gluedAyah
        )
        if let ayah = gluedAyah {
          if packed.placedAny {
            let previous = circleWaqfTop[ayah] ?? .greatestFiniteMagnitude
            circleWaqfTop[ayah] = min(previous, packed.placedTop)
          } else {
            let previous = circleWaqfTop[ayah] ?? .greatestFiniteMagnitude
            circleWaqfTop[ayah] = min(previous, stackBottom)
          }
        }
        continue
      }

      // Mid-ayah: short→long, per-label scale, short↔long gap so صلى/قلى clear ج/لا.
      packMidAyahPauseStack(
        labels: labels,
        centerX: x,
        stackBottom: stackBottom,
        rowLimit: rowLimit,
        body: body
      )
    }
  }

  /// Pack mid-ayah waqf like on-circle stacks, with more air (larger faces).
  private func packMidAyahPauseStack(
    labels: [String],
    centerX: CGFloat,
    stackBottom: CGFloat,
    rowLimit: CGFloat,
    body: CGFloat
  ) {
    var inkBottom = stackBottom
    var previousLabel: String? = nil
    for label in labels {
      let preferred = midAyahPreferredScale(for: label)
      let floor = midAyahFloorScale(for: label)
      var scale = preferred
      var gap = previousLabel.map { midAyahPauseGap(between: $0, and: label) } ?? 0
      var placed = false
      for _ in 0..<16 {
        let font = UIFont.systemFont(ofSize: body * scale, weight: .semibold)
        let bounds = markInk(label, font: font)
        // Slight pad — system Arabic ink bounds often under-report glyph extent.
        let pad = body * scale * (isLongPauseLabel(label) ? 0.10 : 0.06)
        let height = max(bounds.height, body * scale * 0.42) + pad
        let targetBottom = previousLabel == nil ? inkBottom : inkBottom - gap
        let crossBand = previousLabel.map { lower in
          (isShortPauseLabel(lower) && isLongPauseLabel(label))
            || (isLongPauseLabel(lower) && isShortPauseLabel(label))
            || isMuanaqaLabel(lower) || isMuanaqaLabel(label)
        } ?? false
        let gapFloor: CGFloat = crossBand ? 3.6 : 2.6
        if targetBottom - height < rowLimit {
          if scale > floor + 0.01 {
            scale = max(floor, scale * 0.88)
            continue
          }
          if gap > gapFloor {
            gap = max(gapFloor, gap - 0.3)
            continue
          }
          break
        }
        let rect = CGRect(
          x: centerX + bounds.minX - bounds.width / 2,
          y: targetBottom - height,
          width: max(1, bounds.width),
          height: height
        )
        // Refuse overlap with the previous label in this mid-ayah stack.
        if let last = pauseLabelRects.last,
           !last.onCircle,
           abs(last.centerX - centerX) < 0.5,
           last.rect.insetBy(dx: -0.5, dy: -0.5).intersects(rect) {
          if scale > floor + 0.01 {
            scale = max(floor, scale * 0.88)
            continue
          }
          if gap > gapFloor {
            gap = max(gapFloor, gap - 0.3)
            continue
          }
          break
        }
        pauseLabelRects.append(PauseLabelRect(
          rect: rect,
          label: label,
          centerX: centerX,
          fontSize: body * scale,
          isLong: isLongPauseLabel(label),
          onCircle: false,
          ayah: nil
        ))
        previousLabel = label
        inkBottom = rect.minY
        placed = true
        break
      }
      if !placed { break }
    }
  }

  /// Glue when ﴿n﴾ follows the pause after only spaces / tatweel / format / annotation dots.
  private func ayahMarkerAfterPause(in text: NSString, from anchor: Int) -> (range: NSRange, digits: String)? {
    let start = min(max(0, anchor), text.length)
    // Walk forward across ignorable gap; also accept a small look-back if stretch remap overshot into the marker.
    var index = start
    var steps = 0
    while index < text.length && steps < 16 {
      let (cp, len) = codePoint(in: text, at: index)
      if isWhitespace(cp) || cp == 0x0640 || isSkipAfterPause(cp) {
        index += len
        steps += 1
        continue
      }
      break
    }
    let searchFrom: Int
    if index < text.length, text.character(at: index) == 0xFD3F {
      searchFrom = index
    } else if start > 0 {
      // Remap sometimes lands one unit inside / after a space cluster — scan a short window.
      searchFrom = max(0, start - 2)
    } else {
      searchFrom = index
    }
    let restLen = min(24, text.length - searchFrom)
    guard restLen > 0 else { return nil }
    let match = Self.ayahMarkerRegex.firstMatch(
      in: text as String,
      range: NSRange(location: searchFrom, length: restLen)
    )
    guard let match else { return nil }
    // Only glue when nothing but ignorables sits between the pause anchor and ﴿n﴾.
    var cursor = min(start, match.range.location)
    let markerStart = match.range.location
    while cursor < markerStart {
      let (cp, len) = codePoint(in: text, at: cursor)
      if isWhitespace(cp) || cp == 0x0640 || isSkipAfterPause(cp) {
        cursor += len
        continue
      }
      return nil
    }
    let digits = text.substring(with: match.range(at: 1))
    return (match.range, digits)
  }

  private func isSkipAfterPause(_ codePoint: Int) -> Bool {
    // Decorative dots / Quran annotation marks / zero-width format between pause and ﴿n﴾.
    if codePoint == 0x06EC || codePoint == 0x06EB || codePoint == 0x06EA
      || codePoint == 0x06ED || codePoint == 0x06E9 {
      return true
    }
    // ZWSP, ZWNJ, ZWJ, WNJ, BOM, Arabic letter mark, etc.
    if codePoint == 0x200B || codePoint == 0x200C || codePoint == 0x200D
      || codePoint == 0x200E || codePoint == 0x200F || codePoint == 0xFEFF
      || codePoint == 0x061C || codePoint == 0x2060 {
      return true
    }
    guard let scalar = scalarValue(codePoint) else { return false }
    return scalar.properties.generalCategory == .format
  }

  /// Find the drawn run that contains terminal `﴿ayah﴾` (first match wins).
  private func runContainingAyahMarker(_ ayah: Int) -> (run: DrawnRun, marker: NSRange, line: Int)? {
    let ordered = runsByLine.keys.sorted()
    for line in ordered {
      guard let run = runsByLine[line] else { continue }
      if let marker = findAyahMarker(in: run.text, ayah: ayah) {
        return (run, marker, line)
      }
    }
    return nil
  }

  /// Short→long order for deferred circle waqf (same as glued pause columns).
  private func orderedCircleWaqfLabels(_ labels: [String]) -> [String] {
    let short = labels.filter(isShortPauseLabel)
    let long = labels.filter(isLongPauseLabel)
    let other = labels.filter { !isShortPauseLabel($0) && !isLongPauseLabel($0) }
    return short + long + other
  }

  /// Gap between two consecutive on-circle waqf labels (short↔long needs more air).
  private func circleWaqfGap(between lower: String, and upper: String) -> CGFloat {
    // Muʿānaqa dots need extra clearance from ج/لا so the triangle stays distinct.
    if isMuanaqaLabel(lower) || isMuanaqaLabel(upper) { return 3.2 }
    let crossBand = (isShortPauseLabel(lower) && isLongPauseLabel(upper))
      || (isLongPauseLabel(lower) && isShortPauseLabel(upper))
    return crossBand ? 2.8 : 2.2
  }

  /// Preferred body-scale for one on-circle label (long marks start smaller; muʿānaqa slightly larger).
  private func circleWaqfPreferredScale(for label: String) -> CGFloat {
    if isMuanaqaLabel(label) { return 0.38 }
    return isLongPauseLabel(label) ? 0.28 : 0.34
  }

  private func circleWaqfFloorScale(for label: String) -> CGFloat {
    if isMuanaqaLabel(label) { return 0.28 }
    return isLongPauseLabel(label) ? 0.20 : 0.24
  }

  /// Pack short→long waqf above a circle without overlapping; returns the top of the stack.
  @discardableResult
  private func packCircleWaqfStack(
    labels: [String],
    centerX: CGFloat,
    stackBottom: CGFloat,
    rowLimit: CGFloat,
    body: CGFloat,
    ayah: Int?
  ) -> (placedTop: CGFloat, placedAny: Bool) {
    let ordered = orderedCircleWaqfLabels(labels)
    guard !ordered.isEmpty else { return (stackBottom, false) }
    var inkBottom = stackBottom
    var placedTop = stackBottom
    var placedAny = false
    var previousLabel: String? = nil
    for label in ordered {
      let preferred = circleWaqfPreferredScale(for: label)
      let floor = circleWaqfFloorScale(for: label)
      var scale = preferred
      var gap = previousLabel.map { circleWaqfGap(between: $0, and: label) } ?? 0
      var placed = false
      for _ in 0..<16 {
        let font = UIFont.systemFont(ofSize: body * scale, weight: .semibold)
        let bounds = markInk(label, font: font)
        let height = max(bounds.height, body * scale * 0.42)
        let targetBottom = previousLabel == nil ? inkBottom : inkBottom - gap
        if targetBottom - height < rowLimit {
          if scale > floor + 0.01 {
            scale = max(floor, scale * 0.90)
            continue
          }
          if gap > 1.6 {
            gap = max(1.6, gap - 0.3)
            continue
          }
          break
        }
        let rect = CGRect(
          x: centerX + bounds.minX - bounds.width / 2,
          y: targetBottom - height,
          width: max(1, bounds.width),
          height: height
        )
        // Refuse overlap with the previous label in this stack.
        if let last = pauseLabelRects.last,
           last.onCircle,
           last.ayah == ayah,
           abs(last.centerX - centerX) < 0.5,
           last.rect.insetBy(dx: -0.5, dy: -0.5).intersects(rect) {
          if scale > floor + 0.01 {
            scale = max(floor, scale * 0.90)
            continue
          }
          if gap > 1.6 {
            gap = max(1.6, gap - 0.3)
            continue
          }
          break
        }
        pauseLabelRects.append(PauseLabelRect(
          rect: rect,
          label: label,
          centerX: centerX,
          fontSize: body * scale,
          isLong: isLongPauseLabel(label),
          onCircle: true,
          ayah: ayah
        ))
        placedTop = rect.minY
        placedAny = true
        previousLabel = label
        inkBottom = rect.minY
        placed = true
        break
      }
      if !placed { break }
    }
    return (placedTop, placedAny)
  }

  /// Paint ج/لا/… that were glued to stripped wrap markers onto the terminal ﴿n﴾ circle.
  private func placeDeferredCircleWaqf(
    rowTopForLine: (Int) -> CGFloat,
    rowHeight: CGFloat
  ) {
    for entry in circleWaqf {
      guard let found = runContainingAyahMarker(entry.ayah) else { continue }
      let run = found.run
      let marker = found.marker
      let body = run.font.pointSize
      let x = rangeCenter(run, start: marker.location, end: marker.location + marker.length)
      let digitCount = max(1, arabicDigits(entry.ayah).count)
      let rowTop = rowTopForLine(found.line)
      let rowBottom = rowTop + rowHeight
      let ornamentTop = paintedOrnamentTop(run: run, digitCount: digitCount, rowTop: rowTop, rowBottom: rowBottom)
      // Multi-mark stacks (ج+صلى / ۛ+ج) need more air above the circle and may borrow
      // a bit more of the inter-row gap so the long mark / ruku ع is not dropped.
      let multi = entry.labels.count >= 2
      let hasMuanaqa = entry.labels.contains(where: isMuanaqaLabel)
      let packed = packCircleWaqfStack(
        labels: entry.labels,
        centerX: x,
        stackBottom: ornamentTop - (hasMuanaqa ? 4.2 : (multi ? 3.5 : 3)),
        rowLimit: rowTop - (hasMuanaqa ? 10 : (multi ? 8 : 4)),
        body: body,
        ayah: entry.ayah
      )
      if packed.placedAny {
        let previous = circleWaqfTop[entry.ayah] ?? .greatestFiniteMagnitude
        circleWaqfTop[entry.ayah] = min(previous, packed.placedTop)
      }
    }
  }

  /// Indo-Pak: رکو ع sits above the waqf column on the end-ayah circle (margin stack stays).
  private func placeRukuAinAboveCircles(
    rowTopForLine: (Int) -> CGFloat,
    rowHeight: CGFloat
  ) {
    for mark in marginMarks where mark.kind == "ruku" {
      guard let endAyah = mark.endAyah, endAyah > 0 else { continue }
      guard let run = runsByLine[mark.line] else { continue }
      guard let marker = findAyahMarker(in: run.text, ayah: endAyah) else { continue }
      let body = run.font.pointSize
      let x = rangeCenter(run, start: marker.location, end: marker.location + marker.length)
      let digitCount = max(1, arabicDigits(endAyah).count)
      let rowTop = rowTopForLine(mark.line)
      let rowBottom = rowTop + rowHeight
      let ornamentTop = paintedOrnamentTop(run: run, digitCount: digitCount, rowTop: rowTop, rowBottom: rowBottom)
      // Above waqf (or 3pt above the circle if no waqf). Skip if no room — never drop into ﴿n﴾.
      let hasWaqfStack = circleWaqfTop[endAyah] != nil
      let gap: CGFloat = hasWaqfStack ? 2.4 : 2.2
      let waqfTop = circleWaqfTop[endAyah] ?? (ornamentTop - 3)
      let scale: CGFloat = 0.28
      let font = UIFont.systemFont(ofSize: body * scale, weight: .semibold)
      let bounds = markInk("ع", font: font)
      let height = bounds.height
      let inkBottom = waqfTop - gap
      // Tall waqf stacks (ۛ+ج) already borrow inter-row gap — allow ع the same headroom.
      if inkBottom - height < rowTop - 6 { continue }
      let rect = CGRect(
        x: x + bounds.minX - bounds.width / 2,
        y: inkBottom - height,
        width: max(1, bounds.width),
        height: height
      )
      pauseLabelRects.append(PauseLabelRect(
        rect: rect,
        label: "ع",
        centerX: x,
        fontSize: body * scale,
        isLong: false,
        onCircle: true,
        ayah: endAyah
      ))
    }
  }

  /// Separate stacked labels vertically; shrink wide signs for neighbor (horizontal) hits.
  private func resolvePauseCollisions() {
    for _ in 0..<10 {
      var changed = false
      for i in 0..<pauseLabelRects.count {
        for j in (i + 1)..<pauseLabelRects.count {
          var a = pauseLabelRects[i]
          var b = pauseLabelRects[j]
          if !a.rect.insetBy(dx: -0.5, dy: -0.5).intersects(b.rect) { continue }
          let sameCircle = a.onCircle && b.onCircle && a.ayah != nil && a.ayah == b.ayah
          let sameMidStack = !a.onCircle && !b.onCircle && abs(a.centerX - b.centerX) < 1.0
          // Same column (circle or mid-ayah): nudge the upper label up instead of only shrinking.
          if sameCircle || sameMidStack {
            let upperIsA = a.rect.maxY < b.rect.maxY
            var upper = upperIsA ? a : b
            let lower = upperIsA ? b : a
            let overlap = lower.rect.minY - upper.rect.maxY
            let lift = max(1, -overlap + 1)
            let newMaxY = upper.rect.maxY - lift
            let font = UIFont.systemFont(ofSize: upper.fontSize, weight: .semibold)
            let bounds = markInk(upper.label, font: font)
            upper.rect = CGRect(
              x: upper.centerX + bounds.minX - bounds.width / 2,
              y: newMaxY - bounds.height,
              width: max(1, bounds.width),
              height: bounds.height
            )
            if upperIsA { pauseLabelRects[i] = upper } else { pauseLabelRects[j] = upper }
            if upper.onCircle, let ayah = upper.ayah {
              let previous = circleWaqfTop[ayah] ?? .greatestFiniteMagnitude
              circleWaqfTop[ayah] = min(previous, upper.rect.minY)
            }
            changed = true
            continue
          }
          // Neighbor circles / adjacent mid-ayah: prefer shrinking the wider / long sign.
          let shrinkA = a.isLong || (!b.isLong && a.rect.width >= b.rect.width)
          if shrinkA {
            if shrinkPauseRect(&a, factor: 0.88) { pauseLabelRects[i] = a; changed = true }
          } else {
            if shrinkPauseRect(&b, factor: 0.88) { pauseLabelRects[j] = b; changed = true }
          }
        }
      }
      if !changed { break }
    }
  }

  @discardableResult
  private func shrinkPauseRect(_ item: inout PauseLabelRect, factor: CGFloat) -> Bool {
    let nextSize = item.fontSize * factor
    if nextSize < 7 { return false }
    let font = UIFont.systemFont(ofSize: nextSize, weight: .semibold)
    let bounds = markInk(item.label, font: font)
    let inkBottom = item.rect.maxY
    item.fontSize = nextSize
    item.rect = CGRect(
      x: item.centerX + bounds.minX - bounds.width / 2,
      y: inkBottom - bounds.height,
      width: max(1, bounds.width),
      height: bounds.height
    )
    return true
  }

  private func drawPlacedPauseLabels(color: UIColor, accent: UIColor) {
    for item in pauseLabelRects {
      let font = UIFont.systemFont(ofSize: item.fontSize, weight: .semibold)
      // All Indo-Pak pause marks (mid-ayah and on-circle) use accent so stacks read clear of body ink.
      let paint = accent
      drawInkLabel(item.label, font: font, color: paint, centerX: item.centerX, inkBottom: item.rect.maxY)
    }
  }

  /// Top edge of the painted ﴿n﴾ oval — same math as `drawAyahOrnaments` (including clamp).
  private func paintedOrnamentTop(run: DrawnRun, digitCount: Int, rowTop: CGFloat, rowBottom: CGFloat) -> CGFloat {
    let diameter = ornamentDiameter(digitCount: digitCount, body: run.font.pointSize)
    let midY = run.baseline - run.font.pointSize * 0.08
    let clampedY = min(max(midY, rowTop + diameter / 2 + 1), rowBottom - diameter / 2 - 1)
    return clampedY - diameter / 2
  }

  /// Standard 7 manzils of the Quran by surah number.
  private func manzilNumber(forSurah surah: Int) -> Int {
    switch surah {
    case ...4: return 1
    case 5...9: return 2
    case 10...16: return 3
    case 17...25: return 4
    case 26...36: return 5
    case 37...49: return 6
    default: return 7
    }
  }

  private func firstSurahOnPage() -> Int {
    for line in lines {
      if let surah = line.surah, surah > 0 { return surah }
    }
    return 1
  }

  private func findAyahMarker(in text: NSString, ayah: Int) -> NSRange? {
    let wanted = arabicDigits(ayah)
    let matches = Self.ayahMarkerRegex.matches(in: text as String, range: NSRange(location: 0, length: text.length))
    for match in matches {
      let digits = text.substring(with: match.range(at: 1))
      if digits == wanted { return match.range }
    }
    return nil
  }

  /// Visual triangle for muʿānaqa (drawn near the bottom of the packing slot).
  private func muanaqaVisualBounds(pointSize: CGFloat) -> CGRect {
    let width = pointSize * 0.50
    let height = pointSize * 0.48
    return CGRect(x: 0, y: -height, width: width, height: height)
  }

  /// Packing slot = visual dots + headroom so the next short mark clears the upper dots.
  private func muanaqaInkBounds(pointSize: CGFloat) -> CGRect {
    let visual = muanaqaVisualBounds(pointSize: pointSize)
    let pad = pointSize * 0.24
    return CGRect(x: 0, y: -(visual.height + pad), width: visual.width, height: visual.height + pad)
  }

  private func markInk(_ text: String, font: UIFont) -> CGRect {
    if isMuanaqaLabel(text) {
      return muanaqaInkBounds(pointSize: font.pointSize)
    }
    let bounds = CTLineGetImageBounds(makeLine(text, font: font, color: .black), nil)
    if bounds.isNull || bounds.isInfinite || bounds.height < 0.5 {
      return CGRect(x: 0, y: 0, width: font.pointSize, height: font.pointSize * 0.45)
    }
    return bounds
  }

  private func drawMark(_ text: String, font: UIFont, color: UIColor, centerX: CGFloat, inkBottom: CGFloat) {
    drawInkLabel(text, font: font, color: color, centerX: centerX, inkBottom: inkBottom)
  }

  /// Indo-Pak muʿānaqa: two dots above, one below — readable at short-mark sizes.
  private func drawMuanaqaDots(color: UIColor, centerX: CGFloat, inkBottom: CGFloat, pointSize: CGFloat) {
    guard let ctx = UIGraphicsGetCurrentContext() else { return }
    // Draw in the lower visual band; packer reserved headroom above via muanaqaInkBounds.
    let bounds = muanaqaVisualBounds(pointSize: pointSize)
    let radius = max(1.05, pointSize * 0.125)
    let topY = inkBottom + bounds.minY + radius + pointSize * 0.02
    let bottomY = inkBottom - radius - pointSize * 0.02
    let spread = bounds.width * 0.30
    let centers = [
      CGPoint(x: centerX - spread, y: topY),
      CGPoint(x: centerX + spread, y: topY),
      CGPoint(x: centerX, y: bottomY),
    ]
    ctx.saveGState()
    color.setFill()
    for c in centers {
      let r = CGRect(x: c.x - radius, y: c.y - radius, width: radius * 2, height: radius * 2)
      ctx.fillEllipse(in: r)
    }
    ctx.restoreGState()
  }

  /// Draw by glyph ink bounds so Arabic system labels keep their full point size.
  private func drawInkLabel(_ text: String, font: UIFont, color: UIColor, centerX: CGFloat, inkBottom: CGFloat) {
    guard !text.isEmpty else { return }
    if isMuanaqaLabel(text) {
      drawMuanaqaDots(color: color, centerX: centerX, inkBottom: inkBottom, pointSize: font.pointSize)
      return
    }
    guard let ctx = UIGraphicsGetCurrentContext() else { return }
    let line = makeLine(text, font: font, color: color)
    let bounds = markInk(text, font: font)
    let baseline = inkBottom + bounds.minY
    let originX = centerX - bounds.midX
    ctx.saveGState()
    ctx.translateBy(x: originX, y: baseline)
    ctx.scaleBy(x: 1, y: -1)
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
    CTLineDraw(line, ctx)
    ctx.restoreGState()
  }

  /// Fit by ink height (not typographic ascent+descent) so cartouche text stays readable.
  private func drawInkFittedText(
    _ text: String,
    font: UIFont,
    color: UIColor,
    in box: CGRect,
    align: BoxAlign,
    minScale: CGFloat = 0.62,
    clip: Bool = false
  ) {
    guard !text.isEmpty, box.width > 2, box.height > 2, let ctx = UIGraphicsGetCurrentContext() else { return }
    var size = font.pointSize
    let floor = max(7.5, font.pointSize * minScale)
    var used = font
    while size > floor {
      used = UIFont(name: font.fontName, size: size) ?? font.withSize(size)
      let ink = markInk(text, font: used)
      if measure(text, font: used) <= box.width && ink.height <= box.height * 0.92 { break }
      size -= 0.5
    }
    let line = makeLine(text, font: used, color: color)
    var ascent: CGFloat = 0
    var descent: CGFloat = 0
    let natural = CGFloat(CTLineGetTypographicBounds(line, &ascent, &descent, nil))
    let ink = markInk(text, font: used)
    let scale = min(1, max(minScale, min(box.width / max(1, natural), box.height * 0.92 / max(1, ink.height))))
    let drawnWidth = natural * scale
    let baseline = box.midY + (ascent - descent) / 2
    let left: CGFloat
    switch align {
    case .left: left = box.minX
    case .center: left = box.midX - drawnWidth / 2
    case .right: left = box.maxX - drawnWidth
    }
    ctx.saveGState()
    if clip { ctx.clip(to: box) }
    ctx.translateBy(x: left, y: baseline)
    ctx.scaleBy(x: scale, y: -1)
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
    CTLineDraw(line, ctx)
    ctx.restoreGState()
  }

  private func drawFittedText(_ text: String, font: UIFont, color: UIColor, in box: CGRect, align: BoxAlign) {
    guard !text.isEmpty, box.width > 2, box.height > 2, let ctx = UIGraphicsGetCurrentContext() else { return }
    let (used, scale) = fitFont(text, base: font, maxWidth: box.width, maxHeight: box.height * 0.92)
    let line = makeLine(text, font: used, color: color)
    var ascent: CGFloat = 0
    var descent: CGFloat = 0
    let natural = CGFloat(CTLineGetTypographicBounds(line, &ascent, &descent, nil))
    let drawnWidth = natural * scale
    let baseline = box.midY + (ascent - descent) / 2
    let left: CGFloat
    switch align {
    case .left: left = box.minX
    case .center: left = box.midX - drawnWidth / 2
    case .right: left = box.maxX - drawnWidth
    }
    ctx.saveGState()
    ctx.translateBy(x: left, y: baseline)
    ctx.scaleBy(x: scale, y: -1)
    ctx.textMatrix = .identity
    ctx.textPosition = .zero
    CTLineDraw(line, ctx)
    ctx.restoreGState()
  }

  private func fitFont(_ text: String, base: UIFont, maxWidth: CGFloat, maxHeight: CGFloat) -> (UIFont, CGFloat) {
    var size = base.pointSize
    // Keep page/juz from over-shrinking relative to the 14pt meta chrome.
    let floor = max(10, base.pointSize * 0.78)
    var used = base
    while size > floor {
      used = UIFont(name: base.fontName, size: size) ?? base.withSize(size)
      if measure(text, font: used) <= maxWidth && typographicHeight(text, font: used) <= maxHeight {
        return (used, 1)
      }
      size -= 0.5
    }
    while size > 8 && typographicHeight(text, font: used) > maxHeight {
      size -= 0.5
      used = UIFont(name: base.fontName, size: size) ?? base.withSize(size)
    }
    let width = max(1, measure(text, font: used))
    let scale = min(1, max(0.92, maxWidth / width))
    return (used, scale)
  }

  private func typographicHeight(_ text: String, font: UIFont) -> CGFloat {
    var ascent: CGFloat = 0
    var descent: CGFloat = 0
    CTLineGetTypographicBounds(makeLine(text, font: font, color: .black), &ascent, &descent, nil)
    return ascent + descent
  }

  /// Largest body whose ink, including the yeh bowl and tall marks, fits the row.
  private func bodySize(rowHeight: CGFloat, textWidth: CGFloat, family: String, samples: [String]) -> CGFloat {
    let preferred = min(rowHeight * bodyScale, min(38, rowHeight * 0.82))
    var size = preferred
    // Keep size steps visible: never shrink below ~92% of the preferred body.
    let floor = max(12, preferred * 0.92)
    // Large/xlarge get a higher ink ceiling so settings steps stay visible.
    let inkCap = rowHeight * (bodyScale >= 0.60 ? 0.76 : bodyScale >= 0.48 ? 0.70 : 0.66)
    while size > floor {
      let font = UIFont(name: family, size: size) ?? UIFont.systemFont(ofSize: size)
      let ink = inkSpan(font)
      let widest = samples.map { measure($0, font: font) }.max() ?? 0
      if ink <= inkCap && widest <= textWidth { break }
      size -= 0.5
    }
    return max(floor, size)
  }

  /// Bias slack upward: more room above the letters for waqf columns.
  private func letterBaseline(top: CGFloat, rowHeight: CGFloat, font: UIFont) -> CGFloat {
    let bounds = inkBounds(font)
    let ascent = max(1, bounds.maxY)
    let descent = max(1, -bounds.minY)
    let slack = max(0, rowHeight - (ascent + descent))
    // Put ~70% of free space above the ink box for larger pause labels.
    return top + slack * 0.70 + ascent
  }

  /// Tallest mark to deepest bowl. Indopak's em box is much larger than the ink and must not set the size.
  private func inkSpan(_ font: UIFont) -> CGFloat {
    let bounds = inkBounds(font)
    return max(1, bounds.maxY - bounds.minY)
  }

  private func inkBounds(_ font: UIFont) -> CGRect {
    let sample = "بِالْهُدٰی جَقّٰي"
    return CTLineGetImageBounds(makeLine(sample, font: font, color: .black), nil)
  }

  private func makeLine(_ text: String, font: UIFont, color: UIColor) -> CTLine {
    let paragraph = NSMutableParagraphStyle()
    paragraph.baseWritingDirection = .rightToLeft
    paragraph.alignment = .right
    let attr = NSAttributedString(string: text, attributes: [
      .font: font,
      .foregroundColor: color,
      .paragraphStyle: paragraph,
      NSAttributedString.Key(kCTLanguageAttributeName as String): "ar",
    ])
    return CTLineCreateWithAttributedString(attr)
  }

  private func measure(_ text: String, font: UIFont) -> CGFloat {
    if text.isEmpty { return 0 }
    let line = text.contains("﴿") ? makeAyahLine(text, font: font, color: .black) : makeLine(text, font: font, color: .black)
    return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
  }

  private func resolvedFontName() -> String {
    if UIFont(name: fontFamily, size: 16) != nil { return fontFamily }
    if fontFamily.lowercased().contains("indopak") { return "AlQuran IndoPak by QuranWBW" }
    return "AlQuran IndoPak by QuranWBW"
  }

  private func arabicDigits(_ value: Int) -> String {
    let map: [Character] = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"]
    return String(String(value).map { ch -> Character in
      if let d = ch.wholeNumberValue { return map[d] }
      return ch
    })
  }

  private static func color(_ value: String?, fallback: UIColor) -> UIColor {
    guard var hex = value?.trimmingCharacters(in: .whitespacesAndNewlines), !hex.isEmpty else { return fallback }
    if hex.hasPrefix("#") { hex.removeFirst() }
    guard hex.count == 6, let n = Int(hex, radix: 16) else { return fallback }
    return UIColor(
      red: CGFloat((n >> 16) & 0xFF) / 255,
      green: CGFloat((n >> 8) & 0xFF) / 255,
      blue: CGFloat(n & 0xFF) / 255,
      alpha: 1
    )
  }
}

private enum HifzKashida {
  private static let tatweel: Character = "\u{0640}"
  private static let marks = CharacterSet(charactersIn: "\u{064B}"..."\u{065F}")
    .union(CharacterSet(charactersIn: "\u{0670}\u{06D6}\u{06D7}\u{06D8}\u{06D9}\u{06DA}\u{06DB}\u{06DC}\u{06DD}\u{06DE}\u{06DF}\u{06E0}\u{06E1}\u{06E2}\u{06E3}\u{06E4}\u{06E5}\u{06E6}\u{06E7}\u{06E8}\u{06E9}\u{06EA}\u{06EB}\u{06EC}\u{06ED}"))
  static func slots(_ text: String, pauseAnchors: [Int] = []) -> [Int] {
    let chars = Array(text)
    let protectedAnchors = Set(pauseAnchors.map { anchor in
      text.distance(from: text.startIndex, to: String.Index(utf16Offset: min(max(0, anchor), (text as NSString).length), in: text))
    })
    var bestByWord: [Int: (insertAt: Int, score: CGFloat)] = [:]
    var i = 0
    while i < chars.count - 1 {
      // Marks sit on the same Swift character as their letter, so compare the base.
      guard let base = chars[i].unicodeScalars.first,
            carrierScalars.contains(base),
            !cannotJoinScalars.contains(base),
            !isAllahWord(chars, at: i) else {
        i += 1
        continue
      }
      var j = i + 1
      while j < chars.count, isMarkCluster(chars[j]) { j += 1 }
      // A pause glued to a space is one character. It is not a letter, so no
      // tatweel may go before it — that was turning the final yeh of بالهدی into a dash.
      if j < chars.count, let next = chars[j].unicodeScalars.first,
         isJoiningLetter(next), !cannotJoinScalars.contains(next),
         !protectedAnchors.contains(where: { $0 > i && $0 <= j }) {
        let wordStart = findWordStart(chars, from: i)
        let wordEnd = findWordEnd(chars, from: i)
        let middle = CGFloat(wordStart + wordEnd) / 2
        let score = 1 - abs(CGFloat(i) - middle) / CGFloat(max(chars.count, 1))
        if bestByWord[wordStart] == nil || score > bestByWord[wordStart]!.score {
          bestByWord[wordStart] = (j, score)
        }
      }
      i += 1
    }
    return bestByWord.values.map(\.insertAt).sorted()
  }

  private static func findWordStart(_ chars: [Character], from index: Int) -> Int {
    var start = index
    while start > 0 {
      let previous = chars[start - 1]
      if previous.isWhitespace || previous == "﴿" || previous == "﴾" { break }
      start -= 1
    }
    return start
  }

  private static func findWordEnd(_ chars: [Character], from index: Int) -> Int {
    var end = index
    while end < chars.count {
      let current = chars[end]
      if current.isWhitespace || current == "﴿" || current == "﴾" { break }
      end += 1
    }
    return end
  }

  private static func isAllahWord(_ chars: [Character], at index: Int) -> Bool {
    let start = findWordStart(chars, from: index)
    let end = findWordEnd(chars, from: index)
    let word = String(chars[start..<end])
    let normalized = String(word.unicodeScalars.filter { scalar in
      scalar.value != 0x0640 && !marks.contains(scalar)
    })
    return normalized.replacingOccurrences(of: "ٱ", with: "ا").contains("الله")
  }

  private static let carrierScalars: Set<Unicode.Scalar> = Set("بتثجحخسشصضطظكلمنهفقييی".unicodeScalars)
  private static let cannotJoinScalars: Set<Unicode.Scalar> = Set("اأإآٱدذرزوؤءة".unicodeScalars)

  private static func isJoiningLetter(_ scalar: Unicode.Scalar) -> Bool {
    if scalar.value == 0x0640 { return false }
    switch scalar.value {
    case 0x0621...0x064A, 0x0671, 0x06CC: return true
    default: return false
    }
  }

  private static func isMarkCluster(_ ch: Character) -> Bool {
    !ch.unicodeScalars.isEmpty && ch.unicodeScalars.allSatisfy { marks.contains($0) }
  }

  static func apply(_ text: String, count: Int, maxPerSlot: Int, pauseAnchors: [Int] = []) -> String {
    let points = slots(text, pauseAnchors: pauseAnchors)
    if points.isEmpty || count <= 0 { return text }
    let cap = max(1, min(12, maxPerSlot))
    let extras = min(count, points.count * cap)
    var inserts = [Int: Int]()
    var placed = 0
    while placed < extras {
      var progressed = false
      let lowest = points.map { inserts[$0] ?? 0 }.min() ?? 0
      for point in points {
        if placed >= extras { break }
        let current = inserts[point] ?? 0
        if current > lowest || current >= cap { continue }
        inserts[point] = current + 1
        placed += 1
        progressed = true
      }
      if !progressed { break }
    }
    var out = ""
    for (index, ch) in text.enumerated() {
      if let extra = inserts[index], extra > 0 {
        out.append(String(repeating: tatweel, count: extra))
      }
      out.append(ch)
    }
    return out
  }
}

@objc(Hifz16PageManager)
final class Hifz16PageManager: RCTViewManager {
  override class func moduleName() -> String! { "Hifz15PageView" }
  override class func requiresMainQueueSetup() -> Bool { true }
  override func view() -> UIView! { Hifz15PageView() }
}
