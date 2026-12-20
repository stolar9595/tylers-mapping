import { zipSync, strToU8 } from "fflate";

export const KML_FIXTURE = `<?xml version="1.0"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>Home</name><ExtendedData><Data name="category"><value>Test</value></Data></ExtendedData><Point><coordinates>-97,49,0</coordinates></Point></Placemark>
<Placemark><name>Road</name><LineString><coordinates>-97,49 -96,50</coordinates></LineString></Placemark>
<Placemark><name>Park</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-97,49 -96,49 -96,50 -97,49</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
</Document></kml>`;

// Minimal ESRI point and dBASE records, independent of the production converters.
export function pointShape(x = -97, y = 49): Uint8Array {
  const bytes = new Uint8Array(128);
  const view = new DataView(bytes.buffer);
  view.setInt32(0, 9994);
  view.setInt32(24, 64);
  view.setInt32(28, 1000, true);
  view.setInt32(32, 1, true);
  for (const offset of [36, 52]) view.setFloat64(offset, x, true);
  for (const offset of [44, 60]) view.setFloat64(offset, y, true);
  view.setInt32(100, 1);
  view.setInt32(104, 10);
  view.setInt32(108, 1, true);
  view.setFloat64(112, x, true);
  view.setFloat64(120, y, true);
  return bytes;
}

export function pointAttributes(): Uint8Array {
  const bytes = new Uint8Array(87);
  const view = new DataView(bytes.buffer);
  bytes[0] = 3;
  view.setUint32(4, 1, true);
  view.setUint16(8, 65, true);
  view.setUint16(10, 21, true);
  bytes.set(strToU8("NAME"), 32);
  bytes[43] = 67;
  bytes[48] = 20;
  bytes[64] = 13;
  bytes.fill(32, 65, 86);
  bytes.set(strToU8("Home"), 66);
  bytes[86] = 26;
  return bytes;
}

export function shapeZip(extra: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({ "places.shp": pointShape(), "places.dbf": pointAttributes(), ...extra });
}

export function deviceFile(name: string, bytes: Uint8Array): File {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], name);
}
