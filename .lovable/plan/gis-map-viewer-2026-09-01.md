# GIS Map Viewer

A full-screen interactive map viewer app — no API key required. Built on Leaflet with free Esri (ArcGIS) and OpenStreetMap services.

## What gets built

### 1. Core map (route `/`, replacing the placeholder)
- Leaflet map, full-screen app layout (map + collapsible side panel)
- Basemap switcher:
  - Esri World Imagery (satellite)
  - OpenStreetMap (streets)
  - Esri World Topographic
- Zoom controls, scale bar, current coordinates readout

### 2. Open GIS data layers
- Layer panel with toggle switches and opacity sliders
- Pre-configured starter layers from public ArcGIS REST services (e.g. Esri USA Census / Natural Earth boundaries / World Transportation)
- "Add layer" form: paste any ArcGIS `FeatureServer`/`MapServer` URL or WMS endpoint and add it to the map
- Click on a feature → popup showing its attribute table

### 3. Search & geocoding
- Search box powered by OpenStreetMap Nominatim (free, no key)
- Results list, click to fly-to with marker

### 4. Upload your own data
- Drag-and-drop or file picker for **GeoJSON** and **CSV** (lat/lng columns)
- Uploaded layers render on the map with popups, appear in the layer panel, can be styled (color), toggled, and removed
- Uploaded datasets persist in the browser (IndexedDB/localStorage) so they survive refresh

### 5. Design
- Dark, cartography-tool aesthetic: map fills the viewport, floating glass panels for layers/search, monospace coordinates readout
- shadcn components (switches, sliders, dialogs) themed via design tokens

## Technical notes
- **Leaflet + react-leaflet** (or plain Leaflet wrapper) — Leaflet is browser-only, so the map module loads via `React.lazy` inside `<ClientOnly>`; shared layer data lives in a separate SSR-safe module
- Esri layers via `esri-leaflet` (FeatureLayer, TiledMapLayer, imagery basemaps) — all public, no key
- Feature attribute queries hit the ArcGIS REST API directly (public endpoints)
- CSV parsing with PapaParse
- No Lovable Cloud / database needed — everything client-side; can add one later if you want saved projects per user
- Route gets its own `head()` metadata (title, description, og tags)

## Later options (not in this phase)
- Persisted projects/sharing via Lovable Cloud
- Mapbox or Google Maps basemaps via connector
- Drawing/measurement tools
