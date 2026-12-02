package com.afghandev.ebadat

import com.facebook.react.common.MapBuilder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class Hifz15PageManager : SimpleViewManager<Hifz15PageView>() {
  override fun getName(): String = "Hifz15PageView"

  override fun createViewInstance(reactContext: ThemedReactContext): Hifz15PageView = Hifz15PageView(reactContext)

  @ReactProp(name = "pageJson") fun setPageJson(view: Hifz15PageView, value: String?) = view.setPageJson(value)
  @ReactProp(name = "fontFamily") fun setFontFamily(view: Hifz15PageView, value: String?) = view.setFontFamily(value)
  @ReactProp(name = "bodyScale", defaultFloat = 0.58f) fun setBodyScale(view: Hifz15PageView, value: Float) = view.setBodyScale(value)
  @ReactProp(name = "paperColor") fun setPaperColor(view: Hifz15PageView, value: String?) = view.setPaperColor(value)
  @ReactProp(name = "inkColor") fun setInkColor(view: Hifz15PageView, value: String?) = view.setInkColor(value)
  @ReactProp(name = "accentColor") fun setAccentColor(view: Hifz15PageView, value: String?) = view.setAccentColor(value)
  @ReactProp(name = "contentTop") fun setContentTop(view: Hifz15PageView, value: Float) = view.setTopInset(value)
  @ReactProp(name = "contentBottom") fun setContentBottom(view: Hifz15PageView, value: Float) = view.setBottomInset(value)
  @ReactProp(name = "lineCount") fun setLineCount(view: Hifz15PageView, value: Int) = view.setLineCount(value)
  @ReactProp(name = "activeSurah") fun setActiveSurah(view: Hifz15PageView, value: Int) = view.setActiveSurah(value.takeIf { it > 0 })
  @ReactProp(name = "activeAyah") fun setActiveAyah(view: Hifz15PageView, value: Int) = view.setActiveAyah(value.takeIf { it > 0 })

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> =
    MapBuilder.builder<String, Any>()
      .put("topHifzLinePress", MapBuilder.of("registrationName", "onHifzLinePress"))
      .put("topHifzPagePress", MapBuilder.of("registrationName", "onHifzPagePress"))
      .build().toMutableMap()
}
