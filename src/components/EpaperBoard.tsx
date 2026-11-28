import React from 'react';
import { IconBolt, IconCheck, IconX } from '@tabler/icons-react';
import { BoardData, DepartureItem, StopGroup, WalkInfo } from '../types';
import { extractPlatformNumber, formatDistance, haversineMeters } from '../utils/geo';
import {
  AirConditionIcon,
  CameraHeaderIcon,
  DpoLogoSvg,
  ModeIcon,
  NoSmokingHeaderIcon,
  NowStarsSvg,
  OccupancySvg,
  RequestStopHeaderIcon,
  WheelchairIcon,
  WifiHeaderIcon,
} from './DpoIcons';

const MODE_LABELS: Record<string, string> = {
  TRAM: 'TRAM',
  BUS: 'BUS',
  TROLLEYBUS: 'TROL',
  TROLL: 'TROL',
  RAIL: 'VLAK',
  FERRY: 'LOĎ',
};

interface EpaperBoardProps {
  boardData: BoardData | null;
  selectedStopId: string;
  selectedGroup: StopGroup | null;
  departures: DepartureItem[];
  isLoading?: boolean;
  nowSec: number;
  walkInfo: WalkInfo | null;
  onRowClick?: (dep: DepartureItem) => void;
}

function formatClock(nowSec: number): string {
  const d = new Date(nowSec * 1000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatDeparture(dep: DepartureItem, nowSec: number) {
  const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;
  if (!targetTs) {
    return { isNow: false, mainText: '—', unit: '', exactTime: '' };
  }

  const diffSec = targetTs - nowSec;
  const d = new Date(targetTs * 1000);
  const exactTime = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

  if (diffSec <= 0) {
    return { isNow: true, mainText: '', unit: '', exactTime };
  }
  if (diffSec < 60) {
    return { isNow: false, mainText: String(diffSec), unit: 's', exactTime };
  }
  const mins = Math.floor(diffSec / 60);
  const secs = String(diffSec % 60).padStart(2, '0');
  if (mins >= 60) {
    return { isNow: false, mainText: `> ${Math.floor(mins / 60)}`, unit: 'h', exactTime };
  }
  return { isNow: false, mainText: `${mins}m ${secs}`, unit: 's', exactTime, mins, secs };
}

export function EpaperBoard({
  boardData,
  selectedStopId,
  selectedGroup,
  departures,
  isLoading = false,
  nowSec,
  walkInfo,
  onRowClick,
}: EpaperBoardProps) {
  const stop = boardData?.stop;
  const platNum = extractPlatformNumber(stop?.id || selectedStopId);
  const features = stop?.features || {};
  const maxRouteLen = Math.min(
    4,
    Math.max(1, ...departures.map((d) => String(d.shortName || '').length))
  );
  const hasWheelchair = departures.some((d) => d.wheelchairAccessible === 1);
  const hasAc = departures.some((d) => d.airCondition === true);

  return (
    <main className="epaper-frame" aria-live="polite">
      <section className="epaper-board">
        {/* Tmavá hlavička e-paperu */}
        <div className="epaper-header">
          <div className="header-left">
            {stop?.isDPO !== false && (
              <div className="dpo-logo" title="Dopravní podnik Ostrava a.s.">
                <DpoLogoSvg />
              </div>
            )}
            <div className="stop-info">
              <div className="stop-name">
                {stop?.name || selectedGroup?.name || selectedStopId}
              </div>
              <div className="stop-platform">
                {platNum ? (
                  <>
                    <span>Stanoviště č. {platNum}</span>
                    <span className="stop-platform-en"> / Platform no. {platNum}</span>
                  </>
                ) : (
                  stop?.id || ''
                )}
              </div>
            </div>
          </div>

          <div className="header-right">
            <div className="header-icons">
              {features.wifi !== false && (
                <span className="header-icon">
                  <WifiHeaderIcon />
                </span>
              )}
              {features.camera !== false && (
                <span className="header-icon">
                  <CameraHeaderIcon />
                </span>
              )}
              <span className="header-icon">
                <NoSmokingHeaderIcon />
              </span>
              {features.requestStop && (
                <span className="header-icon">
                  <RequestStopHeaderIcon />
                </span>
              )}
            </div>
            <div className="clock">{formatClock(nowSec)}</div>
          </div>
        </div>

        {/* Tabulka odjezdů */}
        <div className="table-scroll">
          <div
            className={`table-inner ${hasWheelchair ? 'has-wheelchair' : ''} ${hasAc ? 'has-ac' : ''}`}
            data-route-len={String(maxRouteLen)}
          >
            <div className="column-labels">
              <div className="col-label col-left">
                <span className="col-label-main col-mhd">MHD</span>
              </div>
              <div className="col-label">
                <span className="col-label-main">Linka</span>
                <span className="col-label-sub">/ Line</span>
              </div>
              <div className="col-label">
                <span className="col-label-main">EČV</span>
                <span className="col-label-sub">/ Vehicle</span>
              </div>
              <div className="col-label col-left">
                <span className="col-label-main">Směr</span>
                <span className="col-label-sub">/ Direction</span>
              </div>
              <div className="col-label">
                <span className="col-label-main">Obsazenost</span>
                <span className="col-label-sub">/ Occupancy</span>
              </div>
              <div className="col-label col-minutes-hdr">
                <span className="col-label-main">Odjezdy</span>
                <span className="col-label-sub">/ Departures</span>
              </div>
            </div>

            <div className="departures-list">
              {departures.length === 0 ? (
                isLoading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="departure-row skeleton-row" aria-hidden="true">
                      <div className="skeleton-box" style={{ width: 42, height: 26 }} />
                      <div className="skeleton-box" style={{ width: 32, height: 30, marginLeft: 'auto' }} />
                      <div className="skeleton-box" style={{ width: 52, height: 22, marginLeft: 'auto' }} />
                      <div className="skeleton-box" style={{ width: '55%', height: 24 }} />
                      <div className="skeleton-box" style={{ width: 70, height: 26, marginLeft: 'auto' }} />
                      <div className="skeleton-box" style={{ width: 92, height: 30, marginLeft: 'auto' }} />
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    Pro toto stanoviště nejsou momentálně žádné odjezdy.
                  </div>
                )
              ) : (
                departures.map((dep, idx) => {
                  const modeKey = String(dep.mode || 'BUS').toUpperCase();
                  const modeTag = MODE_LABELS[modeKey] || modeKey;
                  const timeInfo = formatDeparture(dep, nowSec);
                  const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;

                  let catchBadge: React.ReactNode = null;
                  if (walkInfo && targetTs) {
                    const marginSec = targetTs - nowSec - walkInfo.seconds;
                    if (marginSec >= 90) {
                      const reserveMin = Math.floor(marginSec / 60);
                      catchBadge = (
                        <span className="catch-badge catch-yes" title={`Rezerva ~${reserveMin} min`}>
                          <IconCheck size={11} stroke={3} />
                          Stihneš (+{reserveMin}m)
                        </span>
                      );
                    } else if (marginSec >= 0) {
                      catchBadge = (
                        <span className="catch-badge catch-tight" title={`Rezerva jen ${marginSec} s`}>
                          <IconBolt size={11} stroke={2.5} />
                          Tak tak (+{marginSec}s)
                        </span>
                      );
                    } else {
                      const missMin = Math.ceil(Math.abs(marginSec) / 60);
                      catchBadge = (
                        <span className="catch-badge catch-no" title={`Chybí ~${missMin} min`}>
                          <IconX size={11} stroke={2.5} />
                          Nestihneš
                        </span>
                      );
                    }
                  }

                  let distPart = '';
                  const stopGeo = stop?.geoPosition;
                  if (dep.vehicleLat && dep.vehicleLng && stopGeo?.lat && (stopGeo.lon ?? stopGeo.lng)) {
                    const distM = haversineMeters(
                      dep.vehicleLat,
                      dep.vehicleLng,
                      stopGeo.lat,
                      (stopGeo.lon ?? stopGeo.lng)!
                    );
                    distPart = ` · ${formatDistance(distM)}`;
                  }
                  const delayPart =
                    typeof dep.vehicleDelay === 'number' && dep.vehicleDelay >= 60
                      ? ` (+${Math.round(dep.vehicleDelay / 60)} min)`
                      : '';

                  return (
                    <div
                      key={`${dep.tripId}_${targetTs}_${idx}`}
                      className="departure-row"
                      style={onRowClick ? { cursor: 'pointer' } : undefined}
                      onClick={() => onRowClick?.(dep)}
                    >
                      <div className="mhd-cell">
                        <div className="mode-badge" title={`Typ linky: ${modeKey}`}>
                          <ModeIcon mode={modeKey} />
                          <span className="mode-type-tag">{modeTag}</span>
                        </div>
                        {dep.wheelchairAccessible === 1 && <WheelchairIcon />}
                        {dep.airCondition === true && <AirConditionIcon />}
                      </div>

                      <div className="route-num">{dep.shortName}</div>

                      <div className="ecv-cell">
                        <span className={`ecv-num ${dep.vehicleNumber ? '' : 'ecv-missing'}`}>
                          {dep.vehicleNumber ?? '—'}
                        </span>
                        {dep.vehicleModel && (
                          <span className="ecv-model" title={dep.vehicleModel}>
                            {dep.vehicleModel}
                          </span>
                        )}
                      </div>

                      <div className="headsign-cell">
                        <div className="headsign" title={dep.headsign}>
                          {dep.headsign}
                        </div>
                        {dep.vehicleLastStopName && (
                          <div className="vehicle-location">
                            Teď: {dep.vehicleLastStopName}
                            {distPart}
                            {delayPart}
                          </div>
                        )}
                      </div>

                      <div className="occupancy-cell">
                        {dep.occupancyLevel !== null && dep.occupancyLevel !== undefined ? (
                          <>
                            <OccupancySvg level={dep.occupancyLevel} />
                            <div className="occupancy-stats">
                              <span className="occupancy-people">
                                {dep.occupancyInside !== null && dep.occupancyInside !== undefined
                                  ? `${dep.occupancyInside} lidí`
                                  : '—'}
                              </span>
                              {dep.occupancyPercentage !== null &&
                                dep.occupancyPercentage !== undefined && (
                                  <span className="occupancy-pct">{dep.occupancyPercentage} %</span>
                                )}
                            </div>
                          </>
                        ) : (
                          <span className="occupancy-na">—</span>
                        )}
                      </div>

                      <div className="minutes-cell">
                        <div className="minutes-main">
                          {timeInfo.isNow ? (
                            <NowStarsSvg />
                          ) : timeInfo.mins !== undefined ? (
                            <>
                              {timeInfo.mins}
                              <span className="minutes-unit">m</span>&nbsp;{timeInfo.secs}
                              <span className="minutes-unit">s</span>
                            </>
                          ) : (
                            <>
                              {timeInfo.mainText}
                              {timeInfo.unit && (
                                <span className="minutes-unit">{timeInfo.unit}</span>
                              )}
                            </>
                          )}
                        </div>
                        {timeInfo.exactTime && (
                          <div className="exact-time">{timeInfo.exactTime}</div>
                        )}
                        {catchBadge}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {Array.isArray(boardData?.restrictions) && boardData.restrictions.length > 0 && (
          <div className="restrictions-section">
            {boardData.restrictions.map((r, i) => (
              <div key={i}>
                <strong>{r.title || 'Upozornění'}:</strong> {r.description || r.text || ''}
              </div>
            ))}
          </div>
        )}

        <footer className="epaper-footer">
          <span>Neoficiální prezentace · Není oficiální aplikací Dopravního podniku Ostrava a.s.</span>
          <span>Data: dashboard.dpo.cz &amp; OpenStreetMap</span>
        </footer>
      </section>
    </main>
  );
}
