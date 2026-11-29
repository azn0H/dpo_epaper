export interface GeoPosition {
  lat: number;
  lon?: number;
  lng?: number;
}

export interface StopGroup {
  groupId: string;
  id?: string;
  name: string;
  groupItems?: string[];
  routes?: string[];
  lat?: number;
  lon?: number;
  groupHeadsigns?: Record<string, string[]>;
}

export interface DepartureItem {
  tripId: string;
  shortName: string;
  mode: string;
  headsign: string;
  scheduledDeparture?: number;
  realtimeDeparture?: number;
  wheelchairAccessible?: number;
  airCondition?: boolean;
  occupancyLevel?: number | null;
  occupancyInside?: number | null;
  occupancyPercentage?: number | null;
  vehicleNumber?: number | null;
  vehicleModel?: string | null;
  vehicleDelay?: number | null;
  vehicleLastStopName?: string | null;
  vehicleLat?: number | null;
  vehicleLng?: number | null;
}

export interface BoardData {
  stop?: {
    id?: string;
    name?: string;
    isDPO?: boolean;
    geoPosition?: GeoPosition;
    features?: {
      wifi?: boolean;
      camera?: boolean;
      requestStop?: boolean;
    };
  };
  departures?: DepartureItem[];
  restrictions?: Array<{ title?: string; description?: string; text?: string }>;
}

export interface UserAddress {
  label: string;
  lat: number;
  lon: number;
}

export interface WalkInfo {
  meters: number;
  seconds: number;
}

export interface GeocodeResult {
  displayName: string;
  lat: number;
  lon: number;
}

declare global {
  interface Window {
    AndroidBridge?: {
      requestLocation?: () => string;
      scheduleAlert?: (
        stopName: string,
        shortName: string,
        vehicleNumber: string,
        headsign: string,
        targetTimestampSec: number,
        walkSeconds: number
      ) => string;
    };
    onNativeLocation?: (lat: number, lon: number) => void;
    onNativeLocationError?: (msg: string) => void;
  }
}
