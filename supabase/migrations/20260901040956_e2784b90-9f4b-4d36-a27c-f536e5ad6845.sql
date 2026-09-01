CREATE TABLE public.catalog_datasets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  provider text NOT NULL DEFAULT 'Custom',
  category text NOT NULL DEFAULT 'Other',
  description text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'esri-feature',
  url text NOT NULL,
  wms_layers text,
  color text NOT NULL DEFAULT '#38bdf8',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT catalog_datasets_type_check CHECK (type IN ('esri-feature','esri-dynamic','wms','geojson','tile'))
);

GRANT SELECT ON public.catalog_datasets TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.catalog_datasets TO authenticated;
GRANT ALL ON public.catalog_datasets TO service_role;

ALTER TABLE public.catalog_datasets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Catalog is publicly readable" ON public.catalog_datasets FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Signed-in users can add datasets" ON public.catalog_datasets FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Signed-in users can edit datasets" ON public.catalog_datasets FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Signed-in users can delete datasets" ON public.catalog_datasets FOR DELETE TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER catalog_datasets_touch BEFORE UPDATE ON public.catalog_datasets
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO public.catalog_datasets (name, provider, category, description, type, url, color) VALUES
('World Countries','Esri Living Atlas','Boundaries','Generalized country polygons with names and ISO codes.','esri-feature','https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Countries/FeatureServer/0','#f59e0b'),
('World Cities','Esri Living Atlas','Boundaries','Populated places worldwide with population and status attributes.','esri-feature','https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/World_Cities/FeatureServer/0','#38bdf8'),
('USA States (Generalized)','Esri Living Atlas','Boundaries','State boundaries with census population attributes.','esri-feature','https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_States_Generalized/FeatureServer/0','#a78bfa'),
('USA Counties (Generalized)','Esri Living Atlas','Boundaries','County polygons for the United States with FIPS codes.','esri-feature','https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Counties_Generalized/FeatureServer/0','#c084fc'),
('Earthquakes — Past 24 Hours','USGS','Hazards','Live global earthquake feed for the last day, all magnitudes.','geojson','https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson','#f43f5e'),
('Earthquakes — Past 7 Days (M2.5+)','USGS','Hazards','Weekly earthquake feed filtered to magnitude 2.5 and above.','geojson','https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson','#fb7185'),
('Significant Volcanic Eruptions','NOAA NCEI','Hazards','Historical eruption records with dates, VEI and impacts.','esri-feature','https://gis.ngdc.noaa.gov/arcgis/rest/services/hazards/Significant_Volcanic_Eruptions/MapServer/0','#fbbf24'),
('US Weather Radar Mosaic','NOAA nowCOAST','Weather','Base reflectivity radar mosaic over the continental US.','wms','https://nowcoast.noaa.gov/geoserver/observations/weather_radar/ows','#22c55e'),
('Active Hurricanes & Tropical Cyclones','NOAA nowCOAST','Weather','Current tropical cyclone forecast tracks and positions.','esri-dynamic','https://mapservices.weather.noaa.gov/tropical/rest/services/tropical/NHC_tropical_weather/MapServer','#34d399'),
('Current Wildfire Perimeters','NIFC','Hazards','Interagency wildfire perimeter polygons for active US fires.','esri-feature','https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0','#f97316'),
('USGS National Map — Topo','USGS','Basemaps & Imagery','US Topo raster map service from The National Map.','esri-dynamic','https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer','#94a3b8'),
('USGS National Hydrography','USGS','Water','Rivers, streams and waterbodies from the NHD dataset.','esri-dynamic','https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer','#0ea5e9'),
('USA Protected Areas (PAD-US)','USGS GAP','Environment','Public lands and protected area boundaries across the US.','esri-dynamic','https://gis1.usgs.gov/arcgis/rest/services/padus4_0/Protection_Status/MapServer','#4ade80'),
('Air Quality Monitoring Sites','US EPA','Environment','AirNow monitoring station locations and current observations.','esri-feature','https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/AirNowLatestContoursCombined/FeatureServer/0','#eab308');

UPDATE public.catalog_datasets SET wms_layers = 'base_reflectivity_mosaic' WHERE type = 'wms' AND wms_layers IS NULL;