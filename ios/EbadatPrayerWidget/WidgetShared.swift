import Foundation

enum WidgetShared {
  static let appGroupId = "group.com.afghandev.ebadat"
  static let snapshotKey = "ebadat_widget_snapshot_v1"
  private static let currentPrayerPolicyVersion = 6
  private static let globalMaghribOffsetMinutes = 5

  static func loadSnapshot() -> WidgetSnapshot? {
    guard
      let defaults = UserDefaults(suiteName: appGroupId),
      let raw = defaults.string(forKey: snapshotKey),
      let data = raw.data(using: .utf8)
    else {
      return nil
    }

    return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
  }

  private static let prayerOrder = ["fajr", "dhuhr", "asr", "maghrib", "isha"]

  /// Next upcoming prayer + previous boundary for the thin countdown strip.
  static func resolveNextPrayerStrip(
    active: WidgetDaySnapshot,
    previous: WidgetDaySnapshot?,
    nextDay: WidgetDaySnapshot?,
    at date: Date
  ) -> (key: String?, atMs: Double?, prevAtMs: Double?) {
    let nowMs = date.timeIntervalSince1970 * 1000
    var nextEntry: WidgetPrayerEntry? = nil
    for key in prayerOrder {
      if let entry = active.prayers.first(where: { $0.key == key }), entry.atMs > nowMs {
        nextEntry = entry
        break
      }
    }
    if nextEntry == nil {
      if let tomorrowFajr = nextDay?.prayers.first(where: { $0.key == "fajr" }), tomorrowFajr.atMs > nowMs {
        nextEntry = tomorrowFajr
      } else if let todayFajr = active.prayers.first(where: { $0.key == "fajr" }) {
        nextEntry = WidgetPrayerEntry(
          key: todayFajr.key,
          labelDari: todayFajr.labelDari,
          labelPashto: todayFajr.labelPashto,
          time12h: todayFajr.time12h,
          atMs: todayFajr.atMs + 24 * 60 * 60 * 1000
        )
      }
    }

    var prevAtMs: Double? = nil
    for key in prayerOrder {
      if let entry = active.prayers.first(where: { $0.key == key }), entry.atMs <= nowMs {
        prevAtMs = entry.atMs
      }
    }
    if prevAtMs == nil {
      if let previousIsha = previous?.prayers.first(where: { $0.key == "isha" }), previousIsha.atMs <= nowMs {
        prevAtMs = previousIsha.atMs
      } else if let todayIsha = active.prayers.first(where: { $0.key == "isha" }) {
        prevAtMs = todayIsha.atMs - 24 * 60 * 60 * 1000
      }
    }

    return (nextEntry?.key, nextEntry?.atMs, prevAtMs)
  }

  static func derivedSnapshot(from stored: WidgetSnapshot, at date: Date) -> WidgetSnapshot {
    let timezone = TimeZone(identifier: stored.timezone.isEmpty ? "Asia/Kabul" : stored.timezone) ?? .current
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timezone

    // Version 3 snapshots contain all inputs needed to calculate a fresh day.
    // This is the normal path and does not depend on the app process running.
    if stored.hasCalculationInputs {
      let calculated = authoritativeDaySnapshot(snapshot: stored, date: date)
      let previousDay = previousDaySnapshot(snapshot: stored, date: date)
      let tomorrow = calendar.date(byAdding: .day, value: 1, to: date).map {
        authoritativeDaySnapshot(snapshot: stored, date: $0)
      }
      let nowMs = date.timeIntervalSince1970 * 1000
      // Between local midnight and Fajr, Isha from the previous local day is
      // still the active prayer. The old implementation searched only today's
      // entries and left the widget with no highlight until Fajr.
      let current = calculated.prayers.last(where: { $0.atMs <= nowMs })?.key
        ?? previousDay.prayers.last(where: { $0.key == "isha" && $0.atMs <= nowMs })?.key
      let strip = resolveNextPrayerStrip(active: calculated, previous: previousDay, nextDay: tomorrow, at: date)
      let next = strip.atMs
        ?? calendar.date(byAdding: .day, value: 1, to: date).map { $0.timeIntervalSince1970 * 1000 }
        ?? stored.nextRefreshAtMs
      return WidgetSnapshot(
        version: max(stored.version, 7),
        appLanguage: stored.appLanguage,
        themeMode: stored.themeMode,
        dariFont: stored.dariFont,
        pashtoFont: stored.pashtoFont,
        updatedAt: stored.updatedAt,
        cityName: stored.cityName,
        timezone: stored.timezone,
        policyVersion: stored.policyVersion,
        sourceLabel: stored.sourceLabel,
        latitude: stored.latitude,
        longitude: stored.longitude,
        altitude: stored.altitude,
        calculationMethod: stored.calculationMethod,
        asrMethod: stored.asrMethod,
        maghribOffsetMinutes: stored.maghribOffsetMinutes,
        hijriOffsetDays: stored.hijriOffsetDays,
        fixedDhuhrLocalTime: stored.fixedDhuhrLocalTime,
        days: nil,
        weekdayDari: calculated.weekdayDari,
        weekdayPashto: calculated.weekdayPashto,
        shamsiDisplay: calculated.shamsiDisplay,
        shamsiDisplayPashto: calculated.shamsiDisplayPashto,
        hijriDisplay: calculated.hijriDisplay,
        hijriDisplayPashto: calculated.hijriDisplayPashto,
        hijriDisplayTurkish: calculated.hijriDisplayTurkish,
        gregorianDisplay: calculated.gregorianDisplay,
        sunriseDisplay: calculated.sunriseDisplay,
        sunriseDisplayPashto: calculated.sunriseDisplayPashto,
        currentPrayer: current,
        prayers: calculated.prayers,
        nextPrayerKey: strip.key,
        nextPrayerAtMs: strip.atMs,
        prevPrayerAtMs: strip.prevAtMs,
        nextRefreshAtMs: next
      )
    }

    let day: WidgetDaySnapshot
    let previousStoredDay: WidgetDaySnapshot?
    let nextStoredDay: WidgetDaySnapshot?
    if let days = stored.days, !days.isEmpty {
      let formatter = DateFormatter()
      formatter.calendar = calendar
      formatter.timeZone = timezone
      formatter.dateFormat = "yyyy-MM-dd"
      let todayKey = formatter.string(from: date)
      day = days.first(where: { $0.dateKey == todayKey }) ?? days[0]
      previousStoredDay = days
        .filter { $0.dateKey < day.dateKey }
        .sorted { $0.dateKey > $1.dateKey }
        .first
      nextStoredDay = days
        .filter { $0.dateKey > day.dateKey }
        .sorted { $0.dateKey < $1.dateKey }
        .first
    } else {
      day = WidgetDaySnapshot(
        dateKey: "",
        weekdayDari: stored.weekdayDari,
        weekdayPashto: stored.weekdayPashto,
        shamsiDisplay: stored.shamsiDisplay,
        shamsiDisplayPashto: stored.shamsiDisplayPashto,
        hijriDisplay: stored.hijriDisplay,
        hijriDisplayPashto: stored.hijriDisplayPashto,
        hijriDisplayTurkish: stored.hijriDisplayTurkish,
        gregorianDisplay: stored.gregorianDisplay,
        sunriseDisplay: stored.sunriseDisplay,
        sunriseDisplayPashto: stored.sunriseDisplayPashto,
        prayers: stored.prayers
      )
      previousStoredDay = nil
      nextStoredDay = nil
    }

    let nowMs = date.timeIntervalSince1970 * 1000
    var current: String? = nil
    for key in prayerOrder {
      if let entry = day.prayers.first(where: { $0.key == key }), entry.atMs <= nowMs {
        current = key
      }
    }
    if current == nil,
       let previousIsha = previousStoredDay?.prayers.first(where: { $0.key == "isha" && $0.atMs <= nowMs }) {
      current = previousIsha.key
    }
    let strip = resolveNextPrayerStrip(active: day, previous: previousStoredDay, nextDay: nextStoredDay, at: date)
    var nextRefresh = stored.nextRefreshAtMs
    if let first = strip.atMs {
      nextRefresh = min(nextRefresh, first)
    }

    return WidgetSnapshot(
      version: max(stored.version, 7),
      appLanguage: stored.appLanguage,
      themeMode: stored.themeMode,
      dariFont: stored.dariFont,
      pashtoFont: stored.pashtoFont,
      updatedAt: stored.updatedAt,
      cityName: stored.cityName,
      timezone: stored.timezone,
      policyVersion: stored.policyVersion,
      sourceLabel: stored.sourceLabel,
      latitude: stored.latitude,
      longitude: stored.longitude,
      altitude: stored.altitude,
      calculationMethod: stored.calculationMethod,
      asrMethod: stored.asrMethod,
      maghribOffsetMinutes: stored.maghribOffsetMinutes,
      hijriOffsetDays: stored.hijriOffsetDays,
      fixedDhuhrLocalTime: stored.fixedDhuhrLocalTime,
      days: stored.days,
      weekdayDari: day.weekdayDari,
      weekdayPashto: day.weekdayPashto,
      shamsiDisplay: day.shamsiDisplay,
      shamsiDisplayPashto: day.shamsiDisplayPashto,
      hijriDisplay: day.hijriDisplay,
      hijriDisplayPashto: day.hijriDisplayPashto,
      hijriDisplayTurkish: day.hijriDisplayTurkish,
      gregorianDisplay: day.gregorianDisplay,
      sunriseDisplay: day.sunriseDisplay.isEmpty ? stored.sunriseDisplay : day.sunriseDisplay,
      sunriseDisplayPashto: day.sunriseDisplayPashto ?? stored.sunriseDisplayPashto,
      currentPrayer: current,
      prayers: day.prayers,
      nextPrayerKey: strip.key,
      nextPrayerAtMs: strip.atMs,
      prevPrayerAtMs: strip.prevAtMs,
      nextRefreshAtMs: nextRefresh
    )
  }

  private static func authoritativeDaySnapshot(snapshot: WidgetSnapshot, date: Date) -> WidgetDaySnapshot {
    let timezone = TimeZone(identifier: snapshot.timezone.isEmpty ? "Asia/Kabul" : snapshot.timezone) ?? .current
    let key = WidgetPrayerCalculator.dateKey(for: date, timezone: timezone)
    if let storedDay = snapshot.days?.first(where: { $0.dateKey == key }) {
      let refreshedDate = WidgetPrayerCalculator.calendarLabels(date: date, timezone: timezone, hijriOffsetDays: snapshot.hijriOffsetDays)
      var prayers = storedDay.prayers
      if (snapshot.policyVersion ?? 0) < currentPrayerPolicyVersion {
        let missingMinutes = max(0, globalMaghribOffsetMinutes - snapshot.maghribOffsetMinutes)
        if missingMinutes > 0 {
          prayers = storedDay.prayers.map { entry -> WidgetPrayerEntry in
            guard entry.key == "maghrib" else { return entry }
            let adjustedMs = entry.atMs + Double(missingMinutes * 60_000)
            let formatter = DateFormatter()
            formatter.timeZone = timezone
            formatter.locale = Locale(identifier: "fa_AF")
            formatter.dateFormat = "h:mm"
            return WidgetPrayerEntry(
              key: entry.key,
              labelDari: entry.labelDari,
              labelPashto: entry.labelPashto,
              time12h: formatter.string(from: Date(timeIntervalSince1970: adjustedMs / 1000)),
              atMs: adjustedMs
            )
          }
        }
      }
      return WidgetDaySnapshot(
        dateKey: storedDay.dateKey,
        weekdayDari: refreshedDate.weekdayDari,
        weekdayPashto: refreshedDate.weekdayPashto,
        shamsiDisplay: refreshedDate.shamsiDisplay,
        shamsiDisplayPashto: refreshedDate.shamsiDisplayPashto,
        hijriDisplay: refreshedDate.hijriDisplay,
        hijriDisplayPashto: refreshedDate.hijriDisplayPashto,
        hijriDisplayTurkish: storedDay.hijriDisplayTurkish,
        gregorianDisplay: refreshedDate.gregorianDisplay,
        sunriseDisplay: storedDay.sunriseDisplay,
        sunriseDisplayPashto: storedDay.sunriseDisplayPashto,
        prayers: prayers
      )
    }
    return WidgetPrayerCalculator.daySnapshot(snapshot: snapshot, date: date)
  }

  private static func previousDaySnapshot(snapshot: WidgetSnapshot, date: Date) -> WidgetDaySnapshot {
    let timezone = TimeZone(identifier: snapshot.timezone.isEmpty ? "Asia/Kabul" : snapshot.timezone) ?? .current
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timezone
    let previous = calendar.date(byAdding: .day, value: -1, to: date) ?? date
    return authoritativeDaySnapshot(snapshot: snapshot, date: previous)
  }

  /// Fifteen-minute ticks keep the countdown strip and progress bar fresh
  /// without flooding WidgetKit (prayer boundaries and midnights still win).
  private static let countdownTickSeconds: TimeInterval = 15 * 60
  private static let countdownTickHorizonSeconds: TimeInterval = 12 * 60 * 60

  private static func insertCountdownTicks(into dates: inout Set<Date>, from now: Date) {
    let horizon = now.addingTimeInterval(countdownTickHorizonSeconds)
    var tick = now.addingTimeInterval(countdownTickSeconds)
    while tick <= horizon {
      dates.insert(tick)
      tick = tick.addingTimeInterval(countdownTickSeconds)
    }
  }

  static func timelineDates(from stored: WidgetSnapshot, now: Date) -> [Date] {
    var dates = Set<Date>()
    dates.insert(now)
    let nowMs = now.timeIntervalSince1970 * 1000
    let days = stored.days ?? []
    if stored.hasCalculationInputs {
      let timezone = TimeZone(identifier: stored.timezone.isEmpty ? "Asia/Kabul" : stored.timezone) ?? .current
      var calendar = Calendar(identifier: .gregorian)
      calendar.timeZone = timezone
      let start = calendar.date(bySettingHour: 12, minute: 0, second: 0, of: now) ?? now
      // A bounded horizon keeps WidgetKit payloads small while guaranteeing
      // that every prayer boundary and local midnight has a fresh entry.
      for offset in 0...14 {
        guard let day = calendar.date(byAdding: .day, value: offset, to: start) else { continue }
        let calculated = authoritativeDaySnapshot(snapshot: stored, date: day)
        for prayer in calculated.prayers where prayer.atMs >= nowMs - 60_000 {
          dates.insert(Date(timeIntervalSince1970: prayer.atMs / 1000))
        }
        if let midnight = calendar.date(bySettingHour: 0, minute: 0, second: 0, of: day), midnight > now {
          dates.insert(midnight)
        }
      }
      insertCountdownTicks(into: &dates, from: now)
      return dates.sorted()
    }
    for day in days {
      for prayer in day.prayers where prayer.atMs >= nowMs - 60_000 {
        dates.insert(Date(timeIntervalSince1970: prayer.atMs / 1000))
      }
    }
    // Local midnights across horizon
    let timezone = TimeZone(identifier: stored.timezone.isEmpty ? "Asia/Kabul" : stored.timezone) ?? .current
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timezone
    for offset in 0..<(max(days.count, 1) + 1) {
      if let day = calendar.date(byAdding: .day, value: offset, to: now),
         let midnight = calendar.date(bySettingHour: 0, minute: 0, second: 0, of: day),
         midnight > now {
        dates.insert(midnight)
      }
    }
    insertCountdownTicks(into: &dates, from: now)
    return dates.sorted()
  }
}

struct WidgetPrayerEntry: Codable {
  let key: String
  let labelDari: String
  let labelPashto: String?
  let time12h: String
  let atMs: Double

  enum CodingKeys: String, CodingKey { case key, labelDari, labelPashto, time12h, atMs }

  init(key: String, labelDari: String, labelPashto: String? = nil, time12h: String, atMs: Double) {
    self.key = key
    self.labelDari = labelDari
    self.labelPashto = labelPashto
    self.time12h = time12h
    self.atMs = atMs
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    key = try container.decode(String.self, forKey: .key)
    labelDari = try container.decode(String.self, forKey: .labelDari)
    labelPashto = try container.decodeIfPresent(String.self, forKey: .labelPashto)
    time12h = try container.decode(String.self, forKey: .time12h)
    atMs = try container.decode(Double.self, forKey: .atMs)
  }
}

struct WidgetDaySnapshot: Codable {
  let dateKey: String
  let weekdayDari: String
  let weekdayPashto: String?
  let shamsiDisplay: String
  let shamsiDisplayPashto: String?
  let hijriDisplay: String
  let hijriDisplayPashto: String?
  let hijriDisplayTurkish: String?
  let gregorianDisplay: String
  let sunriseDisplay: String
  let sunriseDisplayPashto: String?
  let prayers: [WidgetPrayerEntry]

  enum CodingKeys: String, CodingKey {
    case dateKey, weekdayDari, weekdayPashto, shamsiDisplay, shamsiDisplayPashto, hijriDisplay, hijriDisplayPashto, hijriDisplayTurkish, gregorianDisplay, sunriseDisplay, sunriseDisplayPashto, prayers
  }

  init(
    dateKey: String,
    weekdayDari: String,
    weekdayPashto: String? = nil,
    shamsiDisplay: String,
    shamsiDisplayPashto: String? = nil,
    hijriDisplay: String,
    hijriDisplayPashto: String? = nil,
    hijriDisplayTurkish: String? = nil,
    gregorianDisplay: String,
    sunriseDisplay: String = "",
    sunriseDisplayPashto: String? = nil,
    prayers: [WidgetPrayerEntry]
  ) {
    self.dateKey = dateKey
    self.weekdayDari = weekdayDari
    self.weekdayPashto = weekdayPashto
    self.shamsiDisplay = shamsiDisplay
    self.shamsiDisplayPashto = shamsiDisplayPashto
    self.hijriDisplay = hijriDisplay
    self.hijriDisplayPashto = hijriDisplayPashto
    self.hijriDisplayTurkish = hijriDisplayTurkish
    self.gregorianDisplay = gregorianDisplay
    self.sunriseDisplay = sunriseDisplay
    self.sunriseDisplayPashto = sunriseDisplayPashto
    self.prayers = prayers
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    dateKey = try container.decode(String.self, forKey: .dateKey)
    weekdayDari = try container.decode(String.self, forKey: .weekdayDari)
    weekdayPashto = try container.decodeIfPresent(String.self, forKey: .weekdayPashto)
    shamsiDisplay = try container.decode(String.self, forKey: .shamsiDisplay)
    shamsiDisplayPashto = try container.decodeIfPresent(String.self, forKey: .shamsiDisplayPashto)
    hijriDisplay = try container.decode(String.self, forKey: .hijriDisplay)
    hijriDisplayPashto = try container.decodeIfPresent(String.self, forKey: .hijriDisplayPashto)
    hijriDisplayTurkish = try container.decodeIfPresent(String.self, forKey: .hijriDisplayTurkish)
    gregorianDisplay = try container.decode(String.self, forKey: .gregorianDisplay)
    sunriseDisplay = try container.decodeIfPresent(String.self, forKey: .sunriseDisplay) ?? ""
    sunriseDisplayPashto = try container.decodeIfPresent(String.self, forKey: .sunriseDisplayPashto)
    prayers = try container.decode([WidgetPrayerEntry].self, forKey: .prayers)
  }
}

struct WidgetSnapshot: Codable {
  let version: Int
  let appLanguage: String
  let themeMode: String
  let dariFont: String?
  let pashtoFont: String?
  let updatedAt: String
  let cityName: String
  let timezone: String
  let policyVersion: Int?
  let sourceLabel: String?
  let latitude: Double
  let longitude: Double
  let altitude: Double
  let calculationMethod: String
  let asrMethod: String
  let maghribOffsetMinutes: Int
  let hijriOffsetDays: Int
  let fixedDhuhrLocalTime: String?
  let days: [WidgetDaySnapshot]?
  let weekdayDari: String
  let weekdayPashto: String?
  let shamsiDisplay: String
  let shamsiDisplayPashto: String?
  let hijriDisplay: String
  let hijriDisplayPashto: String?
  let hijriDisplayTurkish: String?
  let gregorianDisplay: String
  let sunriseDisplay: String
  let sunriseDisplayPashto: String?
  let currentPrayer: String?
  let prayers: [WidgetPrayerEntry]
  let nextPrayerKey: String?
  let nextPrayerAtMs: Double?
  let prevPrayerAtMs: Double?
  let nextRefreshAtMs: Double

  enum CodingKeys: String, CodingKey {
    case version, appLanguage, themeMode, dariFont, pashtoFont, updatedAt, cityName, timezone, policyVersion, sourceLabel, latitude, longitude, altitude
    case calculationMethod, asrMethod, maghribOffsetMinutes, hijriOffsetDays, fixedDhuhrLocalTime, days
    case weekdayDari, weekdayPashto, shamsiDisplay, shamsiDisplayPashto, hijriDisplay, hijriDisplayPashto, hijriDisplayTurkish, gregorianDisplay, sunriseDisplay, sunriseDisplayPashto
    case currentPrayer, prayers, nextPrayerKey, nextPrayerAtMs, prevPrayerAtMs, nextRefreshAtMs
  }

  init(
    version: Int,
    appLanguage: String = "dari",
    themeMode: String = "light",
    dariFont: String? = "vazirmatn",
    pashtoFont: String? = "vazirmatn",
    updatedAt: String,
    cityName: String,
    timezone: String = "Asia/Kabul",
    policyVersion: Int? = nil,
    sourceLabel: String? = nil,
    latitude: Double = 34.5553,
    longitude: Double = 69.2075,
    altitude: Double = 1791,
    calculationMethod: String = "Karachi",
    asrMethod: String = "Hanafi",
    maghribOffsetMinutes: Int = 0,
    hijriOffsetDays: Int = 0,
    fixedDhuhrLocalTime: String? = nil,
    days: [WidgetDaySnapshot]? = nil,
    weekdayDari: String,
    weekdayPashto: String? = nil,
    shamsiDisplay: String,
    shamsiDisplayPashto: String? = nil,
    hijriDisplay: String,
    hijriDisplayPashto: String? = nil,
    hijriDisplayTurkish: String? = nil,
    gregorianDisplay: String,
    sunriseDisplay: String = "",
    sunriseDisplayPashto: String? = nil,
    currentPrayer: String?,
    prayers: [WidgetPrayerEntry],
    nextPrayerKey: String? = nil,
    nextPrayerAtMs: Double? = nil,
    prevPrayerAtMs: Double? = nil,
    nextRefreshAtMs: Double
  ) {
    self.version = version
    self.appLanguage = appLanguage
    self.themeMode = themeMode
    self.dariFont = dariFont
    self.pashtoFont = pashtoFont
    self.updatedAt = updatedAt
    self.cityName = cityName
    self.timezone = timezone
    self.policyVersion = policyVersion
    self.sourceLabel = sourceLabel
    self.latitude = latitude
    self.longitude = longitude
    self.altitude = altitude
    self.calculationMethod = calculationMethod
    self.asrMethod = asrMethod
    self.maghribOffsetMinutes = maghribOffsetMinutes
    self.hijriOffsetDays = hijriOffsetDays
    self.fixedDhuhrLocalTime = fixedDhuhrLocalTime
    self.days = days
    self.weekdayDari = weekdayDari
    self.weekdayPashto = weekdayPashto
    self.shamsiDisplay = shamsiDisplay
    self.shamsiDisplayPashto = shamsiDisplayPashto
    self.hijriDisplay = hijriDisplay
    self.hijriDisplayPashto = hijriDisplayPashto
    self.hijriDisplayTurkish = hijriDisplayTurkish
    self.gregorianDisplay = gregorianDisplay
    self.sunriseDisplay = sunriseDisplay
    self.sunriseDisplayPashto = sunriseDisplayPashto
    self.currentPrayer = currentPrayer
    self.prayers = prayers
    self.nextPrayerKey = nextPrayerKey
    self.nextPrayerAtMs = nextPrayerAtMs
    self.prevPrayerAtMs = prevPrayerAtMs
    self.nextRefreshAtMs = nextRefreshAtMs
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    version = try container.decode(Int.self, forKey: .version)
    appLanguage = try container.decodeIfPresent(String.self, forKey: .appLanguage) ?? "dari"
    themeMode = try container.decodeIfPresent(String.self, forKey: .themeMode) ?? "light"
    dariFont = try container.decodeIfPresent(String.self, forKey: .dariFont) ?? "vazirmatn"
    // Retired Amiri/Naskh/Nastaliq choices collapse to Vazirmatn.
    _ = try container.decodeIfPresent(String.self, forKey: .pashtoFont)
    pashtoFont = "vazirmatn"
    updatedAt = try container.decode(String.self, forKey: .updatedAt)
    cityName = try container.decode(String.self, forKey: .cityName)
    timezone = try container.decodeIfPresent(String.self, forKey: .timezone) ?? "Asia/Kabul"
    policyVersion = try container.decodeIfPresent(Int.self, forKey: .policyVersion)
    sourceLabel = try container.decodeIfPresent(String.self, forKey: .sourceLabel)
    latitude = try container.decodeIfPresent(Double.self, forKey: .latitude) ?? 34.5553
    longitude = try container.decodeIfPresent(Double.self, forKey: .longitude) ?? 69.2075
    altitude = try container.decodeIfPresent(Double.self, forKey: .altitude) ?? 1791
    calculationMethod = try container.decodeIfPresent(String.self, forKey: .calculationMethod) ?? "Karachi"
    asrMethod = try container.decodeIfPresent(String.self, forKey: .asrMethod) ?? "Hanafi"
    maghribOffsetMinutes = try container.decodeIfPresent(Int.self, forKey: .maghribOffsetMinutes) ?? 0
    hijriOffsetDays = min(2, max(-2, try container.decodeIfPresent(Int.self, forKey: .hijriOffsetDays) ?? 0))
    fixedDhuhrLocalTime = try container.decodeIfPresent(String.self, forKey: .fixedDhuhrLocalTime)
    days = try container.decodeIfPresent([WidgetDaySnapshot].self, forKey: .days)
    weekdayDari = try container.decode(String.self, forKey: .weekdayDari)
    weekdayPashto = try container.decodeIfPresent(String.self, forKey: .weekdayPashto)
    shamsiDisplay = try container.decode(String.self, forKey: .shamsiDisplay)
    shamsiDisplayPashto = try container.decodeIfPresent(String.self, forKey: .shamsiDisplayPashto)
    hijriDisplay = try container.decode(String.self, forKey: .hijriDisplay)
    hijriDisplayPashto = try container.decodeIfPresent(String.self, forKey: .hijriDisplayPashto)
    hijriDisplayTurkish = try container.decodeIfPresent(String.self, forKey: .hijriDisplayTurkish)
    gregorianDisplay = try container.decode(String.self, forKey: .gregorianDisplay)
    sunriseDisplay = try container.decodeIfPresent(String.self, forKey: .sunriseDisplay)
      ?? days?.first?.sunriseDisplay
      ?? ""
    sunriseDisplayPashto = try container.decodeIfPresent(String.self, forKey: .sunriseDisplayPashto)
      ?? days?.first?.sunriseDisplayPashto
    currentPrayer = try container.decodeIfPresent(String.self, forKey: .currentPrayer)
    prayers = try container.decode([WidgetPrayerEntry].self, forKey: .prayers)
    nextPrayerKey = try container.decodeIfPresent(String.self, forKey: .nextPrayerKey)
    nextPrayerAtMs = try container.decodeIfPresent(Double.self, forKey: .nextPrayerAtMs)
    prevPrayerAtMs = try container.decodeIfPresent(Double.self, forKey: .prevPrayerAtMs)
    nextRefreshAtMs = try container.decode(Double.self, forKey: .nextRefreshAtMs)
  }

  var hasCalculationInputs: Bool {
    latitude.isFinite && longitude.isFinite && abs(latitude) <= 90 && abs(longitude) <= 180
  }
}
