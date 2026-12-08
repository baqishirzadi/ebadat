import SwiftUI
import WidgetKit

@main
struct EbadatPrayerWidgetBundle: WidgetBundle {
  var body: some Widget {
    EbadatPrayerWidget()
  }
}

struct EbadatPrayerWidget: Widget {
  let kind: String = "EbadatPrayerWidget"

  var body: some WidgetConfiguration {
    // One opaque configuration type only. Branching on
    // `.contentMarginsDisabled()` (iOS 17+) made the if/else return
    // mismatched `some WidgetConfiguration` types and broke the build.
    // Edge-to-edge margins are handled inside PrayerTimesWidgetView.
    StaticConfiguration(kind: kind, provider: PrayerTimesWidgetProvider()) { entry in
      PrayerTimesWidgetView(entry: entry)
    }
    .configurationDisplayName("اوقات نماز")
    .description("طلوع آفتاب و اوقات نماز")
    .supportedFamilies(Self.supportedFamilies)
  }

  private static var supportedFamilies: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemMedium]
    if #available(iOSApplicationExtension 16.0, *) {
      // One lock-screen shape only — rectangular — so the gallery is not cluttered
      // with circular/inline variants of the same prayer times.
      families.append(.accessoryRectangular)
    }
    return families
  }
}
