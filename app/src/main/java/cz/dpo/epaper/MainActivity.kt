package cz.dpo.epaper

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import cz.dpo.epaper.model.DepartureItem
import cz.dpo.epaper.network.DpoApiClient
import cz.dpo.epaper.notifications.DepartureNotificationHelper
import org.json.JSONObject
import java.io.ByteArrayInputStream

class MainActivity : ComponentActivity() {
    private val requestPermissionsLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ -> }

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DepartureNotificationHelper.ensureChannel(this)

        val permissionsToRequest = mutableListOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissionsToRequest.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = permissionsToRequest.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            requestPermissionsLauncher.launch(missing.toTypedArray())
        }

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setGeolocationEnabled(true)
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true

            addJavascriptInterface(AndroidBridge(), "AndroidBridge")

            webChromeClient = object : WebChromeClient() {
                override fun onGeolocationPermissionsShowPrompt(
                    origin: String?,
                    callback: GeolocationPermissions.Callback?
                ) {
                    callback?.invoke(origin, true, false)
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return null
                    if (uri.host != "local.dpo.epaper") return null

                    val path = uri.path ?: "/"
                    return try {
                        when {
                            path == "/api/board" -> {
                                val stopId = uri.getQueryParameter("stopId") ?: "Z59578S2"
                                jsonResponse(DpoApiClient.fetchBoardRawJson(stopId))
                            }
                            path == "/api/place" -> {
                                val name = uri.getQueryParameter("name") ?: ""
                                jsonResponse(DpoApiClient.searchStopsRawJson(name))
                            }
                            path == "/api/geocode" -> {
                                val q = uri.getQueryParameter("q") ?: ""
                                jsonResponse(DpoApiClient.geocodeRawJson(q))
                            }
                            else -> {
                                val assetPath = path.trimStart('/')
                                if (assetPath.isNotEmpty() && assetExists(assetPath)) {
                                    assetResponse(assetPath, mimeTypeFor(assetPath))
                                } else {
                                    assetResponse("index.html", "text/html")
                                }
                            }
                        }
                    } catch (e: Exception) {
                        jsonResponse("""{"status":"error","err_msg":"${e.message ?: "Error"}"}""")
                    }
                }
            }
        }

        val container = FrameLayout(this).apply {
            setBackgroundColor(0xFFD5D5D5.toInt())
            addView(
                webView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
        }

        container.setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val sys = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                )
                v.setPadding(sys.left, sys.top, sys.right, sys.bottom)
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(
                    insets.systemWindowInsetLeft,
                    insets.systemWindowInsetTop,
                    insets.systemWindowInsetRight,
                    insets.systemWindowInsetBottom
                )
            }
            insets
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.setSystemBarsAppearance(
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
            )
        }
        @Suppress("DEPRECATION")
        window.statusBarColor = 0xFFD5D5D5.toInt()

        setContentView(container)
        webView.loadUrl("https://local.dpo.epaper/karolina/platform_2")
    }

    private fun jsonResponse(json: String): WebResourceResponse {
        return WebResourceResponse(
            "application/json",
            "utf-8",
            200,
            "OK",
            mapOf("Cache-Control" to "no-store"),
            ByteArrayInputStream(json.toByteArray(Charsets.UTF_8))
        )
    }

    private fun assetExists(filename: String): Boolean {
        return try {
            assets.open(filename).use { true }
        } catch (_: Exception) {
            false
        }
    }

    private fun mimeTypeFor(filename: String): String {
        return when {
            filename.endsWith(".js") -> "application/javascript"
            filename.endsWith(".css") -> "text/css"
            filename.endsWith(".svg") -> "image/svg+xml"
            filename.endsWith(".png") -> "image/png"
            filename.endsWith(".woff2") -> "font/woff2"
            filename.endsWith(".json") -> "application/json"
            else -> "text/html"
        }
    }

    private fun assetResponse(filename: String, mimeType: String): WebResourceResponse {
        val stream = assets.open(filename)
        return WebResourceResponse(mimeType, "utf-8", stream)
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun getCurrentLocationJson(): String {
            val hasFine = ContextCompat.checkSelfPermission(
                this@MainActivity, Manifest.permission.ACCESS_FINE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED
            val hasCoarse = ContextCompat.checkSelfPermission(
                this@MainActivity, Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED

            if (!hasFine && !hasCoarse) {
                runOnUiThread {
                    requestPermissionsLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                }
                return JSONObject().apply {
                    put("ok", false)
                    put("error", "Povol prosím přístup k poloze.")
                }.toString()
            }

            val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
            val providers = listOf(
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER,
                LocationManager.PASSIVE_PROVIDER
            )
            var best: Location? = null
            for (p in providers) {
                @SuppressLint("MissingPermission")
                val loc = runCatching { lm.getLastKnownLocation(p) }.getOrNull()
                if (loc != null && (best == null || loc.accuracy < best.accuracy)) {
                    best = loc
                }
            }
            return if (best != null) {
                JSONObject().apply {
                    put("ok", true)
                    put("lat", best.latitude)
                    put("lon", best.longitude)
                }.toString()
            } else {
                JSONObject().apply {
                    put("ok", false)
                    put("error", "Poloha zatím není dostupná, zapni GPS.")
                }.toString()
            }
        }

        @JavascriptInterface
        fun scheduleAlert(
            stopName: String,
            shortName: String,
            vehicleNumber: String,
            headsign: String,
            targetTimestampSec: Long,
            walkSeconds: Int
        ): String {
            val dep = DepartureItem(
                tripId = "${shortName}_${targetTimestampSec}",
                shortName = shortName,
                mode = "TRAM",
                headsign = headsign,
                targetTimestampSec = targetTimestampSec,
                wheelchairAccessible = false,
                airCondition = false,
                occupancyLevel = null,
                occupancyInside = null,
                occupancyPercentage = null,
                vehicleNumber = vehicleNumber.toIntOrNull(),
                vehicleModel = null,
                vehicleLastStopName = null,
                vehicleLat = null,
                vehicleLng = null,
                vehicleDelaySec = null,
            )
            val msg = DepartureNotificationHelper.scheduleLeaveAlert(
                context = this@MainActivity,
                stopName = stopName,
                departure = dep,
                walkSeconds = walkSeconds
            )
            runOnUiThread {
                Toast.makeText(this@MainActivity, msg, Toast.LENGTH_LONG).show()
            }
            return msg
        }
    }
}
