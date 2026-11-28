import React, { useEffect, useRef, useState } from 'react';
import { ActionIcon, Box, Button, Group, Paper, Stack, Text, TextInput } from '@mantine/core';
import { IconCurrentLocation, IconHome, IconSearch, IconX } from '@tabler/icons-react';
import { GeocodeResult, StopGroup, UserAddress, WalkInfo } from '../types';
import { extractPlatformNumber, formatDistance } from '../utils/geo';

interface ControlPanelProps {
  selectedStopId: string;
  selectedGroup: StopGroup | null;
  userAddress: UserAddress | null;
  walkInfo: WalkInfo | null;
  syncStatus: string;
  onSelectStopGroup: (group: StopGroup, stopId?: string) => void;
  onSelectAddress: (addr: UserAddress) => void;
  onClearAddress: () => void;
  onLocateGps: () => void;
  searchStops: (term: string) => Promise<StopGroup[]>;
  geocodeAddress: (term: string) => Promise<GeocodeResult[]>;
}

const EPAPER_INPUT_STYLES = {
  input: {
    backgroundColor: '#eaeaea',
    borderColor: '#353535',
    borderWidth: '1.5px',
    borderRadius: '2px',
    color: '#353535',
    fontWeight: 500,
  },
};

export function ControlPanel({
  selectedStopId,
  selectedGroup,
  userAddress,
  walkInfo,
  syncStatus,
  onSelectStopGroup,
  onSelectAddress,
  onClearAddress,
  onLocateGps,
  searchStops,
  geocodeAddress,
}: ControlPanelProps) {
  const [stopQuery, setStopQuery] = useState('');
  const [stopResults, setStopResults] = useState<StopGroup[]>([]);
  const [showStopDropdown, setShowStopDropdown] = useState(false);

  const [addrQuery, setAddrQuery] = useState(userAddress?.label || '');
  const [addrResults, setAddrResults] = useState<GeocodeResult[]>([]);
  const [showAddrDropdown, setShowAddrDropdown] = useState(false);

  const stopBoxRef = useRef<HTMLDivElement>(null);
  const addrBoxRef = useRef<HTMLDivElement>(null);
  const skipStopSearchRef = useRef(false);

  useEffect(() => {
    setAddrQuery(userAddress?.label || '');
  }, [userAddress]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (stopBoxRef.current && !stopBoxRef.current.contains(e.target as Node)) {
        setShowStopDropdown(false);
      }
      if (addrBoxRef.current && !addrBoxRef.current.contains(e.target as Node)) {
        setShowAddrDropdown(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    if (skipStopSearchRef.current) {
      skipStopSearchRef.current = false;
      return;
    }
    const term = stopQuery.trim();
    if (term.length < 2) {
      setStopResults([]);
      setShowStopDropdown(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const stops = await searchStops(term);
        setStopResults(stops);
        setShowStopDropdown(true);
      } catch {
        setShowStopDropdown(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [stopQuery, searchStops]);

  useEffect(() => {
    const term = addrQuery.trim();
    if (term.length < 3 || term === userAddress?.label) {
      setAddrResults([]);
      setShowAddrDropdown(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const items = await geocodeAddress(term);
        setAddrResults(items);
        setShowAddrDropdown(true);
      } catch {
        setShowAddrDropdown(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [addrQuery, userAddress?.label, geocodeAddress]);

  const sortedPlatforms = [...(selectedGroup?.groupItems || [])].sort((a, b) => {
    const na = Number(extractPlatformNumber(a) || 0);
    const nb = Number(extractPlatformNumber(b) || 0);
    return na - nb;
  });

  const walkLabel = userAddress && walkInfo
    ? `Chůze na zastávku: ~${Math.ceil(walkInfo.seconds / 60)} min (${formatDistance(walkInfo.meters)})`
    : null;

  return (
    <Paper
      w="100%"
      maw={1020}
      radius={2}
      withBorder
      style={{
        backgroundColor: '#e4e4e4',
        borderColor: '#353535',
        borderWidth: 2,
        color: '#353535',
        overflow: 'visible',
      }}
    >
      <Stack gap={0}>
        {/* Řádek 1: Hledání zastávky + čas aktualizace */}
        <Group p="sm" gap="sm" wrap="wrap" justify="space-between">
          <Box ref={stopBoxRef} style={{ position: 'relative', flex: '1 1 280px', minWidth: 210 }}>
            <TextInput
              value={stopQuery}
              onChange={(e) => setStopQuery(e.currentTarget.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && stopQuery.trim().length >= 2) {
                  e.preventDefault();
                  setShowStopDropdown(false);
                  const stops = await searchStops(stopQuery.trim());
                  if (stops[0]) {
                    skipStopSearchRef.current = true;
                    setStopQuery(stops[0].name);
                    onSelectStopGroup(stops[0]);
                  }
                }
              }}
              placeholder="Hledat zastávku (např. Karolina, ÚAN, Poruba…)"
              leftSection={<IconSearch size={16} color="#353535" />}
              styles={EPAPER_INPUT_STYLES}
            />
            {showStopDropdown && (
              <div className="dropdown-list" role="listbox">
                {stopResults.length === 0 ? (
                  <div className="dropdown-item">Žádná zastávka nenalezena</div>
                ) : (
                  stopResults.map((stop) => (
                    <button
                      key={stop.groupId}
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        skipStopSearchRef.current = true;
                        setStopQuery(stop.name);
                        setShowStopDropdown(false);
                        onSelectStopGroup(stop);
                      }}
                    >
                      <span>{stop.name}</span>
                      <span style={{ fontSize: 12, color: '#555555' }}>
                        {(stop.routes || []).join(', ')}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </Box>

          <Text
            size="xs"
            fw={600}
            c="#555555"
            style={{
              fontVariantNumeric: 'tabular-nums',
              minWidth: 148,
              marginLeft: 'auto',
              textAlign: 'right',
              whiteSpace: 'nowrap',
            }}
          >
            {syncStatus}
          </Text>
        </Group>

        {/* Řádek 2: Zvýrazněný výběr stanoviště */}
        {sortedPlatforms.length > 1 && selectedGroup && (
          <Group
            p="sm"
            gap={8}
            wrap="wrap"
            style={{
              borderTop: '2px solid #353535',
              backgroundColor: '#dcdcdc',
            }}
          >
            <Text size="sm" fw={800} c="#353535" tt="uppercase" style={{ letterSpacing: '0.4px' }}>
              Stanoviště ({selectedGroup.name}):
            </Text>
            {sortedPlatforms.map((itemId) => {
              const num = extractPlatformNumber(itemId) || itemId;
              const headsigns = selectedGroup.groupHeadsigns?.[itemId];
              const hint =
                Array.isArray(headsigns) && headsigns.length > 0
                  ? ` → ${headsigns.slice(0, 2).join(', ')}`
                  : '';
              const active = itemId === selectedStopId;
              return (
                <Button
                  key={itemId}
                  size="xs"
                  radius={2}
                  variant="outline"
                  onClick={() => onSelectStopGroup(selectedGroup, itemId)}
                  styles={
                    active
                      ? {
                          root: {
                            backgroundColor: '#353535',
                            borderColor: '#353535',
                            borderWidth: '2px',
                            color: '#eaeaea',
                            fontWeight: 800,
                            transform: 'translateY(-1px)',
                          },
                        }
                      : {
                          root: {
                            backgroundColor: '#eaeaea',
                            borderColor: '#777777',
                            color: '#353535',
                            fontWeight: 500,
                          },
                        }
                  }
                >
                  {active ? `● Stanoviště č. ${num}` : `Stanoviště č. ${num}`}
                  {hint}
                </Button>
              );
            })}
          </Group>
        )}

        {/* Řádek 3: Adresa + Poloha GPS */}
        <Group
          p="sm"
          gap="sm"
          wrap="wrap"
          style={{
            borderTop: '2px solid #353535',
          }}
        >
          <Box ref={addrBoxRef} style={{ position: 'relative', flex: '1 1 280px', minWidth: 210 }}>
            <TextInput
              value={addrQuery}
              onChange={(e) => setAddrQuery(e.currentTarget.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && addrQuery.trim().length >= 3) {
                  e.preventDefault();
                  setShowAddrDropdown(false);
                  const items = await geocodeAddress(addrQuery.trim());
                  if (items[0]) {
                    const label = items[0].displayName.split(',').slice(0, 3).join(',');
                    onSelectAddress({ label, lat: items[0].lat, lon: items[0].lon });
                  }
                }
              }}
              placeholder="Zadej adresu nebo použij GPS pro výpočet chůze…"
              leftSection={<IconHome size={16} color="#353535" />}
              styles={EPAPER_INPUT_STYLES}
            />
            {showAddrDropdown && (
              <div className="dropdown-list" role="listbox">
                {addrResults.length === 0 ? (
                  <div className="dropdown-item">Adresa nenalezena</div>
                ) : (
                  addrResults.map((item, idx) => (
                    <button
                      key={`${item.lat}_${item.lon}_${idx}`}
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        const label = item.displayName.split(',').slice(0, 3).join(',');
                        setShowAddrDropdown(false);
                        onSelectAddress({ label, lat: item.lat, lon: item.lon });
                      }}
                    >
                      <span>{item.displayName}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </Box>

          <Group gap="xs">
            <Button
              radius={2}
              variant="outline"
              leftSection={<IconCurrentLocation size={15} />}
              onClick={onLocateGps}
              styles={{
                root: {
                  backgroundColor: '#eaeaea',
                  borderColor: '#353535',
                  color: '#353535',
                  fontWeight: 700,
                },
              }}
            >
              Poloha
            </Button>
            {userAddress && (
              <ActionIcon
                size="lg"
                radius={2}
                variant="outline"
                aria-label="Vymazat adresu"
                onClick={() => {
                  setAddrQuery('');
                  onClearAddress();
                }}
                styles={{
                  root: {
                    backgroundColor: '#eaeaea',
                    borderColor: '#353535',
                    color: '#353535',
                  },
                }}
              >
                <IconX size={16} />
              </ActionIcon>
            )}
          </Group>

          {walkLabel && (
            <Text
              size="sm"
              fw={700}
              c="#353535"
              style={{
                marginLeft: 'auto',
                border: '1.5px solid #353535',
                backgroundColor: '#eaeaea',
                padding: '5px 10px',
                borderRadius: '2px',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {walkLabel}
            </Text>
          )}
        </Group>
      </Stack>
    </Paper>
  );
}
