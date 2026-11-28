package cz.dpo.epaper.model

data class StopGroup(
    val groupId: String,
    val name: String,
    val platforms: List<String>,
    val routes: List<String>,
    val lat: Double?,
    val lon: Double?,
    val headsignsByPlatform: Map<String, List<String>> = emptyMap(),
)

data class DepartureItem(
    val tripId: String,
    val shortName: String,
    val mode: String,
    val headsign: String,
    val targetTimestampSec: Long,
    val wheelchairAccessible: Boolean,
    val airCondition: Boolean,
    val occupancyLevel: Int?,
    val occupancyInside: Int?,
    val occupancyPercentage: Int?,
    val vehicleNumber: Int?,
    val vehicleModel: String?,
    val vehicleLastStopName: String?,
    val vehicleLat: Double?,
    val vehicleLng: Double?,
    val vehicleDelaySec: Int?,
)

data class BoardState(
    val stopId: String,
    val stopName: String,
    val stopLat: Double?,
    val stopLon: Double?,
    val hasWifi: Boolean,
    val hasCamera: Boolean,
    val isDpo: Boolean,
    val departures: List<DepartureItem>,
)

data class UserAddress(
    val label: String,
    val lat: Double,
    val lon: Double,
)

data class WalkInfo(
    val meters: Int,
    val seconds: Int,
)

enum class CatchStatus {
    CATCHABLE,
    TIGHT,
    MISSED,
}
