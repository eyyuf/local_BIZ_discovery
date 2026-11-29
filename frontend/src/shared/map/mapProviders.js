import L from 'leaflet';

/**
 * Available Mapbox styles for one-click switching when Mapbox is active.
 */
export const MAP_STYLES = [
  { id: 'mapbox/streets-v12', label: 'Streets' },
  { id: 'mapbox/dark-v11', label: 'Dark' },
  { id: 'mapbox/satellite-streets-v12', label: 'Satellite' },
  { id: 'mapbox/outdoors-v12', label: 'Outdoors' },
];

const PLACEHOLDER_TOKENS = new Set(['your_mapbox_access_token_here']);

/**
 * Reads Mapbox (primary) and CARTO (fallback) configuration from Vite env variables.
 */
export function getMapProviderConfig(env = import.meta.env) {
  const mapboxToken = String(env.VITE_MAPBOX_ACCESS_TOKEN || '').trim();
  const hasMapboxToken = Boolean(mapboxToken) && !PLACEHOLDER_TOKENS.has(mapboxToken);
  const defaultMapboxStyle = String(env.VITE_MAPBOX_STYLE || MAP_STYLES[0].id).trim();

  const cartoRasterUrl = String(env.VITE_CARTO_RASTER_URL || '').trim();
  const cartoApiKey = String(env.VITE_CARTO_API_KEY || '').trim();
  const hasCartoFallback = Boolean(cartoRasterUrl);

  return {
    mapboxToken,
    hasMapboxToken,
    defaultMapboxStyle,
    cartoRasterUrl,
    cartoApiKey,
    hasCartoFallback,
  };
}

/**
 * Resolves the initial map provider based on available environment configuration.
 */
export function getInitialProvider(config = getMapProviderConfig()) {
  if (config.hasMapboxToken) {
    return 'mapbox';
  }
  if (config.hasCartoFallback) {
    return 'carto';
  }
  return null;
}

/**
 * Builds a Leaflet tile layer for the specified provider ('mapbox' or 'carto').
 * Returns null if the required environment configuration is unavailable.
 */
export function createProviderTileLayer(provider, styleId, config = getMapProviderConfig()) {
  if (provider === 'mapbox') {
    if (!config.hasMapboxToken) {
      return null;
    }

    const rawStyle = String(styleId || config.defaultMapboxStyle || '').trim();
    if (!rawStyle) {
      return null;
    }

    const stylePath = rawStyle.includes('/') ? rawStyle : `mapbox/${rawStyle}`;
    const tileUrl = `https://api.mapbox.com/styles/v1/${stylePath}/tiles/{z}/{x}/{y}{r}?access_token=${encodeURIComponent(
      config.mapboxToken
    )}`;

    return {
      provider: 'mapbox',
      maxZoom: 22,
      layer: L.tileLayer(tileUrl, {
        tileSize: 512,
        zoomOffset: -1,
        maxZoom: 22,
        maxNativeZoom: 19,
        detectRetina: true,
        className: 'mapbox-tiles',
        attribution:
          '&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener noreferrer">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      }),
    };
  }

  if (provider === 'carto') {
    if (!config.cartoRasterUrl) {
      return null;
    }

    let tileUrl = config.cartoRasterUrl;
    if (config.cartoApiKey && !tileUrl.includes('key=')) {
      tileUrl += (tileUrl.includes('?') ? '&' : '?') + `key=${encodeURIComponent(config.cartoApiKey)}`;
    }

    return {
      provider: 'carto',
      maxZoom: 20,
      layer: L.tileLayer(tileUrl, {
        maxZoom: 20,
        maxNativeZoom: 18,
        subdomains: 'abcd',
        detectRetina: true,
        className: 'carto-voyager-tiles',
        attribution:
          '&copy; <a href="https://carto.com/" target="_blank" rel="noopener noreferrer">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      }),
    };
  }

  return null;
}

/**
 * Safely detaches listeners and removes a tile layer from a Leaflet map instance.
 */
export function detachTileLayer(map, layer) {
  if (!layer) return;
  if (map && map.hasLayer(layer)) {
    map.removeLayer(layer);
  }
  layer.off();
}
