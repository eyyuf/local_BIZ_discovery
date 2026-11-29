import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin } from 'lucide-react';
import { getPlaceCategoryLabel } from '@/shared/utils/placeCategories';
import {
  MAP_STYLES,
  getMapProviderConfig,
  getInitialProvider,
  createProviderTileLayer,
  detachTileLayer,
} from './mapProviders';

export { MAP_STYLES };

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function coordsEqual(a, b, epsilon = 1e-7) {
  if (!a || !b) return false;
  return Math.abs(a.lat - b.lat) < epsilon && Math.abs(a.lng - b.lng) < epsilon;
}

/**
 * Creates Yelp-inspired numbered & category-accented custom Leaflet DivIcons.
 */
function createNumberedPlaceIcon({ rank, categoryName, isSelected = false, placeName = '' }) {
  const cat = (categoryName || '').toLowerCase();

  // Category-specific color accents
  let categoryColor = '#EF4444'; // Red for Restaurants (Yelp signature)
  if (cat.includes('cafe') || cat.includes('coffee')) {
    categoryColor = '#F59E0B'; // Amber for Cafes
  } else if (cat.includes('bakery') || cat.includes('pastry')) {
    categoryColor = '#EAB308'; // Warm Yellow for Bakeries
  } else if (cat.includes('hotel') || cat.includes('resort') || cat.includes('inn') || cat.includes('suites')) {
    categoryColor = '#3B82F6'; // Blue for Hotels
  } else if (cat.includes('spa') || cat.includes('wellness')) {
    categoryColor = '#10B981'; // Emerald for Spas
  } else if (cat.includes('gym') || cat.includes('fitness')) {
    categoryColor = '#8B5CF6'; // Purple for Gyms
  }

  const width = isSelected ? 38 : 32;
  const height = isSelected ? 48 : 40;
  const pinFill = isSelected ? '#F5B301' : '#16161A';
  const strokeColor = '#FFFFFF';
  const strokeWidth = isSelected ? '2.5' : '1.5';
  const circleFill = isSelected ? '#0D0D0C' : categoryColor;
  const textFill = isSelected ? '#F5B301' : '#FFFFFF';
  const fontSize = isSelected ? 12 : 11;
  const circleRadius = isSelected ? 12 : 10;

  return L.divIcon({
    className: `custom-place-marker ${isSelected ? 'marker-selected' : ''}`,
    html: `
      <div style="position: relative; cursor: pointer;">
        ${
          isSelected && placeName
            ? `<div style="position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); margin-bottom: 6px; white-space: nowrap; background: #16161A; color: #FFFFFF; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 9999px; border: 1px solid rgba(255,255,255,0.25); box-shadow: 0 4px 14px rgba(0,0,0,0.7); pointer-events: none; z-index: 10001;">${escapeHtml(placeName)}</div>`
            : ''
        }
        <div style="filter: ${
          isSelected
            ? 'drop-shadow(0 0 10px rgba(245,179,1,0.85)) drop-shadow(0 6px 12px rgba(0,0,0,0.7))'
            : 'drop-shadow(0 3px 6px rgba(0,0,0,0.5))'
        };">
          <svg width="${width}" height="${height}" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 0C7.61 0 0 7.61 0 17C0 27.5 17 42 17 42C17 42 34 27.5 34 17C34 7.61 26.39 0 17 0Z" fill="${pinFill}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
            <circle cx="17" cy="16" r="${circleRadius}" fill="${circleFill}"/>
            <text x="17" y="20" text-anchor="middle" fill="${textFill}" font-size="${fontSize}" font-weight="900" font-family="system-ui, -apple-system, sans-serif">${rank}</text>
          </svg>
        </div>
      </div>
    `,
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
    popupAnchor: [0, -height],
  });
}

/**
 * Custom Star Pin Icon for Single Place Views (e.g. PlaceLocation details or create picker)
 */
function createSinglePlaceIcon(isSelected = false) {
  const width = isSelected ? 38 : 32;
  const height = isSelected ? 48 : 42;
  return L.divIcon({
    className: 'custom-single-place-pin',
    html: `
      <div style="cursor: pointer; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.5));">
        <svg width="${width}" height="${height}" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 0C7.16 0 0 7.16 0 16C0 26.5 16 42 16 42C16 42 32 26.5 32 16C32 7.16 24.84 0 16 0Z" fill="#16161A" stroke="#FFFFFF" stroke-width="2"/>
          <circle cx="16" cy="16" r="10" fill="#F5B301"/>
          <path d="M16 9.5L17.7 13.5L22 14.1L18.8 17.1L19.6 21.4L16 19.3L12.4 21.4L13.2 17.1L10 14.1L14.3 13.5L16 9.5Z" fill="#0D0D0C"/>
        </svg>
      </div>
    `,
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
    popupAnchor: [0, -height],
  });
}

/**
 * Custom Center Radar Pin Icon (for Nearby GPS search center)
 * iconAnchor [12, 12] matches the exact center of the 24x24 radar pulse,
 * perfectly aligning with L.circle at the identical latitude/longitude.
 */
function createCenterRadarIcon() {
  return L.divIcon({
    className: 'custom-center-radar-pin',
    html: `
      <div style="width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; pointer-events: none;">
        <div style="width: 24px; height: 24px; border-radius: 50%; background: rgba(34,197,94,0.3); display: flex; align-items: center; justify-content: center; animation: pulse 2s infinite;">
          <div style="width: 14px; height: 14px; border-radius: 50%; background: #22C55E; border: 2.5px solid #FFFFFF; box-shadow: 0 0 10px rgba(34,197,94,0.9);"></div>
        </div>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

/**
 * High-performance Mapbox (primary) & CARTO (fallback) Leaflet integration.
 * Supports single place coordinates or discovery/nearby multi-place numbered markers.
 */
export function LeafletMap({
  lat = 9.0225,
  lng = 38.831,
  zoom = 14,
  radius = null,
  name = '',
  address = '',
  markers = [],
  selectedPlaceId = null,
  showCenterPin = true,
  onSelectMarker = null,
  draggableMarker = false,
  onLocationSelect = null,
  className = '',
  mapStyle = null,
  showStyleSwitcher = true,
}) {
  const providerConfig = useMemo(() => getMapProviderConfig(), []);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const locationLayerRef = useRef(null);
  const radiusCircleRef = useRef(null);
  const centerMarkerRef = useRef(null);
  const centerIconTypeRef = useRef(null);
  const lastCenterRef = useRef(null);
  const lastRadiusRef = useRef(null);
  const lastEmittedCoordsRef = useRef(null);
  const markersMapRef = useRef(new Map());
  const pendingBoundsRef = useRef(null);
  const prevSelectedIdRef = useRef(null);
  const resizeTimersRef = useRef([]);
  const isMountedRef = useRef(true);
  const initialMarkersFitDoneRef = useRef(false);

  // Keep latest callbacks in refs to avoid tearing down layers or breaking zoom animations
  const onLocationSelectRef = useRef(onLocationSelect);
  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  const onSelectMarkerRef = useRef(onSelectMarker);
  useEffect(() => {
    onSelectMarkerRef.current = onSelectMarker;
  }, [onSelectMarker]);

  const [activeProvider, setActiveProvider] = useState(() => getInitialProvider(providerConfig));
  const [mapError, setMapError] = useState(() => getInitialProvider(providerConfig) === null);
  const [currentStyle, setCurrentStyle] = useState(() => {
    return mapStyle || providerConfig.defaultMapboxStyle;
  });

  // Sync external style prop changes
  useEffect(() => {
    if (mapStyle) {
      setCurrentStyle(mapStyle);
    }
  }, [mapStyle]);

  // Validate coordinates
  const validCenterLat = !isNaN(parseFloat(lat)) ? parseFloat(lat) : 9.0225;
  const validCenterLng = !isNaN(parseFloat(lng)) ? parseFloat(lng) : 38.831;

  // Validate zoom level
  const validZoom = !isNaN(parseInt(zoom, 10))
    ? Math.max(1, Math.min(22, parseInt(zoom, 10)))
    : 14;

  // Filter valid place markers
  const validMarkers = useMemo(
    () =>
      (markers || []).filter(
        (m) =>
          m &&
          m.latitude !== null &&
          m.longitude !== null &&
          !isNaN(parseFloat(m.latitude)) &&
          !isNaN(parseFloat(m.longitude))
      ),
    [markers]
  );

  const hasCoordinates =
    validMarkers.length > 0 || (lat !== null && lng !== null && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng)));

  // 1. Core Map initialization (runs once when container is ready)
  useEffect(() => {
    const clearResizeTimers = () => {
      resizeTimersRef.current.forEach((timerId) => clearTimeout(timerId));
      resizeTimersRef.current = [];
    };

    if (!mapContainerRef.current || !hasCoordinates || mapError) {
      clearResizeTimers();
      if (mapInstanceRef.current) {
        detachTileLayer(mapInstanceRef.current, tileLayerRef.current);
        tileLayerRef.current = null;
        if (markersLayerRef.current) {
          markersLayerRef.current.clearLayers();
          markersLayerRef.current = null;
        }
        if (locationLayerRef.current) {
          locationLayerRef.current.clearLayers();
          locationLayerRef.current = null;
        }
        radiusCircleRef.current = null;
        centerMarkerRef.current = null;
        centerIconTypeRef.current = null;
        lastCenterRef.current = null;
        lastRadiusRef.current = null;
        lastEmittedCoordsRef.current = null;
        initialMarkersFitDoneRef.current = false;
        markersMapRef.current.clear();
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    try {
      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current, {
          center: [validCenterLat, validCenterLng],
          zoom: validZoom,
          zoomControl: true,
          attributionControl: true,
        });

        // Layer for place markers (results)
        markersLayerRef.current = L.layerGroup().addTo(map);
        // Dedicated layer for location marker and radius circle (guarantees isolation & z-index)
        locationLayerRef.current = L.layerGroup().addTo(map);

        mapInstanceRef.current = map;

        // Ensure Leaflet resizes properly after initial mount and layout settlement
        clearResizeTimers();
        resizeTimersRef.current.push(
          setTimeout(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize({ debounceMoveend: true });
            }
          }, 100),
          setTimeout(() => {
            if (mapInstanceRef.current) {
              mapInstanceRef.current.invalidateSize({ debounceMoveend: true });
            }
          }, 350)
        );

        // Map click listener: when draggable/selectable, move location marker and radius circle together
        map.on('click', (e) => {
          if (!mapInstanceRef.current) return;
          if (centerMarkerRef.current && centerMarkerRef.current.dragging?.enabled()) {
            const newPos = e.latlng;
            const emitted = {
              lat: Number(newPos.lat.toFixed(6)),
              lng: Number(newPos.lng.toFixed(6)),
            };
            lastEmittedCoordsRef.current = emitted;
            centerMarkerRef.current.setLatLng(newPos);
            if (radiusCircleRef.current) {
              radiusCircleRef.current.setLatLng(newPos);
            }
            if (onLocationSelectRef.current) {
              onLocationSelectRef.current(emitted);
            }
          }
        });
      }
    } catch (err) {
      console.error('Failed to initialize Leaflet map', err);
      setMapError(true);
    }
  }, [hasCoordinates, mapError]);

  // 2. Synchronize Location Marker & Radius Circle together from one coordinate source of truth
  useEffect(() => {
    const map = mapInstanceRef.current;
    const locationLayer = locationLayerRef.current;
    if (!map || !locationLayer || !hasCoordinates || mapError) return;

    const nextCenter = { lat: validCenterLat, lng: validCenterLng };
    const centerCoords = [validCenterLat, validCenterLng];
    const isDraggable = Boolean(draggableMarker);
    const hasValidRadius = radius !== null && !isNaN(parseFloat(radius)) && parseFloat(radius) > 0;
    const radiusMeters = hasValidRadius ? parseFloat(radius) * 1000 : null;

    const centerChanged = !coordsEqual(lastCenterRef.current, nextCenter);
    const radiusChanged = lastRadiusRef.current !== radiusMeters;

    // A. RADIUS CIRCLE SYNCHRONIZATION
    // Derived strictly from the same center coordinates as the location marker.
    // interactive: false prevents pointer capture or map interaction blocking.
    if (hasValidRadius) {
      if (radiusCircleRef.current) {
        if (centerChanged) {
          radiusCircleRef.current.setLatLng(centerCoords);
        }
        if (radiusChanged) {
          radiusCircleRef.current.setRadius(radiusMeters);
        }
      } else {
        const circle = L.circle(centerCoords, {
          radius: radiusMeters,
          color: '#22C55E',
          fillColor: '#22C55E',
          fillOpacity: 0.08,
          weight: 1.5,
          dashArray: '6, 8',
          interactive: false,
          className: 'map-location-radius-circle',
        });
        circle.addTo(locationLayer);
        radiusCircleRef.current = circle;
      }
    } else if (radiusCircleRef.current) {
      locationLayer.removeLayer(radiusCircleRef.current);
      radiusCircleRef.current = null;
    }

    // B. LOCATION / CENTER MARKER SYNCHRONIZATION
    const isProximityMode = radius !== null || validMarkers.length > 0;
    const shouldShowMarker = showCenterPin || validMarkers.length === 0 || isDraggable;
    const targetIconType = isProximityMode && showCenterPin && !isDraggable ? 'radar' : 'pin';

    if (shouldShowMarker) {
      if (centerMarkerRef.current) {
        if (centerChanged) {
          centerMarkerRef.current.setLatLng(centerCoords);
        }
        // Only swap icon if icon type actually changed (avoids recreating marker DOM mid-zoom)
        if (centerIconTypeRef.current !== targetIconType) {
          const icon = targetIconType === 'radar' ? createCenterRadarIcon() : createSinglePlaceIcon(false);
          centerMarkerRef.current.setIcon(icon);
          centerIconTypeRef.current = targetIconType;
        }
        if (isDraggable) {
          centerMarkerRef.current.dragging?.enable();
        } else {
          centerMarkerRef.current.dragging?.disable();
        }
      } else {
        const icon = targetIconType === 'radar' ? createCenterRadarIcon() : createSinglePlaceIcon(false);
        const marker = L.marker(centerCoords, {
          icon,
          title: name || (isDraggable ? 'Drag to reposition' : 'Selected Location'),
          zIndexOffset: 1000,
          draggable: isDraggable,
        });

        // Synchronize radius circle in real time during dragging
        marker.on('drag', (e) => {
          const pos = e.target.getLatLng();
          if (radiusCircleRef.current) {
            radiusCircleRef.current.setLatLng(pos);
          }
        });

        marker.on('dragend', (e) => {
          const pos = e.target.getLatLng();
          const emitted = {
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
          };
          lastEmittedCoordsRef.current = emitted;
          if (radiusCircleRef.current) {
            radiusCircleRef.current.setLatLng(pos);
          }
          if (onLocationSelectRef.current) {
            onLocationSelectRef.current(emitted);
          }
        });

        marker.addTo(locationLayer);
        centerMarkerRef.current = marker;
        centerIconTypeRef.current = targetIconType;
      }

      const popupText = `
        <div style="font-family: system-ui, -apple-system, sans-serif; font-size: 12px; color: #F5F2EA;">
          <strong>${escapeHtml(name || (isDraggable ? 'Selected Location' : 'Current Location'))}</strong>
          ${address ? `<br/><span style="color: #AAA69C;">${escapeHtml(address)}</span>` : ''}
          ${hasValidRadius ? `<br/><span style="color: #22C55E; font-family: monospace; font-size: 11px;">Search Radius: ${parseFloat(radius) < 1 ? `${Math.round(parseFloat(radius) * 1000)} m` : `${radius} km`}</span>` : ''}
          ${isDraggable ? '<br/><span style="color: #F5B301; font-size: 10px; font-weight: bold;">Drag pin or click map to adjust</span>' : ''}
        </div>
      `;
      centerMarkerRef.current.bindPopup(popupText);
    } else if (centerMarkerRef.current) {
      locationLayer.removeLayer(centerMarkerRef.current);
      centerMarkerRef.current = null;
      centerIconTypeRef.current = null;
    }

    // C. VIEWPORT SYNC WHEN LOCATION OR RADIUS EXPLICITLY CHANGES
    const cameFromUserDragOrClick = coordsEqual(lastEmittedCoordsRef.current, nextCenter, 1e-5);
    if (cameFromUserDragOrClick) {
      lastEmittedCoordsRef.current = null;
    }

    if ((centerChanged && !cameFromUserDragOrClick) || radiusChanged) {
      const fitTargetBounds = radiusCircleRef.current ? radiusCircleRef.current.getBounds() : null;
      const containerSize = map.getSize();

      if (fitTargetBounds && fitTargetBounds.isValid()) {
        if (containerSize && containerSize.x > 50 && containerSize.y > 50) {
          map.fitBounds(fitTargetBounds, { padding: [25, 25], maxZoom: 16, animate: false });
          pendingBoundsRef.current = null;
        } else {
          pendingBoundsRef.current = fitTargetBounds;
          map.setView(centerCoords, validZoom, { animate: false });
        }
      } else if (centerChanged) {
        map.setView(centerCoords, validZoom, { animate: false });
      }
    }

    lastCenterRef.current = nextCenter;
    lastRadiusRef.current = radiusMeters;
  }, [validCenterLat, validCenterLng, validZoom, radius, showCenterPin, draggableMarker, name, address, hasCoordinates, mapError]);

  // 3. Render place markers layer (isolated from location marker & radius circle)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer || mapError) return;

    markersLayer.clearLayers();
    markersMapRef.current.clear();
    prevSelectedIdRef.current = selectedPlaceId ? String(selectedPlaceId) : null;

    if (validMarkers.length === 0) {
      return;
    }

    const bounds = L.latLngBounds([]);
    bounds.extend([validCenterLat, validCenterLng]);
    if (radiusCircleRef.current) {
      bounds.extend(radiusCircleRef.current.getBounds());
    }

    // Index co-located venues sharing exact coordinates (e.g. same mall or plaza)
    const coordsIndex = new Map();
    validMarkers.forEach((p, idx) => {
      const pLat = parseFloat(p.latitude);
      const pLng = parseFloat(p.longitude);
      const key = `${pLat.toFixed(5)}_${pLng.toFixed(5)}`;
      if (!coordsIndex.has(key)) coordsIndex.set(key, []);
      coordsIndex.get(key).push({ place: p, rank: idx + 1 });
    });

    // Render place markers with Yelp-style rank pins
    validMarkers.forEach((place, index) => {
      const rank = index + 1;
      const pLat = parseFloat(place.latitude);
      const pLng = parseFloat(place.longitude);
      const categoryLabel = getPlaceCategoryLabel(place);
      const isSelected = selectedPlaceId && String(selectedPlaceId) === String(place.id || place.slug);

      bounds.extend([pLat, pLng]);

      const normalIcon = createNumberedPlaceIcon({
        rank,
        categoryName: categoryLabel,
        isSelected: false,
        placeName: place.name,
      });

      const activeIcon = createNumberedPlaceIcon({
        rank,
        categoryName: categoryLabel,
        isSelected: true,
        placeName: place.name,
      });

      const marker = L.marker([pLat, pLng], {
        icon: isSelected ? activeIcon : normalIcon,
        title: place.name,
        zIndexOffset: isSelected ? 1000 : rank,
      });

      const rawRating = Number(place.average_rating);
      const hasRating = !isNaN(rawRating) && rawRating > 0;

      const coordKey = `${pLat.toFixed(5)}_${pLng.toFixed(5)}`;
      const coLocated = (coordsIndex.get(coordKey) || []).filter(
        (item) => String(item.place.id || item.place.slug) !== String(place.id || place.slug)
      );

      const popupContent = `
        <div class="custom-carto-popup" style="font-family: system-ui, -apple-system, sans-serif; min-width: 220px; padding: 2px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
            <span style="display: inline-block; padding: 2px 8px; border-radius: 9999px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.15); font-size: 10px; font-weight: 700; color: #F5B301;">
              #${rank} — ${escapeHtml(categoryLabel)}
            </span>
            ${
              hasRating
                ? `<span style="display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 800; color: #F5B301;">
                    ★ ${rawRating.toFixed(1)}
                  </span>`
                : ''
            }
          </div>
          <div style="font-size: 14px; font-weight: 800; color: #FFFFFF; line-height: 1.25; margin-bottom: 4px;">
            ${escapeHtml(place.name)}
          </div>
          ${
            place.address
              ? `<div style="font-size: 11px; color: #AAA69C; margin-bottom: 6px; line-height: 1.35;">${escapeHtml(place.address)}</div>`
              : ''
          }
          <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 8px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.1);">
            ${
              place.distance_km !== undefined && place.distance_km !== null && place.distance_km !== ''
                ? `<span style="font-size: 11px; font-family: monospace; font-weight: 700; color: #22C55E;">
                    ${Number(place.distance_km) < 1 ? `${Math.round(Number(place.distance_km) * 1000)} m` : `${Number(place.distance_km).toFixed(1)} km`} away
                  </span>`
                : '<span></span>'
            }
            ${
              place.slug
                ? `<a href="/places/${place.slug}" style="display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 9999px; background: #FFFFFF; color: #000000; font-size: 11px; font-weight: 800; text-decoration: none; transition: opacity 0.2s;">
                    <span>View Spot</span>
                    <span>&rarr;</span>
                  </a>`
                : ''
            }
          </div>
          ${
            coLocated.length > 0
              ? `<div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed rgba(255,255,255,0.15); font-size: 10px; color: #AAA69C;">
                  <span style="color: #F5B301; font-weight: 700;">Also at this location (${coLocated.length}):</span>
                  <div style="margin-top: 3px; display: flex; flex-direction: column; gap: 2px;">
                    ${coLocated
                      .slice(0, 3)
                      .map(
                        (item) => `
                      <a href="/places/${item.place.slug}" style="color: #E0DDD5; text-decoration: none; font-size: 10.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        #${item.rank} ${escapeHtml(item.place.name)}
                      </a>
                    `
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      `;

      marker.bindPopup(popupContent);

      marker.on('click', () => {
        if (onSelectMarkerRef.current) {
          onSelectMarkerRef.current(place);
        }
      });

      markersLayer.addLayer(marker);

      const placeKey = String(place.id || place.slug);
      markersMapRef.current.set(placeKey, {
        marker,
        normalIcon,
        activeIcon,
        place,
      });
    });

    // Fit bounds once when initial markers load (if no radius circle already framed them)
    if (!initialMarkersFitDoneRef.current && bounds.isValid()) {
      initialMarkersFitDoneRef.current = true;
      map.invalidateSize({ debounceMoveend: true });
      const containerSize = map.getSize();
      if (containerSize && containerSize.x > 50 && containerSize.y > 50) {
        map.fitBounds(bounds, { padding: [25, 25], maxZoom: 16, animate: false });
        pendingBoundsRef.current = null;
      } else {
        pendingBoundsRef.current = bounds;
      }
    }
  }, [validMarkers, hasCoordinates, mapError]);

  // 4. Tile layer initialization, dynamic Mapbox style switching, and automatic CARTO fallback
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !hasCoordinates || mapError || !activeProvider) return;

    detachTileLayer(map, tileLayerRef.current);
    tileLayerRef.current = null;

    let created = null;
    try {
      created = createProviderTileLayer(activeProvider, currentStyle, providerConfig);
    } catch (err) {
      console.warn(`Failed to initialize ${activeProvider} tile layer:`, err);
    }

    if (!created) {
      if (activeProvider === 'mapbox' && providerConfig.hasCartoFallback) {
        setActiveProvider('carto');
      } else {
        setMapError(true);
      }
      return;
    }

    const { layer, maxZoom } = created;
    let consecutiveErrors = 0;
    let hasLoadedTile = false;

    const handleTileLoad = () => {
      hasLoadedTile = true;
      consecutiveErrors = 0;
    };

    const handleTileError = () => {
      consecutiveErrors += 1;
      const threshold = activeProvider === 'mapbox'
        ? (hasLoadedTile ? 4 : 2)
        : (hasLoadedTile ? 6 : 3);

      if (consecutiveErrors < threshold) {
        return;
      }

      layer.off('tileload', handleTileLoad);
      layer.off('tileerror', handleTileError);

      if (!isMountedRef.current) return;

      if (activeProvider === 'mapbox' && providerConfig.hasCartoFallback) {
        console.warn('Mapbox tiles unavailable; falling back to CARTO Voyager.');
        setActiveProvider('carto');
      } else {
        setMapError(true);
      }
    };

    layer.on('tileload', handleTileLoad);
    layer.on('tileerror', handleTileError);

    if (map.getZoom() > maxZoom) {
      map.setZoom(maxZoom);
    }

    layer.addTo(map);
    tileLayerRef.current = layer;

    return () => {
      detachTileLayer(mapInstanceRef.current, layer);
      if (tileLayerRef.current === layer) {
        tileLayerRef.current = null;
      }
    };
  }, [activeProvider, currentStyle, hasCoordinates, mapError, providerConfig]);

  // 5. Active marker highlight & popup synchronization (no map bounds jerk on hover)
  useEffect(() => {
    const markersMap = markersMapRef.current;
    if (!markersMap || markersMap.size === 0) return;

    const currentSelectedId = selectedPlaceId ? String(selectedPlaceId) : null;
    const prevSelectedId = prevSelectedIdRef.current;

    if (currentSelectedId === prevSelectedId) return;
    prevSelectedIdRef.current = currentSelectedId;

    // Reset previously active marker
    if (prevSelectedId && markersMap.has(prevSelectedId)) {
      const prevEntry = markersMap.get(prevSelectedId);
      prevEntry.marker.setIcon(prevEntry.normalIcon);
      prevEntry.marker.setZIndexOffset(0);
    }

    // Elevate and highlight newly active marker
    if (currentSelectedId && markersMap.has(currentSelectedId)) {
      const currentEntry = markersMap.get(currentSelectedId);
      currentEntry.marker.setIcon(currentEntry.activeIcon);
      currentEntry.marker.setZIndexOffset(1000);
      currentEntry.marker.openPopup();
    }
  }, [selectedPlaceId]);

  // 6. ResizeObserver to handle layout shifts, container size changes, and deferred fitBounds
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || !hasCoordinates || mapError || typeof ResizeObserver === 'undefined') return;

    let rafId = null;

    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const map = mapInstanceRef.current;
        if (!map) return;

        map.invalidateSize({ debounceMoveend: true });

        if (pendingBoundsRef.current) {
          const size = map.getSize();
          if (size && size.x > 50 && size.y > 50) {
            const boundsToApply = pendingBoundsRef.current;
            pendingBoundsRef.current = null;
            map.fitBounds(boundsToApply, { padding: [25, 25], maxZoom: 16, animate: false });
          }
        }
      });
    });

    observer.observe(container);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [hasCoordinates, mapError]);

  // 7. Teardown map instance and pending timers on component unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      resizeTimersRef.current.forEach((timerId) => clearTimeout(timerId));
      resizeTimersRef.current = [];
      if (mapInstanceRef.current) {
        detachTileLayer(mapInstanceRef.current, tileLayerRef.current);
        tileLayerRef.current = null;
        if (markersLayerRef.current) {
          markersLayerRef.current.clearLayers();
          markersLayerRef.current = null;
        }
        if (locationLayerRef.current) {
          locationLayerRef.current.clearLayers();
          locationLayerRef.current = null;
        }
        radiusCircleRef.current = null;
        centerMarkerRef.current = null;
        centerIconTypeRef.current = null;
        lastCenterRef.current = null;
        lastRadiusRef.current = null;
        lastEmittedCoordsRef.current = null;
        initialMarkersFitDoneRef.current = false;
        markersMapRef.current.clear();
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  if (!hasCoordinates || mapError) {
    return (
      <div
        className={`w-full h-full min-h-[280px] sm:min-h-[340px] rounded-2xl overflow-hidden bg-[#16161A] border border-white/10 flex flex-col items-center justify-center p-6 text-center space-y-2 ${className}`}
      >
        <MapPin className="w-8 h-8 text-[#AAA69C]/60" />
        <p className="text-xs font-mono text-[#AAA69C]">
          {mapError ? 'Unable to load map layer' : 'Map coordinates unavailable for this spot'}
        </p>
      </div>
    );
  }

  return (
    <>
      <style>{`
        /* Mapbox modern tile styling */
        .mapbox-tiles {
          filter: contrast(1.02) saturate(1.05);
        }
        /* Fallback CARTO Voyager tiles */
        .carto-voyager-tiles {
          filter: contrast(1.06) saturate(1.12);
        }
        .map-style-switcher::-webkit-scrollbar {
          display: none;
        }
        .map-style-switcher {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        /* Location radius circle: strictly non-interactive, mouse events pass straight through */
        .map-location-radius-circle {
          pointer-events: none !important;
        }
        .custom-center-radar-pin {
          pointer-events: none !important;
        }
        /* Dark obsidian glass popups */
        .leaflet-popup-content-wrapper {
          background: #16161A !important;
          border: 1px solid rgba(255, 255, 255, 0.15) !important;
          border-radius: 16px !important;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.8) !important;
          color: #F5F2EA !important;
          padding: 8px !important;
        }
        .leaflet-popup-tip {
          background: #16161A !important;
          border-left: 1px solid rgba(255, 255, 255, 0.15) !important;
          border-top: 1px solid rgba(255, 255, 255, 0.15) !important;
        }
        .leaflet-container a.leaflet-popup-close-button {
          color: #AAA69C !important;
          padding: 6px !important;
          font-size: 14px !important;
          top: 6px !important;
          right: 6px !important;
        }
        .leaflet-container a.leaflet-popup-close-button:hover {
          color: #FFFFFF !important;
        }
        /* Yelp-style dark zoom controls */
        .leaflet-bar {
          border: 1px solid rgba(255, 255, 255, 0.15) !important;
          border-radius: 12px !important;
          overflow: hidden !important;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5) !important;
        }
        .leaflet-bar a {
          background-color: #16161A !important;
          color: #F5F2EA !important;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1) !important;
          transition: all 0.2s ease !important;
        }
        .leaflet-bar a:hover {
          background-color: #24242A !important;
          color: #FFFFFF !important;
        }
        .leaflet-bar a:last-child {
          border-bottom: none !important;
        }
        .leaflet-control-attribution {
          background: rgba(13, 13, 12, 0.8) !important;
          color: #AAA69C !important;
          font-size: 10px !important;
          backdrop-filter: blur(4px);
          border-top-left-radius: 8px;
          padding: 2px 6px !important;
        }
        .leaflet-control-attribution a {
          color: #D1D0C9 !important;
        }
        .marker-selected {
          z-index: 1000 !important;
        }
      `}</style>
      <div
        className={`relative w-full h-full min-h-[280px] sm:min-h-[340px] rounded-2xl overflow-hidden bg-[#16161A] border border-white/10 shadow-lg ${className}`}
      >
        {showStyleSwitcher && activeProvider === 'mapbox' && (
          <div
            className="map-style-switcher absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-[1000] max-w-[calc(100%-3.75rem)] overflow-x-auto bg-[#16161A]/90 backdrop-blur-md border border-white/15 rounded-xl p-1 shadow-2xl flex items-center gap-0.5 sm:gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {MAP_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCurrentStyle(style.id);
                }}
                className={`shrink-0 whitespace-nowrap px-2 py-1 sm:px-2.5 text-[10px] sm:text-[11px] font-semibold rounded-lg transition-all ${
                  currentStyle === style.id
                    ? 'bg-white text-black shadow-md'
                    : 'text-[#AAA69C] hover:text-white hover:bg-white/10'
                }`}
                title={`Switch to ${style.label} map`}
              >
                {style.label}
              </button>
            ))}
          </div>
        )}
        <div
          ref={mapContainerRef}
          className="w-full h-full absolute inset-0 z-10"
        />
      </div>
    </>
  );
}

export default LeafletMap;
