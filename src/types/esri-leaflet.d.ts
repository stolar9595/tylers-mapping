declare module "esri-leaflet" {
  import type * as L from "leaflet";

  export interface FeatureLayerOptions {
    where?: string;
    attribution?: string;
    pane?: string;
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
    layers?: number[];
    layerDefs?: Record<number, string>;
    attribution?: string;
    pane?: string;
    url: string;
    opacity?: number;
    f?: string;
  }): L.Layer;
}
