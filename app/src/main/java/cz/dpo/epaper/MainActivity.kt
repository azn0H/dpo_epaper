package cz.dpo.epaper

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import cz.dpo.epaper.model.DepartureItem
import cz.dpo.epaper.network.DpoApiClient
import cz.dpo.epaper.notifications.DepartureNotificationHelper
import java.io.ByteArrayInputStream

class MainActivity : ComponentActivity() {
    private val requestPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        DepartureNotificationHelper.ensureChannel(this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                requestPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true

            addJavascriptInterface(AndroidBridge(), "AndroidBridge")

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
                            path == "/styles.css" -> assetResponse("styles.css", "text/css")
                            path == "/app.js" -> assetResponse("app.js", "application/javascript")
                            else -> assetResponse("index.html", "text/html")
                        }
                    } catch (e: Exception) {
                        jsonResponse("""{"status":"error","err_msg":"${e.message ?: "Error"}"}""")
                    }
                }
            }
        }

        setContentView(webView)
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

    private fun assetResponse(filename: String, mimeType: String): WebResourceResponse {
        val stream = assets.open(filename)
        return WebResourceResponse(mimeType, "utf-8", stream)
    }

    inner class AndroidBridge {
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
