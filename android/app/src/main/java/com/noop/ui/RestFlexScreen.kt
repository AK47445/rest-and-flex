package com.noop.ui

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.noop.data.DailyMetric
import com.noop.data.WhoopRepository
import com.noop.widget.StressWidgetProducer
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject

/** The newest stress reading, with the clock time it belongs to. */
internal data class RestFlexStress(val level: Double, val at: String)

/** How many days of history the home screen gets: eight weeks, enough for its trends and badges. */
internal const val REST_FLEX_DAYS = 56

/**
 * One daily row in the shape the home page reads (`RF.fromNoop` in web/core.js). A missing reading is left out, never sent as a
 * zero, so the page can say "nothing yet" instead of showing a number nobody measured.
 */
internal fun restFlexDay(d: DailyMetric): Map<String, Any> = buildMap {
    put("day", d.day)
    fun add(name: String, value: Number?) {
        if (value != null && value.toDouble().isFinite()) put(name, value)
    }
    add("recovery", d.recovery)
    add("totalSleepMin", d.totalSleepMin)
    add("strain", d.strain)
    add("steps", d.steps)
    add("avgHrv", d.avgHrv)
    add("restingHr", d.restingHr)
    add("efficiency", d.efficiency)
    add("deepMin", d.deepMin)
    add("remMin", d.remMin)
    add("lightMin", d.lightMin)
    add("respRateBpm", d.respRateBpm)
    add("skinTempDevC", d.skinTempDevC)
    add("spo2Pct", d.spo2Pct)
    add("activeKcalEst", d.activeKcalEst)
    add("exerciseCount", d.exerciseCount)
}

/**
 * The Rest & Flex home screen: a page bundled with the app, fed from this phone's own database and the live strap.
 *
 * The page can't reach the network at all (blockNetworkLoads), so nothing it is given can leave the phone. It can ask for one thing,
 * to open another screen, and [onOpen] decides which names it accepts.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun RestFlexScreen(viewModel: AppViewModel, onOpen: (String) -> Unit) {
    val context = LocalContext.current
    val days by viewModel.recentDays.collectAsStateWithLifecycle()
    val live by viewModel.live.collectAsStateWithLifecycle()
    val bpm by viewModel.bpm.collectAsStateWithLifecycle()
    val strapId by viewModel.activeStrapIdFlow.collectAsStateWithLifecycle()
    val goTo by rememberUpdatedState(onOpen)

    var loaded by remember { mutableStateOf(false) }
    var stress by remember { mutableStateOf<RestFlexStress?>(null) }
    var today by remember { mutableStateOf(logicalDayKeyNow()) }

    val web = remember {
        WebView(context).apply {
            setBackgroundColor(Color.rgb(16, 18, 22))
            isVerticalScrollBarEnabled = false
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.blockNetworkLoads = true
            settings.allowContentAccess = false
            settings.textZoom = (100 * context.resources.configuration.fontScale).roundToInt().coerceIn(100, 130)
            webViewClient = object : WebViewClient() {
                // The page itself never navigates. A web link opens in the browser.
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.scheme == "https") {
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                    }
                    return true
                }
            }
            // Both arrive on a WebView thread, so they hop to the main one before touching any state.
            addJavascriptInterface(
                object {
                    @JavascriptInterface
                    fun ready() {
                        post { loaded = true }
                    }

                    @JavascriptInterface
                    fun open(name: String) {
                        post { goTo(name) }
                    }
                },
                "RFNative",
            )
            loadUrl("file:///android_asset/restflex/index.html")
        }
    }

    // Stress is scored in half-hour steps, so this asks as rarely as the app's own widget does.
    LaunchedEffect(strapId) {
        val clock = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
        val repo = WhoopRepository.from(context.applicationContext)
        while (true) {
            today = logicalDayKeyNow()
            stress = StressWidgetProducer.todayCurve(repo, strapId)?.points
                ?.lastOrNull { it.level != null }
                ?.let { point ->
                    val at = Instant.ofEpochSecond(point.ts).atZone(ZoneId.systemDefault()).format(clock)
                    RestFlexStress(point.level ?: 0.0, at)
                }
            delay(StressWidgetProducer.RESCORE_INTERVAL_MS)
        }
    }

    fun push(withDays: Boolean) {
        if (!loaded) return
        val now = JSONObject()
            .put("connected", live.connected)
            .put("syncing", live.backfilling)
        if (live.connected) bpm?.let { now.put("bpm", it) }
        live.batteryPct?.let { now.put("battery", it.roundToInt()) }
        stress?.let { now.put("stress", it.level).put("stressAt", it.at) }
        val message = JSONObject()
            .put("today", today)
            .put("pad", BottomBarStyleStore.barHeightForContent().value.toDouble())
            .put("live", now)
        if (withDays) {
            val list = JSONArray()
            days.takeLast(REST_FLEX_DAYS).forEach { list.put(JSONObject(restFlexDay(it))) }
            message.put("days", list)
        }
        web.evaluateJavascript("window.RFPush($message)", null)
    }
    val pad = BottomBarStyleStore.barHeightForContent()
    LaunchedEffect(loaded, days, today) { push(withDays = true) }
    LaunchedEffect(
        loaded, live.connected, live.backfilling, live.batteryPct?.roundToInt(), bpm, stress, pad,
    ) { push(withDays = false) }

    AndroidView(factory = { web }, modifier = Modifier.fillMaxSize(), onRelease = { it.destroy() })
}
