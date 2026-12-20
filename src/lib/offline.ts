import type { OverlayLayer } from "./map-layers";
import { drawingData, type View } from "./gis";
import type { Drawing } from "./measure";
import { download } from "./exports";

export async function offlineMap(overlays: OverlayLayer[], drawings: Drawing[], view: View) {
  const [{ default: js }, { default: css }, { default: license }] = await Promise.all([
    import("leaflet/dist/leaflet.js?raw"),
    import("leaflet/dist/leaflet.css?raw"),
    import("leaflet/LICENSE?raw"),
  ]);
  const layers = overlays
    .filter((o) => o.visible && o.geojson)
    .map((o) => ({ data: o.geojson, color: o.color, opacity: o.opacity }));
  if (drawings.length) layers.push({ data: drawingData(drawings), color: "#ca8a04", opacity: 1 });
  if (!layers.length) throw new Error("Add a device layer or drawing first.");
  const payload = JSON.stringify({ view, layers }).replaceAll("<", "\\u003c");
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
  <title>Offline field map</title><style>${css}
  body{margin:0}#map{height:100dvh;background:#edf2f6}pre{white-space:pre-wrap}</style>
  <div id="map"></div><details><summary>Leaflet license</summary><pre>${license.replaceAll("<", "&lt;")}</pre></details>
  <script>${js}
  </script><script>
  const {layers,view}=${payload};
  const map=L.map("map",{maxZoom:22,preferCanvas:true}).setView([view.lat,view.lng],view.zoom);
  L.control.scale().addTo(map);
  const group=L.featureGroup().addTo(map);
  for(const {data,color,opacity} of layers){
    L.geoJSON(data,{style:{color,opacity},pointToLayer:(_,pos)=>L.circleMarker(pos,{radius:5,color,opacity}),
      onEachFeature:(f,l)=>l.bindPopup(()=>{const el=document.createElement("pre");el.textContent=JSON.stringify(f.properties,null,2);return el})}).addTo(group);
  }
  const fit=L.control({position:"topright"});
  fit.onAdd=()=>{const btn=document.createElement("button");btn.textContent="Fit all";btn.onclick=()=>map.fitBounds(group.getBounds(),{maxZoom:16});return btn};fit.addTo(map);
  </script>`;
  download(new Blob([html], { type: "text/html" }), "field-map.html");
}
