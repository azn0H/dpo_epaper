import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlPanel } from './components/ControlPanel';
import { EpaperBoard } from './components/EpaperBoard';
import { BoardData, DepartureItem, GeocodeResult, StopGroup, UserAddress } from './types';
import {
  buildStopUrl,
  computeWalkInfo,
  extractPlatformNumber,
  isDepartureExpired,
  parseStopUrl,
  slugifyStopName,
} from './utils/geo';

const STORAGE_KEY = 'dpo_epaper_selected_stop_v1';
const ADDRESS_STORAGE_KEY = 'dpo_epaper_user_address_v1';
const BOARD_CACHE_KEY = 'dpo_epaper_board_cache_v1';
const REFRESH_INTERVAL_MS = 10000;

function readInitialStop(): { stopId: string; group: StopGroup | null } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved?.stopId) {
      return { stopId: saved.stopId, group: saved.group || null };
    }
  } catch {
    // ignore
  }
  return { stopId: 'Z59578S2', group: null };
}

function readBoardCache(): Record<string, BoardData> {
  try {
    const parsed = JSON.parse(localStorage.getItem(BOARD_CACHE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  const initialStop = useMemo(() => readInitialStop(), []);
  const boardCacheRef = useRef<Record<string, BoardData>>(readBoardCache());

  const [selectedStopId, setSelectedStopId] = useState(initialStop.stopId);
  const [selectedGroup, setSelectedGroup] = useState<StopGroup | null>(initialStop.group);
  const [boardData, setBoardData] = useState<BoardData | null>(
    () => boardCacheRef.current[initialStop.stopId] || null
  );
  const [isLoadingBoard, setIsLoadingBoard] = useState(
    () => !boardCacheRef.current[initialStop.stopId]
  );
  const [syncStatus, setSyncStatus] = useState(() =>
    boardCacheRef.current[initialStop.stopId] ? 'Aktualizuji…' : 'Načítám…'
  );
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [userAddress, setUserAddress] = useState<UserAddress | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ADDRESS_STORAGE_KEY) || 'null');
      return saved?.lat && saved?.lon ? saved : null;
    } catch {
      return null;
    }
  });

  const activeStopIdRef = useRef(selectedStopId);
  activeStopIdRef.current = selectedStopId;

  const searchStops = useCallback(async (term: string): Promise<StopGroup[]> => {
    const res = await fetch(`/api/place?name=${encodeURIComponent(term)}`);
    const json = await res.json();
    return json?.data?.stops || [];
  }, []);

  const geocodeAddress = useCallback(async (term: string): Promise<GeocodeResult[]> => {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(term)}`);
    const json = await res.json();
    return Array.isArray(json.results) ? json.results : [];
  }, []);

  const saveBoardToCache = useCallback((stopId: string, data: BoardData) => {
    const next = { ...boardCacheRef.current, [stopId]: data };
    const keys = Object.keys(next);
    if (keys.length > 15) {
      delete next[keys[0]];
    }
    boardCacheRef.current = next;
    try {
      localStorage.setItem(BOARD_CACHE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const fetchBoard = useCallback(
    async (stopId: string, silent = false) => {
      if (!silent) {
        setSyncStatus('Aktualizuji…');
      }
      try {
        const res = await fetch(`/api/board?stopId=${encodeURIComponent(stopId)}&locale=cs`);
        const json = await res.json();
        if (!res.ok || json.status !== 'ok') {
          throw new Error(json.err_msg || 'Chyba načítání');
        }
        saveBoardToCache(stopId, json.data);
        if (activeStopIdRef.current === stopId) {
          setBoardData(json.data);
          setIsLoadingBoard(false);
          setSyncStatus(`Aktualizováno ${new Date().toLocaleTimeString('cs-CZ')}`);
        }
      } catch (err) {
        if (activeStopIdRef.current === stopId) {
          setIsLoadingBoard(false);
          setSyncStatus(`Chyba: ${err instanceof Error ? err.message : 'Síť'}`);
        }
      }
    },
    [saveBoardToCache]
  );

  // Přednačtení ostatních stanovišť ve skupině na pozadí
  const prefetchGroupPlatforms = useCallback(
    (group: StopGroup | null, currentStopId: string) => {
      const items = group?.groupItems || [];
      items
        .filter((id) => id !== currentStopId && !boardCacheRef.current[id])
        .slice(0, 5)
        .forEach((id) => {
          fetchBoard(id, true);
        });
    },
    [fetchBoard]
  );

  const setActiveStop = useCallback(
    (stopId: string, group: StopGroup | null = null, updateHistory = true) => {
      setSelectedStopId(stopId);
      setSelectedGroup(group);
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ stopId, group }));

      const cached = boardCacheRef.current[stopId];
      if (cached) {
        setBoardData(cached);
        setIsLoadingBoard(false);
      } else {
        setIsLoadingBoard(true);
      }

      if (updateHistory && group?.name) {
        const nextUrl = buildStopUrl(group.name, stopId);
        if (window.location.pathname !== nextUrl) {
          window.history.pushState({ stopId, group }, '', nextUrl);
        }
      }
      fetchBoard(stopId);
      prefetchGroupPlatforms(group, stopId);
    },
    [fetchBoard, prefetchGroupPlatforms]
  );

  const selectStopBySearch = useCallback(
    async (
      name: string,
      preferredStopId: string | null = null,
      preferredPlatformNum: string | null = null,
      updateHistory = true
    ) => {
      try {
        const stops = await searchStops(name);
        const targetSlug = slugifyStopName(name);
        const match =
          stops.find((s) => (preferredStopId ? s.groupItems?.includes(preferredStopId) : false)) ||
          stops.find((s) => slugifyStopName(s.name) === targetSlug) ||
          stops[0];

        if (match) {
          let targetStopId = preferredStopId;
          if (!targetStopId && preferredPlatformNum && Array.isArray(match.groupItems)) {
            targetStopId =
              match.groupItems.find(
                (id) => extractPlatformNumber(id) === String(preferredPlatformNum)
              ) || null;
          }
          targetStopId = targetStopId || match.groupItems?.[0] || match.id || match.groupId;
          setActiveStop(targetStopId, match, updateHistory);
        } else if (preferredStopId) {
          setActiveStop(preferredStopId, null, updateHistory);
        }
      } catch {
        if (preferredStopId) {
          setActiveStop(preferredStopId, null, updateHistory);
        }
      }
    },
    [searchStops, setActiveStop]
  );

  // Inicializace z URL nebo okamžité obnovení z cache + dotaz na čerstvá data
  useEffect(() => {
    const onPopState = () => {
      const route = parseStopUrl(window.location.pathname);
      if (route?.stopSlug) {
        selectStopBySearch(route.stopSlug.replace(/-/g, ' '), null, route.platformNum, false);
      }
    };
    window.addEventListener('popstate', onPopState);

    const route = parseStopUrl(window.location.pathname);
    if (route?.stopSlug) {
      const currentSlug = slugifyStopName(initialStop.group?.name);
      const currentPlat = extractPlatformNumber(initialStop.stopId);
      // Pokud URL odpovídá již načtené cache, jen tiše aktualizujeme data bez skoku
      if (
        currentSlug === route.stopSlug &&
        (!route.platformNum || route.platformNum === currentPlat)
      ) {
        fetchBoard(initialStop.stopId);
        prefetchGroupPlatforms(initialStop.group, initialStop.stopId);
      } else {
        selectStopBySearch(route.stopSlug.replace(/-/g, ' '), null, route.platformNum, false);
      }
    } else if (initialStop.group) {
      setActiveStop(initialStop.stopId, initialStop.group, true);
    } else {
      selectStopBySearch('Karolina', initialStop.stopId, null, true);
    }

    return () => window.removeEventListener('popstate', onPopState);
  }, [fetchBoard, initialStop, prefetchGroupPlatforms, selectStopBySearch, setActiveStop]);

  // 1s tik hodin + 10s refresh dat
  useEffect(() => {
    const secTimer = setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 1000);
    const pollTimer = setInterval(() => {
      fetchBoard(selectedStopId, true);
    }, REFRESH_INTERVAL_MS);

    return () => {
      clearInterval(secTimer);
      clearInterval(pollTimer);
    };
  }, [fetchBoard, selectedStopId]);

  const activeDepartures = useMemo(() => {
    const raw = Array.isArray(boardData?.departures) ? boardData.departures : [];
    return raw.filter((d) => !isDepartureExpired(d, nowSec));
  }, [boardData, nowSec]);

  const walkInfo = useMemo(() => {
    const stopGeo =
      boardData?.stop?.geoPosition ||
      (selectedGroup?.lat && selectedGroup?.lon
        ? { lat: selectedGroup.lat, lon: selectedGroup.lon }
        : null);
    return computeWalkInfo(userAddress, stopGeo);
  }, [userAddress, boardData?.stop?.geoPosition, selectedGroup]);

  const handleSelectAddress = useCallback((addr: UserAddress) => {
    setUserAddress(addr);
    localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(addr));
  }, []);

  const handleClearAddress = useCallback(() => {
    setUserAddress(null);
    localStorage.removeItem(ADDRESS_STORAGE_KEY);
  }, []);

  useEffect(() => {
    window.onNativeLocation = (lat: number, lon: number) => {
      handleSelectAddress({
        label: 'Moje aktuální poloha (GPS)',
        lat: Number(lat),
        lon: Number(lon),
      });
      setSyncStatus('GPS poloha načtena');
    };
    window.onNativeLocationError = (msg: string) => {
      setSyncStatus(msg || 'Polohu se nepodařilo zjistit');
    };
    return () => {
      delete window.onNativeLocation;
      delete window.onNativeLocationError;
    };
  }, [handleSelectAddress]);

  const handleLocateGps = useCallback(() => {
    setSyncStatus('Zjišťuji GPS…');
    if (window.AndroidBridge?.requestLocation) {
      window.AndroidBridge.requestLocation();
      return;
    }

    if (!navigator.geolocation) {
      setSyncStatus('GPS není v prohlížeči podporována');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleSelectAddress({
          label: 'Moje aktuální poloha (GPS)',
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
        setSyncStatus('GPS poloha načtena');
      },
      (err) => {
        if (err.code === 1) {
          setSyncStatus('Poloha je v prohlížeči zakázána — povol ji u ikony zámku.');
        } else {
          setSyncStatus(`GPS chyba: ${err.message || 'zapněte polohu'}`);
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [handleSelectAddress]);

  const handleRowClick = useCallback(
    (dep: DepartureItem) => {
      if (!window.AndroidBridge?.scheduleAlert) return;
      const targetTs = dep.realtimeDeparture || dep.scheduledDeparture || 0;
      const walkSec = walkInfo?.seconds || 300;
      const msg = window.AndroidBridge.scheduleAlert(
        boardData?.stop?.name || selectedStopId,
        String(dep.shortName || ''),
        dep.vehicleNumber ? String(dep.vehicleNumber) : '',
        String(dep.headsign || ''),
        Number(targetTs),
        Number(walkSec)
      );
      if (msg) setSyncStatus(msg);
    },
    [boardData?.stop?.name, selectedStopId, walkInfo?.seconds]
  );

  return (
    <div className="app-shell">
      <ControlPanel
        selectedStopId={selectedStopId}
        selectedGroup={selectedGroup}
        userAddress={userAddress}
        walkInfo={walkInfo}
        syncStatus={syncStatus}
        onSelectStopGroup={(group, explicitStopId) => {
          const targetId = explicitStopId || group.groupItems?.[0] || group.id || group.groupId;
          setActiveStop(targetId, group);
        }}
        onSelectAddress={handleSelectAddress}
        onClearAddress={handleClearAddress}
        onLocateGps={handleLocateGps}
        searchStops={searchStops}
        geocodeAddress={geocodeAddress}
      />

      <EpaperBoard
        boardData={boardData}
        selectedStopId={selectedStopId}
        selectedGroup={selectedGroup}
        departures={activeDepartures}
        isLoading={isLoadingBoard}
        nowSec={nowSec}
        walkInfo={walkInfo}
        onRowClick={window.AndroidBridge ? handleRowClick : undefined}
      />
    </div>
  );
}
