const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT) || 3000;
const DIST_DIR = path.join(__dirname, 'dist');
const PUBLIC_DIR = fs.existsSync(DIST_DIR) ? DIST_DIR : path.join(__dirname, 'public');
const DPO_API_URL = 'https://dashboard.dpo.cz/api/server';
const TRIP_CACHE_TTL_MS = 30 * 60 * 1000;
const tripStopsCache = new Map();

async function getTripStopSequence(tripId) {
  if (!tripId) return null;
  const cached = tripStopsCache.get(tripId);
  if (cached && Date.now() - cached.ts < TRIP_CACHE_TTL_MS) {
    return cached.stops;
  }

  try {
    const endpoint = `navi/trip/stoptimes?tripID=${encodeURIComponent(tripId)}&dataFormat=mob`;
    const res = await callDpoServer(endpoint);
    const stoptimes = Array.isArray(res?.body?.data?.stoptimes) ? res.body.data.stoptimes : null;
    if (!stoptimes) return null;

    const stops = stoptimes.map((item, idx) => ({
      index: typeof item.stopIndex === 'number' ? item.stopIndex : idx,
      id: item?.stop?.id || null,
      groupId: item?.stop?.groupId || null,
      name: item?.stop?.name || item?.stop?.shortName || null,
    }));

    tripStopsCache.set(tripId, { ts: Date.now(), stops });
    if (tripStopsCache.size > 500) {
      const oldestKey = tripStopsCache.keys().next().value;
      tripStopsCache.delete(oldestKey);
    }
    return stops;
  } catch {
    return null;
  }
}

function hasVehiclePassedStop(stops, boardStopId, vData) {
  if (!Array.isArray(stops) || !vData) return false;
  const boardGroupId = String(boardStopId || '').replace(/S\d+$/i, '');
  const boardIdx = stops.findIndex(
    (s) => s.id === boardStopId || (boardGroupId && s.groupId === boardGroupId)
  );
  if (boardIdx === -1) return false;

  const lastCisGroup = vData.lastStopID_CIS ? `Z${vData.lastStopID_CIS}` : null;
  const lastNameLower = vData.lastStopName ? String(vData.lastStopName).trim().toLowerCase() : null;

  const vehIdx = stops.findIndex(
    (s) =>
      (lastCisGroup && s.groupId === lastCisGroup) ||
      (lastNameLower && s.name && s.name.trim().toLowerCase() === lastNameLower)
  );
  if (vehIdx === -1) return false;

  return vehIdx > boardIdx;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/**
 * Calls the DPO Next.js server proxy endpoint.
 */
function callDpoServer(endpoint, apiMethod = 'GET', data = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      endpoint,
      apiMethod,
      data,
      host: null,
    });

    const url = new URL(DPO_API_URL);
    const req = https.request(
      {
        hostname: url.hostname,
        port: 443,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'User-Agent': 'DPO-Epaper-Local/1.0',
        },
        timeout: 15000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const parsed = JSON.parse(raw);
            resolve({ statusCode: res.statusCode || 200, body: parsed });
          } catch (err) {
            reject(new Error(`Invalid JSON from DPO API (${res.statusCode}): ${raw.slice(0, 200)}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('DPO API request timed out'));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function geocodeAddress(query) {
  return new Promise((resolve, reject) => {
    const q = String(query || '').trim();
    if (q.length < 3) {
      resolve([]);
      return;
    }
    const searchQuery = /ostrava/i.test(q) ? q : `${q}, Ostrava`;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=cz&limit=6&addressdetails=1&q=${encodeURIComponent(searchQuery)}`;

    https.get(
      url,
      {
        headers: {
          'User-Agent': 'DPO-Epaper-Local/1.0 (local-dashboard)',
          'Accept-Language': 'cs,en',
        },
        timeout: 10000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            const items = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const mapped = Array.isArray(items)
              ? items.map((item) => ({
                  displayName: item.display_name,
                  lat: Number(item.lat),
                  lon: Number(item.lon),
                }))
              : [];
            resolve(mapped);
          } catch (err) {
            reject(err);
          }
        });
      }
    ).on('error', reject);
  });
}

function sendJson(res, statusCode, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function serveStaticFile(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const safePath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      // SPA fallback pro routy typu /karolina/platform_2
      if (err.code === 'ENOENT' && !path.extname(cleanPath)) {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (idxErr, idxContent) => {
          if (idxErr) {
            res.writeHead(500);
            res.end('Internal server error');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(idxContent);
        });
        return;
      }
      res.writeHead(err.code === 'ENOENT' ? 404 : 500);
      res.end(err.code === 'ENOENT' ? 'Not found' : 'Internal server error');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // Direct proxy for stop search (navi/place) or custom calls
  if (req.method === 'POST' && reqUrl.pathname === '/api/server') {
    try {
      const rawBody = await readRequestBody(req);
      const parsed = JSON.parse(rawBody || '{}');
      const result = await callDpoServer(parsed.endpoint, parsed.apiMethod || 'GET', parsed.data || {});
      sendJson(res, result.statusCode, result.body);
    } catch (err) {
      sendJson(res, 502, { status: 'error', err_msg: err.message, data: null });
    }
    return;
  }

  // Enriched e-paper board endpoint: merges epaper departures with vehicle EČV from transport/vehicle/list
  if (req.method === 'GET' && reqUrl.pathname === '/api/board') {
    const stopId = reqUrl.searchParams.get('stopId');
    const locale = reqUrl.searchParams.get('locale') || 'cs';
    const departuresCount = reqUrl.searchParams.get('limit') || '16';

    if (!stopId) {
      sendJson(res, 400, { status: 'error', err_msg: 'Missing stopId parameter' });
      return;
    }

    try {
      const encodedStop = encodeURIComponent(stopId);
      const epaperEndpoint = `epaper/stop/${encodedStop}/virtualContent?numberOfDepartures=${encodeURIComponent(departuresCount)}&cisStopID=${encodedStop}&locale=${encodeURIComponent(locale)}`;
      const vehiclesEndpoint = 'transport/vehicle/list?page=dashboard&withTripId=1&vehicleStates=ride';

      const [epaperRes, vehiclesRes] = await Promise.all([
        callDpoServer(epaperEndpoint),
        callDpoServer(vehiclesEndpoint).catch(() => null),
      ]);

      const epaperData = epaperRes.body?.data || {};
      const vehiclesList = Array.isArray(vehiclesRes?.body?.data) ? vehiclesRes.body.data : [];

      // Index active vehicles by tripID
      const vehicleByTrip = new Map();
      for (const v of vehiclesList) {
        const tripID = v?.data?.tripID;
        if (tripID) {
          vehicleByTrip.set(String(tripID), v);
        }
      }

      const departures = Array.isArray(epaperData.departures) ? epaperData.departures : [];
      const nowSec = Math.floor(Date.now() / 1000);

      // U spojů blízko odjezdu ověříme trasu, zda už vozidlo vybranou zastávku neprojelo
      const tripChecks = await Promise.all(
        departures.map(async (dep) => {
          const matchedVehicle = dep.tripId ? vehicleByTrip.get(String(dep.tripId)) : null;
          const vData = matchedVehicle?.data || null;
          const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;

          let passed = false;
          if (vData && targetTs && targetTs - nowSec <= 240 && (vData.lastStopID_CIS || vData.lastStopName)) {
            const stops = await getTripStopSequence(String(dep.tripId));
            passed = hasVehiclePassedStop(stops, stopId, vData);
          }

          return { dep, matchedVehicle, vData, passed };
        })
      );

      const enrichedDepartures = tripChecks
        .filter((item) => !item.passed)
        .map(({ dep, matchedVehicle, vData }) => {
          const vModel = matchedVehicle?.model || null;

        // Prefer epaper occupancy, fall back to vehicle occupancy if epaper doesn't have it
        const occData = dep.occupancyData || vData?.occupancy || null;
        const insideCount =
          dep.occupancyInside ?? occData?.inside ?? null;
        const occPercentage =
          dep.occupancyPercentage ?? occData?.percentage ?? null;
        const occLevel =
          dep.occupancyLevel ?? occData?.level ?? null;

        return {
          ...dep,
          vehicleNumber: vData?.vehicleNumber ?? null,
          vehicleModel: vModel?.name ?? matchedVehicle?.transportData?.model ?? null,
          vehicleType: vData?.vehicleType ?? null,
          vehicleDelay: vData?.delay ?? null,
          vehicleLastStopName: vData?.lastStopName ?? null,
          vehicleLat: matchedVehicle?.config?.map?.position?.lat ?? null,
          vehicleLng: matchedVehicle?.config?.map?.position?.lng ?? null,
          occupancyInside: insideCount,
          occupancyPercentage: occPercentage,
          occupancyLevel: occLevel,
          occupancyData: occData,
        };
      });

      sendJson(res, 200, {
        status: 'ok',
        data: {
          ...epaperData,
          departures: enrichedDepartures,
          fetchedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      sendJson(res, 502, { status: 'error', err_msg: err.message, data: null });
    }
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/place') {
    const name = reqUrl.searchParams.get('name') || '';
    try {
      const endpoint = `navi/place?name=${encodeURIComponent(name)}&group=1&limit=25&stopsOnly=true&minimalNameLength=2`;
      const result = await callDpoServer(endpoint, 'GET', {});
      sendJson(res, result.statusCode, result.body);
    } catch (err) {
      sendJson(res, 502, { status: 'error', err_msg: err.message, data: null });
    }
    return;
  }

  if (req.method === 'GET' && reqUrl.pathname === '/api/geocode') {
    const q = reqUrl.searchParams.get('q') || '';
    try {
      const results = await geocodeAddress(q);
      sendJson(res, 200, { status: 'ok', results });
    } catch (err) {
      sendJson(res, 502, { status: 'error', err_msg: err.message, results: [] });
    }
    return;
  }

  if (req.method === 'GET') {
    serveStaticFile(reqUrl.pathname, res);
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

server.listen(PORT, () => {
  console.log(`DPO E-paper server běží na http://localhost:${PORT}`);
});
