package com.afghandev.ebadat

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import android.view.Surface
import android.view.WindowManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * Fused Android compass for Qibla: rotation vector (accel+gyro+mag) with
 * flat/upright blend and GeomagneticField true-north conversion.
 */
class QiblaHeadingModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext),
  SensorEventListener {

  companion object {
    const val NAME = "QiblaHeadingModule"
    const val EVENT_UPDATE = "QiblaHeadingUpdate"
    private const val EMIT_INTERVAL_MS = 50L
    private const val SMOOTH_ALPHA = 0.28
  }

  private val sensorManager: SensorManager? =
    reactContext.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  private val mainHandler = Handler(Looper.getMainLooper())

  private var rotationSensor: Sensor? = null
  private var magnetometer: Sensor? = null
  private var accelerometer: Sensor? = null

  private var listening = false
  private var usingFallbackAccelMag = false

  private val rotationMatrix = FloatArray(9)
  private val remappedMatrix = FloatArray(9)
  private val gravity = FloatArray(3)
  private val geomagnetic = FloatArray(3)
  private val magFieldCopy = FloatArray(3)
  private var hasGravity = false
  private var hasGeomagnetic = false
  private var hasMagSample = false

  private var latitude = 34.5553f
  private var longitude = 69.2075f
  private var altitude = 0f
  private var geoField: GeomagneticField? = null

  private var magAccuracy = SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM
  private var smoothSin = 0.0
  private var smoothCos = 1.0
  private var hasSmooth = false
  private var lastEmitAt = 0L

  override fun getName(): String = NAME

  @ReactMethod
  fun isAvailable(promise: Promise) {
    try {
      promise.resolve(resolvePrimarySensor() != null || hasAccelMagPair())
    } catch (error: Exception) {
      promise.reject("qibla_heading_available_failed", error)
    }
  }

  @ReactMethod
  fun start(lat: Double, lon: Double, alt: Double, promise: Promise) {
    try {
      setLocationInternal(lat, lon, alt)
      if (!listening) {
        startSensors()
      }
      promise.resolve(listening)
    } catch (error: Exception) {
      promise.reject("qibla_heading_start_failed", error)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    try {
      stopSensors()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("qibla_heading_stop_failed", error)
    }
  }

  @ReactMethod
  fun setLocation(lat: Double, lon: Double, alt: Double, promise: Promise) {
    try {
      setLocationInternal(lat, lon, alt)
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("qibla_heading_set_location_failed", error)
    }
  }

  /** Required for NativeEventEmitter on React Native. */
  @ReactMethod
  fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {
  }

  @ReactMethod
  fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) {
  }

  override fun invalidate() {
    stopSensors()
    super.invalidate()
  }

  override fun onSensorChanged(event: SensorEvent?) {
    event ?: return
    when (event.sensor.type) {
      Sensor.TYPE_ROTATION_VECTOR,
      Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR -> {
        val values = FloatArray(event.values.size)
        System.arraycopy(event.values, 0, values, 0, event.values.size)
        SensorManager.getRotationMatrixFromVector(rotationMatrix, values)
        publishFromMatrix()
      }
      Sensor.TYPE_ACCELEROMETER -> {
        System.arraycopy(event.values, 0, gravity, 0, 3)
        hasGravity = true
        maybePublishFallback()
      }
      Sensor.TYPE_MAGNETIC_FIELD -> {
        System.arraycopy(event.values, 0, geomagnetic, 0, 3)
        System.arraycopy(event.values, 0, magFieldCopy, 0, 3)
        hasGeomagnetic = true
        hasMagSample = true
        if (usingFallbackAccelMag) {
          maybePublishFallback()
        } else {
          // Still refresh interference even on rotation-vector path.
          // Heading itself comes from rotation vector.
        }
      }
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    if (sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) {
      magAccuracy = accuracy
    }
  }

  private fun resolvePrimarySensor(): Sensor? {
    val sm = sensorManager ?: return null
    return sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
      ?: sm.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR)
  }

  private fun hasAccelMagPair(): Boolean {
    val sm = sensorManager ?: return false
    return sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null &&
      sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD) != null
  }

  private fun startSensors() {
    val sm = sensorManager ?: return
    stopSensors()

    rotationSensor = resolvePrimarySensor()
    magnetometer = sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
    accelerometer = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

    usingFallbackAccelMag = rotationSensor == null
    hasGravity = false
    hasGeomagnetic = false
    hasSmooth = false
    lastEmitAt = 0L

    val rate = SensorManager.SENSOR_DELAY_GAME

    if (rotationSensor != null) {
      sm.registerListener(this, rotationSensor, rate)
    } else if (accelerometer != null && magnetometer != null) {
      sm.registerListener(this, accelerometer, rate)
      sm.registerListener(this, magnetometer, rate)
    } else {
      listening = false
      return
    }

    // Magnetometer accuracy + interference even when rotation vector drives heading.
    if (magnetometer != null && rotationSensor != null) {
      sm.registerListener(this, magnetometer, SensorManager.SENSOR_DELAY_UI)
    }

    listening = true
  }

  private fun stopSensors() {
    sensorManager?.unregisterListener(this)
    listening = false
    usingFallbackAccelMag = false
    hasGravity = false
    hasGeomagnetic = false
    rotationSensor = null
  }

  private fun setLocationInternal(lat: Double, lon: Double, alt: Double) {
    latitude = lat.toFloat()
    longitude = lon.toFloat()
    altitude = alt.toFloat()
    geoField = GeomagneticField(latitude, longitude, altitude, System.currentTimeMillis())
  }

  private fun maybePublishFallback() {
    if (!usingFallbackAccelMag || !hasGravity || !hasGeomagnetic) return
    val ok = SensorManager.getRotationMatrix(rotationMatrix, null, gravity, geomagnetic)
    if (!ok) return
    publishFromMatrix()
  }

  private fun publishFromMatrix() {
    val now = System.currentTimeMillis()
    if (now - lastEmitAt < EMIT_INTERVAL_MS) return

    val remapped = remapForDisplay(rotationMatrix)
    val declination = geoField?.declination ?: 0f
    val magForInterference = if (hasMagSample) magFieldCopy else null
    val sample = QiblaHeadingMath.headingFromRotationMatrix(remapped, declination, magForInterference)

    val (sinV, cosV, smoothed) = if (!hasSmooth) {
      hasSmooth = true
      val rad = Math.toRadians(sample.trueHeadingDeg)
      Triple(kotlin.math.sin(rad), kotlin.math.cos(rad), sample.trueHeadingDeg)
    } else {
      QiblaHeadingMath.smoothHeading(smoothSin, smoothCos, sample.trueHeadingDeg, SMOOTH_ALPHA)
    }
    smoothSin = sinV
    smoothCos = cosV

    lastEmitAt = now
    emitUpdate(
      trueHeading = smoothed,
      magneticHeading = sample.magneticHeadingDeg,
      accuracy = magAccuracy,
      magneticInterference = sample.magneticInterference,
      flatness = sample.flatness,
      source = if (usingFallbackAccelMag) "accel_mag" else "rotation_vector",
    )
  }

  /**
   * Remap rotation matrix so azimuth matches the current display rotation
   * (portrait / landscape). Portrait is AXIS_X / AXIS_Y (identity remap).
   */
  private fun remapForDisplay(matrix: FloatArray): FloatArray {
    val rotation = try {
      @Suppress("DEPRECATION")
      (reactContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager)
        .defaultDisplay
        .rotation
    } catch (_: Exception) {
      Surface.ROTATION_0
    }

    val (axisX, axisY) = when (rotation) {
      Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
      Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
      Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
      else -> SensorManager.AXIS_X to SensorManager.AXIS_Y
    }

    val ok = SensorManager.remapCoordinateSystem(matrix, axisX, axisY, remappedMatrix)
    return if (ok) remappedMatrix else matrix
  }

  private fun emitUpdate(
    trueHeading: Double,
    magneticHeading: Double,
    accuracy: Int,
    magneticInterference: Boolean,
    flatness: Double,
    source: String,
  ) {
    if (!reactContext.hasActiveReactInstance()) return
    val params: WritableMap = Arguments.createMap().apply {
      putDouble("trueHeading", trueHeading)
      putDouble("magHeading", magneticHeading)
      putInt("accuracy", accuracy)
      putBoolean("magneticInterference", magneticInterference)
      putDouble("flatness", flatness)
      putString("source", source)
    }
    mainHandler.post {
      if (!reactContext.hasActiveReactInstance()) return@post
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT_UPDATE, params)
    }
  }
}
