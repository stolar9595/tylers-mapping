declare module "esri-leaflet" {
  import type * as L from "leaflet";

  export interface FeatureLayerOptions {
    url: string;
    opacity?: number;
    style?: (feature?: unknown) => L.PathOptions;
    pointToLayer?: (feature: unknown, latlng: L.LatLng) => L.Layer;
  }

  export class FeatureLayer extends L.Layer {
    bindPopup(fn: (layer: L.Layer) => string): this;
  }

  export function featureLayer(options: FeatureLayerOptions): FeatureLayer;
  export function dynamicMapLayer(options: {
    url: string;
    opacity?: number;
    f?: string;
  }): L.Layer;
}
