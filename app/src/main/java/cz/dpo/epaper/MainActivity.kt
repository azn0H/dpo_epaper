package cz.dpo.epaper

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import cz.dpo.epaper.model.BoardState
import cz.dpo.epaper.model.StopGroup
import cz.dpo.epaper.model.UserAddress
import cz.dpo.epaper.model.WalkInfo
import cz.dpo.epaper.network.DpoApiClient
import cz.dpo.epaper.notifications.DepartureNotificationHelper
import cz.dpo.epaper.ui.EpaperScreen
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val requestPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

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

        val prefs = getSharedPreferences("dpo_epaper_prefs", Context.MODE_PRIVATE)
        val initialStopId = prefs.getString("stop_id", "Z59578S2") ?: "Z59578S2"
        val initialAddrLabel = prefs.getString("addr_label", null)
        val initialAddrLat = prefs.getFloat("addr_lat", Float.NaN)
        val initialAddrLon = prefs.getFloat("addr_lon", Float.NaN)
        val initialAddress = if (initialAddrLabel != null && !initialAddrLat.isNaN() && !initialAddrLon.isNaN()) {
            UserAddress(initialAddrLabel, initialAddrLat.toDouble(), initialAddrLon.toDouble())
        } else null

        setContent {
            val scope = rememberCoroutineScope()
            var selectedStopId by remember { mutableStateOf(initialStopId) }
            var selectedGroup by remember { mutableStateOf<StopGroup?>(null) }
            var boardState by remember { mutableStateOf<BoardState?>(null) }
            var userAddress by remember { mutableStateOf(initialAddress) }
            var walkInfo by remember { mutableStateOf<WalkInfo?>(null) }
            var stopSuggestions by remember { mutableStateOf<List<StopGroup>>(emptyList()) }
            var addressSuggestions by remember { mutableStateOf<List<UserAddress>>(emptyList()) }
            var statusMessage by remember { mutableStateOf<String?>(null) }
            var nowSec by remember { mutableLongStateOf(System.currentTimeMillis() / 1000L) }

            var searchStopJob by remember { mutableStateOf<Job?>(null) }
            var searchAddrJob by remember { mutableStateOf<Job?>(null) }

            fun recomputeWalk(board: BoardState?, addr: UserAddress?) {
                walkInfo = if (addr != null && board?.stopLat != null && board.stopLon != null) {
                    DpoApiClient.calculateWalkInfo(addr, board.stopLat, board.stopLon)
                } else null
            }

            suspend fun refreshBoard(stopId: String) {
                runCatching { DpoApiClient.fetchBoard(stopId) }
                    .onSuccess {
                        boardState = it
                        recomputeWalk(it, userAddress)
                    }
            }

            // Sekundový tik + 10s polling
            LaunchedEffect(selectedStopId) {
                refreshBoard(selectedStopId)
                var ticks = 0
                while (true) {
                    delay(1000L)
                    nowSec = System.currentTimeMillis() / 1000L
                    ticks++
                    if (ticks % 10 == 0) {
                        refreshBoard(selectedStopId)
                    }
                }
            }

            EpaperScreen(
                board = boardState,
                selectedGroup = selectedGroup,
                selectedStopId = selectedStopId,
                nowSec = nowSec,
                userAddress = userAddress,
                walkInfo = walkInfo,
                stopSuggestions = stopSuggestions,
                addressSuggestions = addressSuggestions,
                statusMessage = statusMessage,
                onSearchStops = { query ->
                    searchStopJob?.cancel()
                    if (query.trim().length < 2) {
                        stopSuggestions = emptyList()
                    } else {
                        searchStopJob = scope.launch {
                            delay(250L)
                            stopSuggestions = runCatching { DpoApiClient.searchStops(query) }.getOrDefault(emptyList())
                        }
                    }
                },
                onSelectStopGroup = { group, explicitPlatform ->
                    val nextStopId = explicitPlatform ?: group.platforms.firstOrNull() ?: group.groupId
                    selectedGroup = group
                    selectedStopId = nextStopId
                    stopSuggestions = emptyList()
                    prefs.edit().putString("stop_id", nextStopId).apply()
                    scope.launch { refreshBoard(nextStopId) }
                },
                onSearchAddress = { query ->
                    searchAddrJob?.cancel()
                    if (query.trim().length < 3) {
                        addressSuggestions = emptyList()
                    } else {
                        searchAddrJob = scope.launch {
                            delay(350L)
                            addressSuggestions = runCatching { DpoApiClient.geocodeAddress(query) }.getOrDefault(emptyList())
                        }
                    }
                },
                onSelectAddress = { addr ->
                    userAddress = addr
                    addressSuggestions = emptyList()
                    prefs.edit()
                        .putString("addr_label", addr.label)
                        .putFloat("addr_lat", addr.lat.toFloat())
                        .putFloat("addr_lon", addr.lon.toFloat())
                        .apply()
                    recomputeWalk(boardState, addr)
                },
                onClearAddress = {
                    userAddress = null
                    walkInfo = null
                    prefs.edit().remove("addr_label").remove("addr_lat").remove("addr_lon").apply()
                },
                onRefresh = {
                    scope.launch { refreshBoard(selectedStopId) }
                },
                onScheduleAlert = { dep ->
                    val walkSec = walkInfo?.seconds ?: 300
                    val msg = DepartureNotificationHelper.scheduleLeaveAlert(
                        context = this@MainActivity,
                        stopName = boardState?.stopName ?: selectedStopId,
                        departure = dep,
                        walkSeconds = walkSec
                    )
                    statusMessage = msg
                    scope.launch {
                        delay(4000L)
                        statusMessage = null
                    }
                }
            )
        }
    }
}
