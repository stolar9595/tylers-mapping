import L from "leaflet";
import Supercluster from "supercluster";
import type { GeoJSON, Feature, Point, GeoJsonProperties } from "geojson";

// Keep original properties off the index so fields named "cluster" remain ordinary data.
export function clusterPoints(
  map: L.Map,
  data: GeoJSON,
  color: string,
  initialOpacity: number,
  popup: (props: GeoJsonProperties) => string,
  pane: string,
  radius = 5,
  weight = 1.5,
) {
  if (
    data.type !== "FeatureCollection" ||
    data.features.length < 500 ||
    !data.features.every((item) => item.geometry?.type === "Point")
  )
    return null;
  const points = data.features as Feature<Point>[];
  const bounds = L.latLngBounds([]);
  const index = new Supercluster<{ row: number }>({ radius: 45, maxZoom: 17 });
  index.load(
    points.map(({ geometry }, row) => {
      bounds.extend(L.latLng(geometry.coordinates[1]!, geometry.coordinates[0]!));
      return { type: "Feature", geometry, properties: { row } };
    }),
  );

  let opacity = initialOpacity;
  const group = Object.assign(L.featureGroup(), {
    setOpacity(value: number) {
      opacity = value;
      group.eachLayer((layer) => {
        if (layer instanceof L.Marker) layer.setOpacity(value);
        if (layer instanceof L.CircleMarker)
          layer.setStyle({ opacity, fillOpacity: 0.75 * opacity });
      });
    },
  });
  group.getBounds = () => bounds;
  const render = (map: L.Map) => {
    const box = map.getBounds().pad(0.15);
    group.clearLayers();
    for (const item of index.getClusters(
      [box.getWest(), box.getSouth(), box.getEast(), box.getNorth()],
      map.getZoom(),
    )) {
      const pos = L.latLng(item.geometry.coordinates[1]!, item.geometry.coordinates[0]!);
      const props = item.properties;
      if ("row" in props) {
        const feature = points[props.row]!;
        L.circleMarker(pos, { pane, radius, color, weight, opacity, fillOpacity: 0.75 * opacity })
          .bindPopup(() => popup(feature.properties))
          .addTo(group);
      } else {
        const count = props.point_count;
        const icon = L.divIcon({
          className: "map-cluster",
          html: String(props.point_count_abbreviated),
          iconSize: [44, 44],
        });
        L.marker(pos, { pane, icon, opacity, title: `Zoom into ${count} points` })
          .on("click", () =>
            map.setView(
              pos,
              Math.min(map.getMaxZoom(), index.getClusterExpansionZoom(props.cluster_id)),
            ),
          )
          .addTo(group);
      }
    }
  };
  group.on("add", () => {
    const redraw = () => render(map);
    map.on("moveend", redraw);
    group.once("remove", () => map.off("moveend", redraw));
    redraw();
  });
  return group;
}
