package cz.dpo.epaper.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cz.dpo.epaper.model.BoardState
import cz.dpo.epaper.model.CatchStatus
import cz.dpo.epaper.model.DepartureItem
import cz.dpo.epaper.model.StopGroup
import cz.dpo.epaper.model.UserAddress
import cz.dpo.epaper.model.WalkInfo
import cz.dpo.epaper.network.DpoApiClient
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun EpaperScreen(
    board: BoardState?,
    selectedGroup: StopGroup?,
    selectedStopId: String,
    nowSec: Long,
    userAddress: UserAddress?,
    walkInfo: WalkInfo?,
    stopSuggestions: List<StopGroup>,
    addressSuggestions: List<UserAddress>,
    statusMessage: String?,
    onSearchStops: (String) -> Unit,
    onSelectStopGroup: (StopGroup, String?) -> Unit,
    onSearchAddress: (String) -> Unit,
    onSelectAddress: (UserAddress) -> Unit,
    onClearAddress: () -> Unit,
    onRefresh: () -> Unit,
    onScheduleAlert: (DepartureItem) -> Unit,
) {
    var stopQuery by remember { mutableStateOf("") }
    var addrQuery by remember(userAddress) { mutableStateOf(userAddress?.label ?: "") }

    val quickStops = listOf(
        "Karolina" to "Z59578S2",
        "Hlavní nádraží" to "Z25392S1",
        "ÚAN" to "Z50154S2",
        "Elektra" to "Z25474S1",
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(EpaperColors.AppBg)
            .padding(8.dp)
    ) {
        // Ovládací panel: hledání zastávky + rychlý výběr
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(EpaperColors.ControlsBg, RoundedCornerShape(8.dp))
                .padding(8.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = stopQuery,
                    onValueChange = {
                        stopQuery = it
                        onSearchStops(it)
                    },
                    placeholder = { Text("Hledat zastávku…", fontSize = 13.sp) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White,
                        focusedBorderColor = Color.LightGray,
                        unfocusedBorderColor = Color.Gray,
                    ),
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = onRefresh,
                    colors = ButtonDefaults.buttonColors(containerColor = EpaperColors.Ink)
                ) {
                    Text("↻", color = EpaperColors.HeaderText, fontSize = 16.sp)
                }
            }

            if (stopSuggestions.isNotEmpty() && stopQuery.length >= 2) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF222222), RoundedCornerShape(6.dp))
                ) {
                    stopSuggestions.take(5).forEach { group ->
                        Text(
                            text = "${group.name} (${group.routes.take(5).joinToString(", ")})",
                            color = EpaperColors.HeaderText,
                            fontSize = 14.sp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    stopQuery = ""
                                    onSelectStopGroup(group, null)
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp)
                        )
                        HorizontalDivider(color = Color(0xFF3A3A3A))
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                quickStops.forEach { (name, defaultId) ->
                    val active = selectedStopId.startsWith(defaultId.substring(0, 6))
                    Box(
                        modifier = Modifier
                            .background(
                                if (active) EpaperColors.Paper else Color(0xFF424242),
                                RoundedCornerShape(6.dp)
                            )
                            .clickable {
                                onSearchStops(name)
                                onSelectStopGroup(
                                    StopGroup(
                                        groupId = defaultId.substring(0, 6),
                                        name = name,
                                        platforms = listOf(defaultId),
                                        routes = emptyList(),
                                        lat = null,
                                        lon = null
                                    ),
                                    defaultId
                                )
                            }
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(
                            text = name,
                            color = if (active) EpaperColors.Ink else EpaperColors.HeaderText,
                            fontSize = 13.sp,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                        )
                    }
                }
            }

            // Výběr stanoviště
            val platforms = selectedGroup?.platforms.orEmpty().sorted()
            if (platforms.size > 1) {
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    platforms.forEach { platId ->
                        val num = platId.substringAfterLast('S', platId)
                        val active = platId == selectedStopId
                        Box(
                            modifier = Modifier
                                .background(
                                    if (active) EpaperColors.Paper else Color(0xFF3A3A3A),
                                    RoundedCornerShape(5.dp)
                                )
                                .clickable { onSelectStopGroup(selectedGroup!!, platId) }
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = "Stanoviště č. $num",
                                color = if (active) EpaperColors.Ink else EpaperColors.HeaderText,
                                fontSize = 12.sp,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Pole pro adresu uživatele
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                OutlinedTextField(
                    value = addrQuery,
                    onValueChange = {
                        addrQuery = it
                        onSearchAddress(it)
                    },
                    placeholder = { Text("Moje adresa (např. Nádražní 15)...", fontSize = 13.sp) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Color.White,
                        unfocusedTextColor = Color.White,
                        focusedBorderColor = Color.LightGray,
                        unfocusedBorderColor = Color.Gray,
                    ),
                    modifier = Modifier.weight(1f)
                )
                if (userAddress != null) {
                    Button(
                        onClick = {
                            addrQuery = ""
                            onClearAddress()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4A4A4A))
                    ) {
                        Text("✕", color = Color.White)
                    }
                }
            }

            if (addressSuggestions.isNotEmpty() && addrQuery != userAddress?.label) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF222222), RoundedCornerShape(6.dp))
                ) {
                    addressSuggestions.take(4).forEach { addr ->
                        Text(
                            text = addr.label,
                            color = EpaperColors.HeaderText,
                            fontSize = 13.sp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    addrQuery = addr.label
                                    onSelectAddress(addr)
                                }
                                .padding(horizontal = 10.dp, vertical = 7.dp)
                        )
                        HorizontalDivider(color = Color(0xFF3A3A3A))
                    }
                }
            }

            val walkText = if (walkInfo != null) {
                val mins = (walkInfo.seconds + 59) / 60
                "Chůze na zastávku: ~$mins min (${walkInfo.meters} m) · Klikni na spoj pro upozornění"
            } else {
                "Zadej adresu pro výpočet chůze · Klikni na spoj pro upozornění"
            }
            Text(
                text = statusMessage ?: walkText,
                color = Color(0xFFCCCCCC),
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 4.dp)
            )
        }

        Spacer(modifier = Modifier.height(8.dp))

        // Vlastní DPO E-Paper tabule
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(EpaperColors.Paper, RoundedCornerShape(10.dp))
                .border(2.dp, Color(0xFF181818), RoundedCornerShape(10.dp))
        ) {
            // Tmavá hlavička e-paperu
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(EpaperColors.HeaderBg)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .border(1.dp, EpaperColors.HeaderText, RoundedCornerShape(2.dp))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text(
                            text = "dpo",
                            color = EpaperColors.HeaderText,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                    Spacer(modifier = Modifier.width(10.dp))
                    Column {
                        Text(
                            text = board?.stopName ?: "Načítám…",
                            color = EpaperColors.HeaderText,
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val platNum = selectedStopId.substringAfterLast('S', "")
                        if (platNum.isNotEmpty()) {
                            Text(
                                text = "Stanoviště č. $platNum / Platform no. $platNum",
                                color = EpaperColors.HeaderText,
                                fontSize = 12.sp
                            )
                        }
                    }
                }

                val clockFmt = remember { SimpleDateFormat("HH:mm:ss", Locale.getDefault()) }
                Text(
                    text = clockFmt.format(Date(nowSec * 1000L)),
                    color = EpaperColors.HeaderText,
                    fontSize = 24.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            // Hlavička tabulky
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.Bottom
            ) {
                Text("MHD", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = EpaperColors.Ink, modifier = Modifier.width(56.dp))
                Text("Linka", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = EpaperColors.Ink, modifier = Modifier.width(44.dp))
                Text("EČV", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = EpaperColors.Ink, modifier = Modifier.width(54.dp))
                Text("Směr", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = EpaperColors.Ink, modifier = Modifier.weight(1f))
                Text("Obsaz.", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = EpaperColors.Ink, modifier = Modifier.width(56.dp))
                Text("Odjezd", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = EpaperColors.Ink, modifier = Modifier.width(78.dp))
            }
            HorizontalDivider(thickness = 2.dp, color = EpaperColors.Ink)

            // Řádky odjezdů
            val deps = board?.departures.orEmpty()
            if (deps.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("Žádné aktuální odjezdy", color = EpaperColors.Muted, fontSize = 18.sp)
                }
            } else {
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    items(deps, key = { "${it.tripId}_${it.targetTimestampSec}" }) { dep ->
                        DepartureRow(
                            dep = dep,
                            board = board,
                            nowSec = nowSec,
                            walkInfo = walkInfo,
                            onClick = { onScheduleAlert(dep) }
                        )
                        HorizontalDivider(thickness = 1.5.dp, color = EpaperColors.Ink)
                    }
                }
            }
        }
    }
}

@Composable
private fun DepartureRow(
    dep: DepartureItem,
    board: BoardState?,
    nowSec: Long,
    walkInfo: WalkInfo?,
    onClick: () -> Unit,
) {
    val diffSec = (dep.targetTimestampSec - nowSec).toInt()
    val timeFmt = remember { SimpleDateFormat("HH:mm:ss", Locale.getDefault()) }
    val exactStr = if (dep.targetTimestampSec > 0L) timeFmt.format(Date(dep.targetTimestampSec * 1000L)) else ""

    val countdownStr = when {
        diffSec <= 0 -> "**"
        diffSec < 60 -> "${diffSec}s"
        diffSec < 3600 -> "${diffSec / 60}m ${String.format(Locale.US, "%02d", diffSec % 60)}s"
        else -> "> ${diffSec / 3600}h"
    }

    val catchStatus: Pair<CatchStatus, String>? = if (walkInfo != null && dep.targetTimestampSec > 0L) {
        val margin = diffSec - walkInfo.seconds
        when {
            margin >= 90 -> CatchStatus.CATCHABLE to "✓ Stihneš (+${margin / 60}m)"
            margin >= 0 -> CatchStatus.TIGHT to "⚡ Tak tak (+${margin}s)"
            else -> CatchStatus.MISSED to "✕ Nestihneš"
        }
    } else null

    val modeTag = when (dep.mode.uppercase()) {
        "TRAM" -> "TRAM"
        "TROLL", "TROLLEYBUS" -> "TROL"
        else -> "BUS"
    }
    val flags = buildString {
        if (dep.wheelchairAccessible) append("♿")
        if (dep.airCondition) append("❄")
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.width(56.dp)) {
            Text(modeTag, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = EpaperColors.Ink)
            if (flags.isNotEmpty()) {
                Text(flags, fontSize = 12.sp, color = EpaperColors.Ink)
            }
        }

        Text(
            text = dep.shortName,
            fontSize = 24.sp,
            fontWeight = FontWeight.ExtraBold,
            color = EpaperColors.Ink,
            modifier = Modifier.width(44.dp)
        )

        Column(modifier = Modifier.width(54.dp)) {
            Text(
                text = dep.vehicleNumber?.toString() ?: "—",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = if (dep.vehicleNumber != null) EpaperColors.Ink else EpaperColors.Muted
            )
            if (!dep.vehicleModel.isNullOrBlank()) {
                Text(
                    text = dep.vehicleModel,
                    fontSize = 9.sp,
                    color = EpaperColors.SubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        Column(modifier = Modifier.weight(1f).padding(end = 6.dp)) {
            Text(
                text = dep.headsign,
                fontSize = 17.sp,
                fontWeight = FontWeight.Medium,
                color = EpaperColors.Ink,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (!dep.vehicleLastStopName.isNullOrBlank()) {
                val distPart = if (dep.vehicleLat != null && dep.vehicleLng != null && board?.stopLat != null && board.stopLon != null) {
                    val m = DpoApiClient.haversineMeters(dep.vehicleLat, dep.vehicleLng, board.stopLat, board.stopLon)
                    if (m < 1000) " · ${m.toInt()} m" else " · ${String.format(Locale.US, "%.1f", m / 1000.0)} km"
                } else ""
                Text(
                    text = "Teď: ${dep.vehicleLastStopName}$distPart",
                    fontSize = 11.sp,
                    color = EpaperColors.SubText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        Column(modifier = Modifier.width(56.dp), horizontalAlignment = Alignment.End) {
            if (dep.occupancyInside != null) {
                Text("${dep.occupancyInside} os.", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = EpaperColors.Ink)
                if (dep.occupancyPercentage != null) {
                    Text("${dep.occupancyPercentage}%", fontSize = 11.sp, color = EpaperColors.SubText)
                }
            } else {
                Text("—", fontSize = 13.sp, color = EpaperColors.Muted)
            }
        }

        Column(modifier = Modifier.width(78.dp), horizontalAlignment = Alignment.End) {
            Text(
                text = countdownStr,
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold,
                color = EpaperColors.Ink
            )
            if (exactStr.isNotEmpty()) {
                Text(exactStr, fontSize = 11.sp, color = EpaperColors.SubText)
            }
            if (catchStatus != null) {
                val (status, label) = catchStatus
                Text(
                    text = label,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = when (status) {
                        CatchStatus.CATCHABLE -> EpaperColors.HeaderText
                        CatchStatus.TIGHT -> EpaperColors.Ink
                        CatchStatus.MISSED -> EpaperColors.Muted
                    },
                    textDecoration = if (status == CatchStatus.MISSED) TextDecoration.LineThrough else null,
                    modifier = Modifier
                        .background(
                            if (status == CatchStatus.CATCHABLE) EpaperColors.Ink else Color.Transparent,
                            RoundedCornerShape(3.dp)
                        )
                        .padding(horizontal = 4.dp, vertical = 1.dp)
                )
            }
        }
    }
}
