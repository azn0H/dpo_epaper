package cz.dpo.epaper.network

import cz.dpo.epaper.model.BoardState
import cz.dpo.epaper.model.DepartureItem
import cz.dpo.epaper.model.StopGroup
import cz.dpo.epaper.model.UserAddress
import cz.dpo.epaper.model.WalkInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

object DpoApiClient {
    private const val DPO_SERVER_URL = "https://dashboard.dpo.cz/api/server"
    private const val NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

    private suspend fun postDpoServer(endpoint: String): JSONObject = withContext(Dispatchers.IO) {
        val conn = (URL(DPO_SERVER_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 15000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("User-Agent", "DPO-Epaper-Android/1.0")
        }

        val payload = JSONObject().apply {
            put("endpoint", endpoint)
            put("apiMethod", "GET")
            put("data", JSONObject())
            put("host", JSONObject.NULL)
        }.toString()

        conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }

        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val raw = stream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        conn.disconnect()
        JSONObject(raw)
    }

    suspend fun searchStops(query: String): List<StopGroup> {
        val enc = URLEncoder.encode(query.trim(), "UTF-8")
        val json = postDpoServer("navi/place?name=$enc&group=1&limit=20&stopsOnly=true&minimalNameLength=2")
        val stopsArr = json.optJSONObject("data")?.optJSONArray("stops") ?: JSONArray()
        val result = mutableListOf<StopGroup>()

        for (i in 0 until stopsArr.length()) {
            val s = stopsArr.optJSONObject(i) ?: continue
            val groupItems = mutableListOf<String>()
            val itemsArr = s.optJSONArray("groupItems") ?: JSONArray()
            for (j in 0 until itemsArr.length()) {
                itemsArr.optString(j).takeIf { it.isNotBlank() }?.let { groupItems.add(it) }
            }

            val routes = mutableListOf<String>()
            val routesArr = s.optJSONArray("routes") ?: JSONArray()
            for (j in 0 until routesArr.length()) {
                routesArr.optString(j).takeIf { it.isNotBlank() }?.let { routes.add(it) }
            }

            val headsignsMap = mutableMapOf<String, List<String>>()
            val headsignsObj = s.optJSONObject("groupHeadsigns")
            if (headsignsObj != null) {
                for (key in headsignsObj.keys()) {
                    val arr = headsignsObj.optJSONArray(key) ?: continue
                    val list = mutableListOf<String>()
                    for (k in 0 until arr.length()) {
                        arr.optString(k).takeIf { it.isNotBlank() }?.let { list.add(it) }
                    }
                    headsignsMap[key] = list
                }
            }

            result.add(
                StopGroup(
                    groupId = s.optString("groupId", s.optString("id")),
                    name = s.optString("name"),
                    platforms = groupItems,
                    routes = routes,
                    lat = s.optDouble("lat").takeIf { !it.isNaN() },
                    lon = s.optDouble("lon").takeIf { !it.isNaN() },
                    headsignsByPlatform = headsignsMap,
                )
            )
        }
        return result
    }

    suspend fun fetchBoard(stopId: String): BoardState = coroutineScope {
        val encStop = URLEncoder.encode(stopId, "UTF-8")
        val epaperDeferred = async {
            postDpoServer("epaper/stop/$encStop/virtualContent?numberOfDepartures=16&cisStopID=$encStop&locale=cs")
        }
        val vehiclesDeferred = async {
            runCatching {
                postDpoServer("transport/vehicle/list?page=dashboard&withTripId=1&vehicleStates=ride")
            }.getOrNull()
        }

        val epaperJson = epaperDeferred.await()
        val vehiclesJson = vehiclesDeferred.await()

        val data = epaperJson.optJSONObject("data") ?: JSONObject()
        val stopObj = data.optJSONObject("stop") ?: JSONObject()
        val geo = stopObj.optJSONObject("geoPosition")
        val features = stopObj.optJSONObject("features")

        val vehicleByTrip = mutableMapOf<String, JSONObject>()
        val vehArr = vehiclesJson?.optJSONArray("data") ?: JSONArray()
        for (i in 0 until vehArr.length()) {
            val v = vehArr.optJSONObject(i) ?: continue
            val tripId = v.optJSONObject("data")?.optString("tripID")
            if (!tripId.isNullOrBlank()) {
                vehicleByTrip[tripId] = v
            }
        }

        val nowSec = System.currentTimeMillis() / 1000L
        val depsArr = data.optJSONArray("departures") ?: JSONArray()
        val departures = mutableListOf<DepartureItem>()

        for (i in 0 until depsArr.length()) {
            val d = depsArr.optJSONObject(i) ?: continue
            val rt = d.optLong("realtimeDeparture", 0L)
            val sched = d.optLong("scheduledDeparture", 0L)
            val targetTs = if (rt > 0L) rt else sched
            if (targetTs > 0L && targetTs - nowSec < -30L) continue

            val tripId = d.optString("tripId")
            val matchedVeh = if (tripId.isNotBlank()) vehicleByTrip[tripId] else null
            val vData = matchedVeh?.optJSONObject("data")
            val vModel = matchedVeh?.optJSONObject("model")
            val vPos = matchedVeh?.optJSONObject("config")?.optJSONObject("map")?.optJSONObject("position")
            val occData = d.optJSONObject("occupancyData") ?: vData?.optJSONObject("occupancy")

            departures.add(
                DepartureItem(
                    tripId = tripId,
                    shortName = d.optString("shortName"),
                    mode = d.optString("mode", "BUS"),
                    headsign = d.optString("headsign"),
                    targetTimestampSec = targetTs,
                    wheelchairAccessible = d.optInt("wheelchairAccessible", 0) == 1,
                    airCondition = d.optBoolean("airCondition", false),
                    occupancyLevel = if (d.has("occupancyLevel") && !d.isNull("occupancyLevel")) d.optInt("occupancyLevel") else occData?.optInt("level"),
                    occupancyInside = if (d.has("occupancyInside") && !d.isNull("occupancyInside")) d.optInt("occupancyInside") else occData?.optInt("inside"),
                    occupancyPercentage = if (d.has("occupancyPercentage") && !d.isNull("occupancyPercentage")) d.optInt("occupancyPercentage") else occData?.optInt("percentage"),
                    vehicleNumber = vData?.optInt("vehicleNumber")?.takeIf { it > 0 },
                    vehicleModel = vModel?.optString("name")?.takeIf { it.isNotBlank() },
                    vehicleLastStopName = vData?.optString("lastStopName")?.takeIf { it.isNotBlank() },
                    vehicleLat = vPos?.optDouble("lat")?.takeIf { !it.isNaN() },
                    vehicleLng = vPos?.optDouble("lng")?.takeIf { !it.isNaN() },
                    vehicleDelaySec = vData?.optInt("delay"),
                )
            )
        }

        BoardState(
            stopId = stopObj.optString("id", stopId),
            stopName = stopObj.optString("name", stopId),
            stopLat = geo?.optDouble("lat")?.takeIf { !it.isNaN() },
            stopLon = geo?.optDouble("lon")?.takeIf { !it.isNaN() },
            hasWifi = features?.optBoolean("wifi", true) ?: true,
            hasCamera = features?.optBoolean("camera", true) ?: true,
            isDpo = stopObj.optBoolean("isDPO", true),
            departures = departures,
        )
    }

    suspend fun geocodeAddress(query: String): List<UserAddress> = withContext(Dispatchers.IO) {
        val trimmed = query.trim()
        if (trimmed.length < 3) return@withContext emptyList()
        val biased = if (trimmed.contains("ostrava", ignoreCase = true)) trimmed else "$trimmed, Ostrava"
        val enc = URLEncoder.encode(biased, "UTF-8")
        val url = "$NOMINATIM_URL?format=jsonv2&countrycodes=cz&limit=5&q=$enc"

        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10000
            readTimeout = 10000
            setRequestProperty("User-Agent", "DPO-Epaper-Android/1.0")
            setRequestProperty("Accept-Language", "cs,en")
        }
        val raw = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        conn.disconnect()

        val arr = JSONArray(raw)
        val out = mutableListOf<UserAddress>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val lat = item.optString("lat").toDoubleOrNull() ?: continue
            val lon = item.optString("lon").toDoubleOrNull() ?: continue
            val label = item.optString("display_name")
                .split(",")
                .take(3)
                .joinToString(",")
                .trim()
            out.add(UserAddress(label = label, lat = lat, lon = lon))
        }
        out
    }

    fun haversineMeters(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371000.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLon / 2) * sin(dLon / 2)
        return 2 * r * asin(sqrt(a))
    }

    fun calculateWalkInfo(user: UserAddress, stopLat: Double, stopLon: Double): WalkInfo {
        val straight = haversineMeters(user.lat, user.lon, stopLat, stopLon)
        val walkMeters = (straight * 1.3).roundToInt()
        val walkSeconds = (walkMeters / 1.33).roundToInt().coerceAtLeast(30)
        return WalkInfo(meters = walkMeters, seconds = walkSeconds)
    }

    private fun postDpoServerBlocking(endpoint: String): JSONObject {
        val conn = (URL(DPO_SERVER_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15000
            readTimeout = 15000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("User-Agent", "DPO-Epaper-Android/1.0")
        }
        val payload = JSONObject().apply {
            put("endpoint", endpoint)
            put("apiMethod", "GET")
            put("data", JSONObject())
            put("host", JSONObject.NULL)
        }.toString()
        conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val raw = stream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        conn.disconnect()
        return JSONObject(raw)
    }

    fun searchStopsRawJson(name: String): String {
        val enc = URLEncoder.encode(name.trim(), "UTF-8")
        return postDpoServerBlocking("navi/place?name=$enc&group=1&limit=25&stopsOnly=true&minimalNameLength=2").toString()
    }

    fun geocodeRawJson(query: String): String {
        val trimmed = query.trim()
        if (trimmed.length < 3) return """{"status":"ok","results":[]}"""
        val biased = if (trimmed.contains("ostrava", ignoreCase = true)) trimmed else "$trimmed, Ostrava"
        val enc = URLEncoder.encode(biased, "UTF-8")
        val url = "$NOMINATIM_URL?format=jsonv2&countrycodes=cz&limit=6&addressdetails=1&q=$enc"
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10000
            readTimeout = 10000
            setRequestProperty("User-Agent", "DPO-Epaper-Android/1.0")
            setRequestProperty("Accept-Language", "cs,en")
        }
        val raw = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        conn.disconnect()
        val arr = JSONArray(raw)
        val outArr = JSONArray()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            outArr.put(JSONObject().apply {
                put("displayName", item.optString("display_name"))
                put("lat", item.optString("lat").toDoubleOrNull() ?: 0.0)
                put("lon", item.optString("lon").toDoubleOrNull() ?: 0.0)
            })
        }
        return JSONObject().apply {
            put("status", "ok")
            put("results", outArr)
        }.toString()
    }

    fun fetchBoardRawJson(stopId: String): String {
        val encStop = URLEncoder.encode(stopId, "UTF-8")
        val epaperJson = postDpoServerBlocking("epaper/stop/$encStop/virtualContent?numberOfDepartures=16&cisStopID=$encStop&locale=cs")
        val vehiclesJson = runCatching {
            postDpoServerBlocking("transport/vehicle/list?page=dashboard&withTripId=1&vehicleStates=ride")
        }.getOrNull()

        val data = epaperJson.optJSONObject("data") ?: JSONObject()
        val vehicleByTrip = mutableMapOf<String, JSONObject>()
        val vehArr = vehiclesJson?.optJSONArray("data") ?: JSONArray()
        for (i in 0 until vehArr.length()) {
            val v = vehArr.optJSONObject(i) ?: continue
            val tripId = v.optJSONObject("data")?.optString("tripID")
            if (!tripId.isNullOrBlank()) vehicleByTrip[tripId] = v
        }

        val depsArr = data.optJSONArray("departures") ?: JSONArray()
        val enrichedArr = JSONArray()
        for (i in 0 until depsArr.length()) {
            val d = depsArr.optJSONObject(i) ?: continue
            val copy = JSONObject(d.toString())
            val tripId = d.optString("tripId")
            val matchedVeh = if (tripId.isNotBlank()) vehicleByTrip[tripId] else null
            val vData = matchedVeh?.optJSONObject("data")
            val vModel = matchedVeh?.optJSONObject("model")
            val vPos = matchedVeh?.optJSONObject("config")?.optJSONObject("map")?.optJSONObject("position")
            val occData = d.optJSONObject("occupancyData") ?: vData?.optJSONObject("occupancy")

            copy.put("vehicleNumber", vData?.optInt("vehicleNumber")?.takeIf { it > 0 } ?: JSONObject.NULL)
            copy.put("vehicleModel", vModel?.optString("name")?.takeIf { it.isNotBlank() } ?: JSONObject.NULL)
            copy.put("vehicleDelay", vData?.optInt("delay") ?: JSONObject.NULL)
            copy.put("vehicleLastStopName", vData?.optString("lastStopName")?.takeIf { it.isNotBlank() } ?: JSONObject.NULL)
            copy.put("vehicleLat", vPos?.optDouble("lat")?.takeIf { !it.isNaN() } ?: JSONObject.NULL)
            copy.put("vehicleLng", vPos?.optDouble("lng")?.takeIf { !it.isNaN() } ?: JSONObject.NULL)
            if (occData != null && !copy.has("occupancyData")) {
                copy.put("occupancyData", occData)
            }
            if ((copy.isNull("occupancyInside") || !copy.has("occupancyInside")) && occData != null) {
                copy.put("occupancyInside", occData.optInt("inside"))
            }
            if ((copy.isNull("occupancyPercentage") || !copy.has("occupancyPercentage")) && occData != null) {
                copy.put("occupancyPercentage", occData.optInt("percentage"))
            }
            if ((copy.isNull("occupancyLevel") || !copy.has("occupancyLevel")) && occData != null) {
                copy.put("occupancyLevel", occData.optInt("level"))
            }
            enrichedArr.put(copy)
        }

        data.put("departures", enrichedArr)
        return JSONObject().apply {
            put("status", "ok")
            put("data", data)
        }.toString()
    }
}
