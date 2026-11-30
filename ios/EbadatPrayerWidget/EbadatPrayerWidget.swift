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
    StaticConfiguration(kind: kind, provider: PrayerTimesWidgetProvider()) { entry in
      PrayerTimesWidgetView(entry: entry)
    }
    .configurationDisplayName("اوقات نماز")
    .description("طلوع آفتاب و اوقات نماز")
    .supportedFamilies(Self.supportedFamilies)
    .contentMarginsDisabled()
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
