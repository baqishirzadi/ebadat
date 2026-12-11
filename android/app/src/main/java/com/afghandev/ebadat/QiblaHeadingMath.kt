package com.afghandev.ebadat

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Pure heading math for the Android Qibla compass.
 * Device → world rotation matrix uses Android convention (X east, Y north, Z up).
 */
object QiblaHeadingMath {
  /** Earth's typical field range in microtesla; outside → likely interference. */
  const val FIELD_MIN_UT = 20.0
  const val FIELD_MAX_UT = 70.0

  /** |screen-up · world-up| above this → treat as flat. */
  private const val FLAT_THRESHOLD = 0.85
  /** |screen-up · world-up| below this → treat as upright. */
  private const val UPRIGHT_THRESHOLD = 0.35

  data class HeadingSample(
    val magneticHeadingDeg: Double,
    val trueHeadingDeg: Double,
    val flatness: Double,
    val magneticInterference: Boolean,
  )

  fun normalizeDegrees(angle: Double): Double {
    var n = angle % 360.0
    if (n < 0) n += 360.0
    return n
  }

  /**
   * Horizontal compass heading from a 3×3 row-major rotation matrix that maps
   * device coordinates into world coordinates (SensorManager layout).
   *
   * Flat: top of phone (device +Y). Upright: into the screen (device −Z).
   * Blends between them so tilting does not snap the needle.
   */
  fun headingFromRotationMatrix(
    matrix: FloatArray,
    declinationDeg: Float,
    magneticFieldUt: FloatArray? = null,
  ): HeadingSample {
    require(matrix.size >= 9) { "rotation matrix must have 9 elements" }

    // Device +Y (top of phone) in world.
    val flatX = matrix[1].toDouble()
    val flatY = matrix[4].toDouble()
    // Device −Z (through screen toward world in front) in world.
    val upX = (-matrix[2]).toDouble()
    val upY = (-matrix[5]).toDouble()
    // Device +Z (out of screen toward user) · world +Z → flatness.
    val screenUpZ = matrix[8].toDouble()
    val flatness = abs(screenUpZ).coerceIn(0.0, 1.0)
    val uprightWeight = uprightBlendWeight(flatness)

    val flatLen = hypot(flatX, flatY)
    val upLen = hypot(upX, upY)

    val (fx, fy) = when {
      flatLen < 1e-6 && upLen < 1e-6 -> 0.0 to 1.0
      flatLen < 1e-6 -> (upX / upLen) to (upY / upLen)
      upLen < 1e-6 -> (flatX / flatLen) to (flatY / flatLen)
      else -> {
        val nFlatX = flatX / flatLen
        val nFlatY = flatY / flatLen
        val nUpX = upX / upLen
        val nUpY = upY / upLen
        val bx = nFlatX * (1.0 - uprightWeight) + nUpX * uprightWeight
        val by = nFlatY * (1.0 - uprightWeight) + nUpY * uprightWeight
        val bl = hypot(bx, by)
        if (bl < 1e-6) nFlatX to nFlatY else (bx / bl) to (by / bl)
      }
    }

    // atan2(east, north) → degrees clockwise from north.
    val magnetic = normalizeDegrees(atan2(fx, fy) * 180.0 / PI)
    val trueHeading = normalizeDegrees(magnetic + declinationDeg.toDouble())
    val interference = magneticFieldUt?.let { isMagneticInterference(it) } ?: false

    return HeadingSample(
      magneticHeadingDeg = magnetic,
      trueHeadingDeg = trueHeading,
      flatness = flatness,
      magneticInterference = interference,
    )
  }

  fun uprightBlendWeight(flatness: Double): Double {
    if (flatness >= FLAT_THRESHOLD) return 0.0
    if (flatness <= UPRIGHT_THRESHOLD) return 1.0
    return (FLAT_THRESHOLD - flatness) / (FLAT_THRESHOLD - UPRIGHT_THRESHOLD)
  }

  fun isMagneticInterference(fieldUt: FloatArray): Boolean {
    if (fieldUt.size < 3) return false
    val mag = sqrt(
      (fieldUt[0] * fieldUt[0] + fieldUt[1] * fieldUt[1] + fieldUt[2] * fieldUt[2]).toDouble(),
    )
    return mag < FIELD_MIN_UT || mag > FIELD_MAX_UT
  }

  /** Circular low-pass on sin/cos components. alpha closer to 1 follows faster. */
  fun smoothHeading(
    previousSin: Double,
    previousCos: Double,
    targetDeg: Double,
    alpha: Double,
  ): Triple<Double, Double, Double> {
    val rad = targetDeg * PI / 180.0
    val s = previousSin * (1.0 - alpha) + sin(rad) * alpha
    val c = previousCos * (1.0 - alpha) + cos(rad) * alpha
    val len = hypot(s, c)
    val ns = if (len < 1e-9) sin(rad) else s / len
    val nc = if (len < 1e-9) cos(rad) else c / len
    val heading = normalizeDegrees(atan2(ns, nc) * 180.0 / PI)
    return Triple(ns, nc, heading)
  }
}
