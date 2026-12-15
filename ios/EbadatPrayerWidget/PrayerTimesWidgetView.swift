import SwiftUI
import WidgetKit

/// Every line of the medium widget is sized by this Vazirmatn reference,
/// so Dari, Pashto and English share one frame and nothing moves when the
/// app language changes.
private let referenceFont = "Vazirmatn"
private let referenceSample = "صبح ظهر"

struct PrayerTimesWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: PrayerTimesWidgetEntry

  private var snapshot: WidgetSnapshot? { entry.snapshot }
  private var isPashto: Bool { snapshot?.appLanguage == "pashto" }
  private var isEnglish: Bool { snapshot?.appLanguage == "english" }
  private var isTurkish: Bool { snapshot?.appLanguage == "turkish" }
  private var isArabic: Bool { snapshot?.appLanguage == "arabic" }
  private var isLatin: Bool { isEnglish || isTurkish }
  private var isDari: Bool { !isLatin && !isPashto && !isArabic }
  private var hijriPrimary: Bool { isEnglish || isTurkish || isArabic }
  private var uiFontRegular: String { "Vazirmatn" }
  private var uiFontBold: String { "Vazirmatn-Bold" }
  /// Pashto uses the same line box as Dari so the prayer times stay inside the chip.
  private var pashtoGlyphScale: CGFloat { 1 }

  private static let weekdayEnglish: [String: String] = [
    "یکشنبه": "Sun", "دوشنبه": "Mon", "سه‌شنبه": "Tue", "سې‌شنبه": "Tue",
    "چهارشنبه": "Wed", "پنجشنبه": "Thu", "جمعه": "Fri", "شنبه": "Sat",
  ]
  private static let solarMonthEnglish: [String: String] = [
    "حمل": "Hamal", "ثور": "Sawr", "جوزا": "Jawza", "سرطان": "Saratan",
    "اسد": "Asad", "سنبله": "Sonbola", "میزان": "Mizan", "عقرب": "Aqrab",
    "قوس": "Qaws", "جدی": "Jadi", "دلو": "Dalw", "حوت": "Hut",
  ]
  private static let hijriMonthEnglish: [String: String] = [
    "محرم": "Muharram", "صفر": "Safar", "ربیع‌الاول": "Rabi I", "ربیع‌الثانی": "Rabi II",
    "جمادی‌الاول": "Jumada I", "جمادی‌الثانی": "Jumada II", "رجب": "Rajab", "شعبان": "Shaban",
    "رمضان": "Ramadan", "شوال": "Shawwal", "ذوالقعده": "Dhul Qadah", "ذوالحجه": "Dhul Hijjah",
  ]
  private static let gregMonthDari: [String: String] = [
    "JAN": "جنوری", "FEB": "فبروری", "MAR": "مارچ", "APR": "اپریل",
    "MAY": "می", "JUN": "جون", "JUL": "جولای", "AUG": "اگست",
    "SEP": "سپتمبر", "OCT": "اکتوبر", "NOV": "نومبر", "DEC": "دسمبر",
  ]
  private static let gregMonthPashto: [String: String] = [
    "JAN": "جنوري", "FEB": "فبروري", "MAR": "مارچ", "APR": "اپرېل",
    "MAY": "مۍ", "JUN": "جون", "JUL": "جولای", "AUG": "اګست",
    "SEP": "سپتمبر", "OCT": "اکتوبر", "NOV": "نومبر", "DEC": "ډسمبر",
  ]
  private static let prayerEnglish: [String: String] = [
    "fajr": "Fajr", "dhuhr": "Dhuhr", "asr": "Asr", "maghrib": "Maghrib", "isha": "Isha",
  ]

  private func easternDigits(_ value: String) -> String {
    let map: [Character: Character] = [
      "0": "٠", "1": "١", "2": "٢", "3": "٣", "4": "٤",
      "5": "٥", "6": "٦", "7": "٧", "8": "٨", "9": "٩",
    ]
    return String(value.map { map[$0] ?? $0 })
  }

  private func latinDigits(_ value: String) -> String {
    let map: [Character: Character] = [
      "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
      "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    ]
    return String(value.map { map[$0] ?? $0 })
  }

  private func tokens(_ value: String) -> [String] {
    value.trimmingCharacters(in: .whitespacesAndNewlines)
      .split(whereSeparator: { $0.isWhitespace })
      .map(String.init)
  }

  /// "day month year" with the month translated to English and Latin digits.
  private func englishDate(_ value: String, months: [String: String]) -> String {
    let parts = tokens(value)
    guard parts.count >= 2 else { return latinDigits(value) }
    let day = latinDigits(parts[0])
    let lastIsYear = parts.count >= 3 && Int(latinDigits(parts[parts.count - 1])) != nil
    let monthRaw = (lastIsYear ? parts[1..<(parts.count - 1)] : parts[1...]).joined(separator: " ")
    let month = months[monthRaw] ?? monthRaw
    let year = lastIsYear ? latinDigits(parts[parts.count - 1]) : ""
    return [day, month, year].filter { !$0.isEmpty }.joined(separator: " ")
  }

  private static let weekdayTurkish: [String: String] = [
    "یکشنبه": "Paz", "دوشنبه": "Pzt", "سه‌شنبه": "Sal", "سې‌شنبه": "Sal", "چهارشنبه": "Çar",
    "پنجشنبه": "Per", "جمعه": "Cum", "شنبه": "Cmt",
  ]
  private static let gregorianMonthTurkish: [String: String] = [
    "JAN": "Ocak", "FEB": "Şubat", "MAR": "Mart", "APR": "Nisan",
    "MAY": "Mayıs", "JUN": "Haziran", "JUL": "Temmuz", "AUG": "Ağustos",
    "SEP": "Eylül", "OCT": "Ekim", "NOV": "Kasım", "DEC": "Aralık",
  ]
  private static let weekdayArabic: [String: String] = [
    "یکشنبه": "الأحد", "دوشنبه": "الإثنين", "سه‌شنبه": "الثلاثاء", "چهارشنبه": "الأربعاء",
    "پنجشنبه": "الخميس", "جمعه": "الجمعة", "شنبه": "السبت",
  ]
  private static let solarMonthTurkish: [String: String] = [
    "حمل": "Hamel", "ثور": "Sevr", "جوزا": "Cevza", "سرطان": "Seretan",
    "اسد": "Esed", "سنبله": "Sünbüle", "میزان": "Mizan", "عقرب": "Akrep",
    "قوس": "Kavs", "جدی": "Cedi", "دلو": "Delv", "حوت": "Hut",
  ]
  private static let solarMonthArabic: [String: String] = [
    "حمل": "الحمل", "ثور": "الثور", "جوزا": "الجوزاء", "سرطان": "السرطان",
    "اسد": "الأسد", "سنبله": "السنبلة", "میزان": "الميزان", "عقرب": "العقرب",
    "قوس": "القوس", "جدی": "الجدي", "دلو": "الدلو", "حوت": "الحوت",
  ]
  private static let hijriMonthTurkish: [String: String] = [
    "محرم": "Muharrem", "صفر": "Safer", "ربیع‌الاول": "Rebiülevvel", "ربیع‌الثانی": "Rebiülahir",
    "جمادی‌الاول": "Cemaziyelevvel", "جمادی‌الثانی": "Cemaziyelahir", "رجب": "Recep", "شعبان": "Şaban",
    "رمضان": "Ramazan", "شوال": "Şevval", "ذوالقعده": "Zilkade", "ذوالحجه": "Zilhicce",
  ]
  private static let hijriMonthArabic: [String: String] = [
    "محرم": "المحرم", "صفر": "صفر", "ربیع‌الاول": "ربيع الأول", "ربیع‌الثانی": "ربيع الثاني",
    "جمادی‌الاول": "جمادى الأولى", "جمادی‌الثانی": "جمادى الثانية", "رجب": "رجب", "شعبان": "شعبان",
    "رمضان": "رمضان", "شوال": "شوال", "ذوالقعده": "ذو القعدة", "ذوالحجه": "ذو الحجة",
  ]
  private static let prayerTurkish: [String: String] = [
    "fajr": "İmsak", "dhuhr": "Öğle", "asr": "İkindi", "maghrib": "Akşam", "isha": "Yatsı",
  ]
  private static let prayerArabic: [String: String] = [
    "fajr": "الفجر", "dhuhr": "الظهر", "asr": "العصر", "maghrib": "المغرب", "isha": "العشاء",
  ]

  private func headerTitle(_ value: WidgetSnapshot) -> String {
    if isTurkish {
      let day = Self.weekdayTurkish[value.weekdayDari] ?? ""
      return [day, hijriCell(value)].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    if isEnglish {
      let day = Self.weekdayEnglish[value.weekdayDari] ?? ""
      return [day, hijriCell(value)].filter { !$0.isEmpty }.joined(separator: ", ")
    }
    if isArabic {
      let day = Self.weekdayArabic[value.weekdayDari] ?? value.weekdayDari
      return [day, hijriCell(value)].filter { !$0.isEmpty }.joined(separator: "، ")
    }
    let weekday = isPashto ? (value.weekdayPashto ?? value.weekdayDari) : value.weekdayDari
    let solar = isPashto ? (value.shamsiDisplayPashto ?? value.shamsiDisplay) : value.shamsiDisplay
    return [weekday, solar].filter { !$0.isEmpty }.joined(separator: "، ")
  }

  private func solarCell(_ value: WidgetSnapshot) -> String {
    if isTurkish { return englishDate(value.shamsiDisplay, months: Self.solarMonthTurkish) }
    if isEnglish { return englishDate(value.shamsiDisplay, months: Self.solarMonthEnglish) }
    if isArabic {
      return tokens(value.shamsiDisplay).map { part in
        if Int(latinDigits(part)) != nil { return easternDigits(latinDigits(part)) }
        return Self.solarMonthArabic[part] ?? part
      }.joined(separator: " ")
    }
    return isPashto ? (value.shamsiDisplayPashto ?? value.shamsiDisplay) : value.shamsiDisplay
  }

  /// Day and month, without the year, so the cell fits one line.
  private func gregorianCell(_ value: WidgetSnapshot) -> String {
    let parts = tokens(value.gregorianDisplay)
    guard parts.count >= 2 else { return value.gregorianDisplay }
    let key = parts[1].uppercased()
    if isTurkish {
      return "\(latinDigits(parts[0])) \(Self.gregorianMonthTurkish[key] ?? key)"
    }
    if isEnglish { return "\(latinDigits(parts[0])) \(key)" }
    if isArabic {
      let arabicMonths = ["JAN": "يناير", "FEB": "فبراير", "MAR": "مارس", "APR": "أبريل", "MAY": "مايو", "JUN": "يونيو", "JUL": "يوليو", "AUG": "أغسطس", "SEP": "سبتمبر", "OCT": "أكتوبر", "NOV": "نوفمبر", "DEC": "ديسمبر"]
      return "\(easternDigits(parts[0])) \(arabicMonths[key] ?? parts[1])"
    }
    let month = (isPashto ? Self.gregMonthPashto[key] : Self.gregMonthDari[key]) ?? parts[1]
    return "\(easternDigits(parts[0])) \(month)"
  }

  private func sunriseTime(_ value: WidgetSnapshot) -> String {
    let raw = isPashto ? (value.sunriseDisplayPashto ?? value.sunriseDisplay) : value.sunriseDisplay
    let time = tokens(raw).last ?? ""
    return isLatin ? latinDigits(time) : time
  }

  private var sunriseCaption: String {
    if isTurkish { return "Güneş" }
    if isEnglish { return "Sunrise" }
    if isArabic { return "الشروق" }
    return isPashto ? "لمر" : "طلوع آفتاب"
  }

  /// Full word for the roomier medium widget; the lock screen keeps `sunriseCaption`.
  private var mediumSunriseCaption: String {
    isPashto ? "لمر ختل" : sunriseCaption
  }

  private var nextPrayerLabel: String {
    if isTurkish { return "Sonraki" }
    if isEnglish { return "Next" }
    if isArabic { return "التالية" }
    return isPashto ? "راتلونکی" : "نماز بعدی"
  }

  private var remainingSuffix: String {
    if isTurkish { return "kaldı" }
    if isEnglish { return "left" }
    if isArabic { return "متبقي" }
    return isPashto ? "پاتې" : "مانده"
  }

  private let sunAmber = Color(red: 0.96, green: 0.72, blue: 0.28)

  private func formatRemaining(until atMs: Double, from date: Date) -> String {
    let totalSec = max(0, Int((atMs / 1000) - date.timeIntervalSince1970))
    let hours = totalSec / 3600
    let minutes = (totalSec % 3600) / 60
    let raw = String(format: "%d:%02d", hours, minutes)
    let clock = isLatin ? raw : easternDigits(raw)
    return "\(clock) \(remainingSuffix)"
  }

  private func stripProgress(snapshot: WidgetSnapshot, at date: Date) -> CGFloat {
    guard
      let next = snapshot.nextPrayerAtMs,
      let prev = snapshot.prevPrayerAtMs,
      next > prev
    else { return 0 }
    let nowMs = date.timeIntervalSince1970 * 1000
    return CGFloat(min(1, max(0, (nowMs - prev) / (next - prev))))
  }

  private func nextPrayerEntry(from snapshot: WidgetSnapshot) -> WidgetPrayerEntry? {
    guard let key = snapshot.nextPrayerKey else { return nil }
    // Prefer today's matching entry for labels; after Isha the next key is
    // still "fajr" so the same label works for tomorrow morning.
    let template = snapshot.prayers.first(where: { $0.key == key })
    let atMs = snapshot.nextPrayerAtMs ?? template?.atMs ?? 0
    if let template, abs(template.atMs - atMs) < 60_000 {
      return template
    }
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "fa_AF")
    formatter.dateFormat = "h:mm"
    let raw = formatter.string(from: Date(timeIntervalSince1970: atMs / 1000))
    return WidgetPrayerEntry(
      key: key,
      labelDari: template?.labelDari ?? Self.prayerEnglish[key] ?? key,
      labelPashto: template?.labelPashto,
      time12h: easternDigits(latinDigits(raw)),
      atMs: atMs
    )
  }

  /// Vazirmatn is heavier than Naskh, so the same point size reads larger
  /// inside the fixed lock-screen slot.
  private var accessoryFontBold: String { "Vazirmatn-Bold" }

  private var isAccessoryFamily: Bool {
    if #available(iOSApplicationExtension 16.0, *) {
      return family == .accessoryRectangular
    }
    return false
  }

  /// Thin black edge so lock-screen text stays readable on busy wallpapers.
  private var accessoryTextShadow: Color { Color.black.opacity(0.9) }

  private func hijriCell(_ value: WidgetSnapshot) -> String {
    if isTurkish {
      if let turkish = value.hijriDisplayTurkish, !turkish.isEmpty { return turkish }
      return englishDate(value.hijriDisplay, months: Self.hijriMonthTurkish)
    }
    if isEnglish { return englishDate(value.hijriDisplay, months: Self.hijriMonthEnglish) }
    if isArabic {
      return tokens(value.hijriDisplay).map { part in
        if Int(latinDigits(part)) != nil { return easternDigits(latinDigits(part)) }
        return Self.hijriMonthArabic[part] ?? part
      }.joined(separator: " ")
    }
    return isPashto ? (value.hijriDisplayPashto ?? value.hijriDisplay) : value.hijriDisplay
  }

  private func label(_ value: WidgetPrayerEntry) -> String {
    if isTurkish { return Self.prayerTurkish[value.key] ?? value.labelDari }
    if isEnglish { return Self.prayerEnglish[value.key] ?? value.labelDari }
    if isArabic { return Self.prayerArabic[value.key] ?? value.labelDari }
    return isPashto ? (value.labelPashto ?? value.labelDari) : value.labelDari
  }

  private func prayerTime(_ value: WidgetPrayerEntry) -> String {
    if isTurkish || isEnglish {
      let date = Date(timeIntervalSince1970: value.atMs / 1000)
      let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
      let minute = String(format: "%02d", parts.minute ?? 0)
      return String(format: "%02d:%@", parts.hour ?? 0, minute)
    }
    return value.time12h
  }

  private var palette: WidgetPalette { widgetPalette(for: snapshot?.themeMode) }

  private var widgetBackground: LinearGradient {
    LinearGradient(
      colors: [palette.gradientStart, palette.gradientEnd],
      startPoint: .topLeading,
      endPoint: .bottomTrailing
    )
  }

  private var accent: Color { palette.accent }

  var body: some View {
    Group {
      if #available(iOSApplicationExtension 16.0, *), family == .accessoryRectangular {
        accessoryRectangular
      } else {
        homeMedium
      }
    }
    .widgetFamilyBackground(isAccessory: isAccessoryFamily, homeGradient: widgetBackground)
    .widgetURL(URL(string: "ebadat:///(tabs)/jantari"))
  }

  @ViewBuilder
  private var homeMedium: some View {
    if let snapshot {
      GeometryReader { geo in
        let padH: CGFloat = 8
        let padV: CGFloat = 5
        let bandGap: CGFloat = 3
        let innerW = max(1, geo.size.width - padH * 2)
        let innerH = max(1, geo.size.height - padV * 2 - bandGap * 3)
        // Narrow phones (SE/mini) shrink type by width as well as height.
        let widthScale = min(1, innerW / 330)
        let titleH = innerH * 0.17
        let dateH = innerH * 0.15
        let chipH = innerH * 0.46
        let stripH = innerH * 0.22
        let titleSize = min(20, max(13, titleH * 0.62)) * max(0.85, widthScale)
        let dateSize = min(14, max(10, dateH * 0.55)) * max(0.85, widthScale)
        let sunSize = min(13, max(10, dateH * 0.5))
        let cellSpacing: CGFloat = 4

        VStack(alignment: .center, spacing: bandGap) {
          LockedLine(
            text: headerTitle(snapshot),
            font: uiFontBold,
            size: titleSize,
            color: accent,
            minimumScale: 0.6,
            glyphScale: pashtoGlyphScale
          )
          .frame(maxWidth: .infinity)
          .frame(height: titleH)

          // Equal side widths keep the sunrise icon and label on the widget centerline.
          HStack(alignment: .center, spacing: cellSpacing) {
            LockedLine(
              text: gregorianCell(snapshot),
              font: uiFontBold,
              size: dateSize,
              color: .white.opacity(0.85),
              glyphScale: pashtoGlyphScale
            )
            .frame(maxWidth: .infinity)
            HStack(spacing: 3) {
              Image(systemName: "sunrise.fill")
                .font(.system(size: sunSize, weight: .semibold))
                .foregroundColor(sunAmber)
              Text("\(mediumSunriseCaption) \(sunriseTime(snapshot))")
                .font(.custom(uiFontBold, size: dateSize))
                .foregroundColor(sunAmber)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .allowsTightening(true)
            }
            .fixedSize(horizontal: true, vertical: false)
            LockedLine(
              text: hijriPrimary ? solarCell(snapshot) : hijriCell(snapshot),
              font: uiFontBold,
              size: dateSize,
              color: .white,
              glyphScale: pashtoGlyphScale
            )
            .frame(maxWidth: .infinity)
          }
          .frame(maxWidth: .infinity)
          .frame(height: dateH)

          HStack(alignment: .center, spacing: 3) {
            ForEach(snapshot.prayers, id: \.key) { prayer in
              PrayerChipView(
                label: label(prayer),
                time: prayerTime(prayer),
                active: snapshot.currentPrayer == prayer.key,
                boldFont: uiFontBold,
                chipText: palette.chipText
              )
            }
          }
          .frame(maxWidth: .infinity)
          .frame(height: chipH)
          .padding(.horizontal, 2)

          NextPrayerStripView(
            labelCaption: nextPrayerLabel,
            prayerName: nextPrayerEntry(from: snapshot).map(label) ?? "",
            prayerTime: nextPrayerEntry(from: snapshot).map(prayerTime) ?? "",
            remaining: snapshot.nextPrayerAtMs.map { formatRemaining(until: $0, from: entry.date) } ?? "",
            progress: stripProgress(snapshot: snapshot, at: entry.date),
            barColor: palette.bar,
            boldFont: uiFontBold,
            regularFont: uiFontRegular,
            height: stripH,
            widthScale: widthScale
          )
        }
        .padding(.horizontal, padH)
        .padding(.vertical, padV)
        .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
      }
      // Fajr, Gregorian and the title stay on the same edge in every language.
      .environment(\.layoutDirection, isLatin ? .leftToRight : .rightToLeft)
    } else {
      emptyState
    }
  }

  @ViewBuilder
  private var accessoryRectangular: some View {
    if let snapshot {
      let cells = accessoryCells(from: snapshot)
      GeometryReader { geo in
        // Two rows fill the fixed Apple slot, so each clock is as large as the
        // rectangle allows. A city title here would shrink every time again.
        let rowH = max(1, geo.size.height / 2)
        let timeSize = min(26, max(18, rowH * 0.62))
        let nameSize = min(12, max(9, rowH * 0.28))
        VStack(spacing: 0) {
          accessoryTimeRow(cells: [cells[0], cells[1], cells[2]], nameSize: nameSize, timeSize: timeSize)
          accessoryTimeRow(cells: [cells[3], cells[4], cells[5]], nameSize: nameSize, timeSize: timeSize)
        }
        .padding(.horizontal, 1)
        .frame(width: geo.size.width, height: geo.size.height, alignment: .center)
      }
      .environment(\.layoutDirection, isLatin ? .leftToRight : .rightToLeft)
    } else {
      Text("عبادت")
        .font(.custom(accessoryFontBold, size: 18))
        .shadow(color: accessoryTextShadow, radius: 1, x: 0, y: 0.8)
        .padding(4)
    }
  }

  @ViewBuilder
  private func accessoryTimeRow(
    cells: [(name: String, time: String)],
    nameSize: CGFloat,
    timeSize: CGFloat
  ) -> some View {
    HStack(alignment: .center, spacing: 2) {
      ForEach(Array(cells.enumerated()), id: \.offset) { _, cell in
        VStack(alignment: .center, spacing: -2) {
          Text(cell.name)
            .font(.custom(accessoryFontBold, size: nameSize))
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .shadow(color: accessoryTextShadow, radius: 0.8, x: 0, y: 0.5)
          Text(cell.time.isEmpty ? "—" : cell.time)
            .font(.custom(accessoryFontBold, size: timeSize))
            .foregroundStyle(.primary)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .shadow(color: accessoryTextShadow, radius: 1.4, x: 0, y: 0.9)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  private func prayer(from snapshot: WidgetSnapshot, key: String) -> WidgetPrayerEntry? {
    snapshot.prayers.first(where: { $0.key == key })
  }

  /// Six cells, reading order: Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha.
  /// Names stay small so the clock itself can fill the lock-screen slot.
  private func accessoryCells(from snapshot: WidgetSnapshot) -> [(name: String, time: String)] {
    func named(_ key: String) -> (name: String, time: String) {
      guard let entry = prayer(from: snapshot, key: key) else {
        return (name: "", time: "")
      }
      return (name: label(entry), time: prayerTime(entry))
    }
    let sunriseName = sunriseCaption
    let sunrise = sunriseTime(snapshot)
    return [
      named("fajr"),
      (name: sunriseName, time: sunrise),
      named("dhuhr"),
      named("asr"),
      named("maghrib"),
      named("isha"),
    ]
  }

  private var emptyState: some View {
    VStack(spacing: 6) {
      Text("عبادت")
        .font(.custom("Vazirmatn-Bold", size: 18))
        .foregroundColor(.white)
    }
    .environment(\.layoutDirection, isLatin ? .leftToRight : .rightToLeft)
  }

}

/// One text line whose box is always the height of the Vazirmatn
/// reference at the same size; other glyphs shrink to fit inside it.
/// The visible string is forced to the full cell width so short and long
/// labels stay horizontally centered on the same baseline.
private struct LockedLine: View {
  let text: String
  let font: String
  let size: CGFloat
  let color: Color
  var minimumScale: CGFloat = 0.6
  /// Draws the glyphs larger inside the unchanged reference line box.
  var glyphScale: CGFloat = 1

  var body: some View {
    ZStack {
      Text(referenceSample)
        .font(.custom(referenceFont, size: size))
        .lineLimit(1)
        .hidden()
      Text(text)
        .font(.custom(font, size: size * glyphScale))
        .foregroundColor(color)
        .lineLimit(1)
        .minimumScaleFactor(minimumScale)
        .allowsTightening(true)
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity, alignment: .center)
    }
    .frame(maxWidth: .infinity, alignment: .center)
  }
}

private struct WidgetPalette {
  let gradientStart: Color
  let gradientEnd: Color
  let accent: Color
  let chipText: Color
  /// Same gold as the home next-prayer card (`theme.bookmark`).
  let bar: Color
}

private func widgetPalette(for mode: String?) -> WidgetPalette {
  switch mode {
  case "night":
    return WidgetPalette(
      gradientStart: Color(red: 0, green: 0, blue: 0),
      gradientEnd: Color(red: 0.078, green: 0.078, blue: 0.078),
      accent: Color(red: 0.949, green: 0.949, blue: 0.949),
      chipText: Color(red: 0.067, green: 0.067, blue: 0.067),
      bar: Color(red: 0.831, green: 0.686, blue: 0.216)
    )
  case "sapphire":
    return WidgetPalette(
      gradientStart: Color(red: 0.082, green: 0.165, blue: 0.271),
      gradientEnd: Color(red: 0.118, green: 0.227, blue: 0.373),
      accent: Color(red: 0.839, green: 0.894, blue: 0.961),
      chipText: Color(red: 0.118, green: 0.227, blue: 0.373),
      bar: Color(red: 0.776, green: 0.631, blue: 0.357)
    )
  case "burgundy":
    return WidgetPalette(
      gradientStart: Color(red: 0.353, green: 0.047, blue: 0.110),
      gradientEnd: Color(red: 0.608, green: 0.082, blue: 0.188),
      accent: Color(red: 0.965, green: 0.835, blue: 0.863),
      chipText: Color(red: 0.608, green: 0.082, blue: 0.188),
      bar: Color(red: 0.769, green: 0.647, blue: 0.455)
    )
  default:
    return WidgetPalette(
      gradientStart: Color(red: 0.06, green: 0.12, blue: 0.08),
      gradientEnd: Color(red: 0.10, green: 0.30, blue: 0.24),
      accent: Color(red: 0.55, green: 0.85, blue: 0.72),
      chipText: Color(red: 0.10, green: 0.30, blue: 0.24),
      bar: Color(red: 0.831, green: 0.686, blue: 0.216)
    )
  }
}

/// Thin next-prayer band styled like the compact home-screen card:
/// dim caption, white name, gold time, and a gold progress bar.
private struct NextPrayerStripView: View {
  let labelCaption: String
  let prayerName: String
  let prayerTime: String
  let remaining: String
  let progress: CGFloat
  let barColor: Color
  let boldFont: String
  let regularFont: String
  let height: CGFloat
  let widthScale: CGFloat

  var body: some View {
    let textSize = min(16, max(12, height * 0.52)) * max(0.85, widthScale)
    let captionSize = textSize * 0.88
    let barH: CGFloat = max(3, min(4.5, height * 0.15))
    VStack(spacing: max(2, height * 0.08)) {
      HStack(alignment: .center, spacing: 4) {
        Text(labelCaption)
          .font(.custom(regularFont, size: captionSize))
          .foregroundColor(.white.opacity(0.72))
          .lineLimit(1)
          .minimumScaleFactor(0.6)
        Text(prayerName)
          .font(.custom(boldFont, size: textSize))
          .foregroundColor(.white)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .layoutPriority(1)
        Text(prayerTime)
          .font(.custom(boldFont, size: textSize))
          .foregroundColor(barColor)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .layoutPriority(1)
        Spacer(minLength: 6)
        Text(remaining)
          .font(.custom(boldFont, size: textSize * 0.94))
          .foregroundColor(.white.opacity(0.9))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .layoutPriority(2)
      }
      GeometryReader { barGeo in
        ZStack(alignment: .leading) {
          Capsule()
            .fill(Color.white.opacity(0.2))
          Capsule()
            .fill(barColor)
            .frame(width: max(barH, barGeo.size.width * progress))
        }
      }
      .frame(height: barH)
      .frame(maxWidth: .infinity)
    }
    .padding(.horizontal, 8)
    .padding(.vertical, 3)
    .frame(maxWidth: .infinity)
    .frame(height: height)
    .background(Color.black.opacity(0.16))
    .clipShape(RoundedRectangle(cornerRadius: 9, style: .continuous))
  }
}

private struct PrayerChipView: View {
  let label: String
  let time: String
  let active: Bool
  let boldFont: String
  let chipText: Color

  private var tint: Color { chipText }

  var body: some View {
    GeometryReader { geo in
      let labelSize = min(15, max(10, geo.size.height * 0.28))
      let timeSize = min(18, max(12, geo.size.height * 0.34))
      VStack(alignment: .center, spacing: 0) {
        Text(label)
          .font(.custom(boldFont, size: labelSize))
          .foregroundColor(active ? tint : .white)
          .lineLimit(1)
          .minimumScaleFactor(0.62)
          .allowsTightening(true)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity, alignment: .center)
          .padding(.top, 4)
        Spacer(minLength: 2)
        Text(time)
          .font(.custom(boldFont, size: timeSize))
          .foregroundColor(active ? tint.opacity(0.85) : .white.opacity(0.85))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .allowsTightening(true)
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity, alignment: .center)
          .padding(.bottom, 4)
      }
      .frame(width: geo.size.width, height: geo.size.height, alignment: .top)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .padding(.horizontal, 1)
    .background(active ? Color.white : Color.white.opacity(0.12))
    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
  }
}

private extension View {
  /// Home-screen medium keeps the themed gradient. Lock-screen accessories
  /// stay vibrant via AccessoryWidgetBackground — a solid fill breaks the
  /// system mask and hides the widget from the lock-screen gallery.
  @ViewBuilder
  func widgetFamilyBackground(isAccessory: Bool, homeGradient: LinearGradient) -> some View {
    if isAccessory {
      if #available(iOSApplicationExtension 17.0, *) {
        self.containerBackground(for: .widget) {
          AccessoryWidgetBackground()
        }
      } else if #available(iOSApplicationExtension 16.0, *) {
        self.background(AccessoryWidgetBackground())
      } else {
        self
      }
    } else if #available(iOSApplicationExtension 17.0, *) {
      self.containerBackground(for: .widget) { homeGradient }
    } else {
      self.background(homeGradient)
    }
  }
}

struct PrayerTimesWidgetView_Previews: PreviewProvider {
  static var previews: some View {
    Group {
      PrayerTimesWidgetView(entry: PrayerTimesWidgetEntry(date: Date(), snapshot: WidgetShared.loadSnapshot()))
        .previewContext(WidgetPreviewContext(family: .systemMedium))
    }
  }
}
