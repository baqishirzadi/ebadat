package com.afghandev.ebadat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HifzAyahSegmentsTest {
  @Test
  fun splitsMultipleAyahsAndKeepsTheAyahMarkerWithItsVerse() {
    val text = "الٓمّٓ ﴿١﴾ ذٰلِكَ الْكِتٰبُ ﴿٢﴾ لَا رَیْبَ"

    assertEquals(
      listOf("الٓمّٓ ﴿١﴾", " ذٰلِكَ الْكِتٰبُ ﴿٢﴾", " لَا رَیْبَ"),
      HifzAyahSegments.split(text, 1, 2).map { text.substring(it.start, it.end) },
    )
  }

  @Test
  fun assignsUnmarkedContinuationToTheLineAyah() {
    assertEquals(
      listOf(4),
      HifzAyahSegments.split("بِمَاۤ اُنْزِلَ", 4, 4).map { it.ayah },
    )
  }

  @Test
  fun acceptsArabicPersianAndAsciiMarkerDigits() {
    val text = "ا ﴿١٢﴾ ب ﴿۱۳﴾ ج ﴿14﴾"
    assertEquals(listOf(12, 13, 14), HifzAyahSegments.split(text, 1, 14).map { it.ayah })
  }

  @Test
  fun midLineMarkerStaysWithItsAyahAndContinuationBelongsToTheNext() {
    val text = "هُدًی لِّلْمُتَّقِیْنَ ﴿٢﴾ الَّذِیْنَ یُؤْمِنُوْنَ"
    val spans = HifzAyahSegments.split(text, 2, 3)
    assertEquals(listOf(2, 3), spans.map { it.ayah })
    assertEquals("هُدًی لِّلْمُتَّقِیْنَ ﴿٢﴾", text.substring(spans[0].start, spans[0].end))
    assertEquals(" الَّذِیْنَ یُؤْمِنُوْنَ", text.substring(spans[1].start, spans[1].end))
  }

  @Test
  fun wrapOnlyMarkerStillOwnsItsAyahSpanUntilTheRealEnd() {
    // A wrap artifact still ends the span for hit-testing; the display layer
    // strips non-terminal copies before paint.
    val text = "قَبْلِكَ ۚ وَبِالْاٰخِرَةِ هُمْ یُوْقِنُوْنَ ﴿٤﴾"
    val spans = HifzAyahSegments.split(text, 4, 4)
    assertEquals(listOf(4), spans.map { it.ayah })
    assertTrue(text.substring(spans[0].start, spans[0].end).contains("﴿٤﴾"))
  }
}
