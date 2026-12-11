package com.afghandev.ebadat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class QiblaHeadingMathTest {
  private fun identityMatrix(): FloatArray =
    floatArrayOf(
      1f, 0f, 0f,
      0f, 1f, 0f,
      0f, 0f, 1f,
    )

  /** Phone flat, top pointing north: device axes align with world. */
  @Test
  fun flatPhoneFacingNorth_magneticHeadingNearZero() {
    val sample = QiblaHeadingMath.headingFromRotationMatrix(identityMatrix(), declinationDeg = 0f)
    assertEquals(0.0, sample.magneticHeadingDeg, 1.0)
    assertEquals(0.0, sample.trueHeadingDeg, 1.0)
    assertTrue(sample.flatness > 0.9)
  }

  /** Phone flat, top pointing east: rotate 90° about world Z. */
  @Test
  fun flatPhoneFacingEast_magneticHeadingNear90() {
    // device→world: X→−Y (south? wait): rotate device so +Y points east (+X world)
    // R maps device to world. Want device +Y → world +X (east).
    // Columns are where device basis vectors go in world:
    // col0 (device X) → world −Y (west? south if Y north...): device X should go south (−Y) when top points east
    // col1 (device Y) → world +X (east)
    // col2 (device Z) → world +Z (up)
    val matrix = floatArrayOf(
      0f, 1f, 0f, // row0: world X components of device X,Y,Z
      -1f, 0f, 0f, // row1: world Y
      0f, 0f, 1f, // row2: world Z
    )
    val sample = QiblaHeadingMath.headingFromRotationMatrix(matrix, declinationDeg = 0f)
    assertEquals(90.0, sample.magneticHeadingDeg, 1.0)
  }

  /**
   * Phone upright facing north: device +Y → world +Z (up), device −Z → world +Y (north).
   * Flatness low; upright forward used.
   */
  @Test
  fun uprightPhoneFacingNorth_magneticHeadingNearZero() {
    // device X → world X (east)
    // device Y → world Z (up)
    // device Z → world −Y (south) so −Z → north
    val matrix = floatArrayOf(
      1f, 0f, 0f,
      0f, 0f, -1f,
      0f, 1f, 0f,
    )
    val sample = QiblaHeadingMath.headingFromRotationMatrix(matrix, declinationDeg = 0f)
    assertEquals(0.0, sample.magneticHeadingDeg, 2.0)
    assertTrue(sample.flatness < 0.2)
    assertEquals(1.0, QiblaHeadingMath.uprightBlendWeight(sample.flatness), 0.01)
  }

  @Test
  fun declinationIsAddedToTrueHeading() {
    val sample = QiblaHeadingMath.headingFromRotationMatrix(identityMatrix(), declinationDeg = 3.5f)
    assertEquals(0.0, sample.magneticHeadingDeg, 1.0)
    assertEquals(3.5, sample.trueHeadingDeg, 1.0)
  }

  @Test
  fun negativeDeclinationWraps() {
    val sample = QiblaHeadingMath.headingFromRotationMatrix(identityMatrix(), declinationDeg = -5f)
    assertEquals(355.0, sample.trueHeadingDeg, 1.0)
  }

  @Test
  fun magneticInterference_outOfRange() {
    assertTrue(QiblaHeadingMath.isMagneticInterference(floatArrayOf(100f, 0f, 0f)))
    assertTrue(QiblaHeadingMath.isMagneticInterference(floatArrayOf(5f, 0f, 0f)))
    assertFalse(QiblaHeadingMath.isMagneticInterference(floatArrayOf(30f, 20f, 10f)))
  }

  @Test
  fun smoothHeading_movesTowardTarget() {
    val (s, c, heading) = QiblaHeadingMath.smoothHeading(
      previousSin = 0.0,
      previousCos = 1.0,
      targetDeg = 90.0,
      alpha = 0.5,
    )
    assertTrue(s > 0.4)
    assertTrue(c > 0.4)
    assertTrue(heading in 40.0..50.0)
    // One more step should climb toward 90.
    val (_, _, heading2) = QiblaHeadingMath.smoothHeading(s, c, 90.0, 0.5)
    assertTrue(heading2 > heading)
  }

  @Test
  fun normalizeDegrees_handlesNegatives() {
    assertEquals(350.0, QiblaHeadingMath.normalizeDegrees(-10.0), 0.001)
    assertEquals(10.0, QiblaHeadingMath.normalizeDegrees(370.0), 0.001)
  }
}
