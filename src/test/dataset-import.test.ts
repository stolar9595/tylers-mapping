import { expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { readDatasetFile } from "../lib/dataset-file";
import {
  deviceFile,
  KML_FIXTURE,
  pointAttributes,
  pointShape,
  shapeZip,
} from "./fixtures/dataset-import";

async function rejected(file: File): Promise<boolean> {
  try {
    await readDatasetFile(file);
    return false;
  } catch {
    return true;
  }
}

test("KML imports points, lines, polygons and placemark attributes", async () => {
  const result = await readDatasetFile(new File([KML_FIXTURE], "places.kml"));
  if (result.type !== "FeatureCollection") throw new Error("Expected collection");
  expect(result.features.length).toBe(3);
  const point = result.features[0];
  if (point?.geometry?.type !== "Point") throw new Error("Expected point");
  expect(point.geometry.coordinates[0]).toBe(-97);
  expect(point.geometry.coordinates[1]).toBe(49);
  expect(point.properties?.["name"]).toBe("Home");
  expect(point.properties?.["category"]).toBe("Test");
  expect(result.features[1]?.geometry?.type).toBe("LineString");
  expect(result.features[2]?.geometry?.type).toBe("Polygon");
});

test("KML rejects malformed XML and files without map features", async () => {
  for (const text of [
    "<kml><Placemark></kml>",
    "<kml/>",
    "<html/>",
    "<kml><NetworkLink><Link><href>https://example.test/private</href></Link></NetworkLink></kml>",
    '<!DOCTYPE kml [<!ENTITY x "secret">]><kml/>',
  ]) {
    expect(await rejected(new File([text], "bad.kml"))).toBe(true);
  }
});

test("zipped shapefiles retain geometry and DBF attributes", async () => {
  const result = await readDatasetFile(deviceFile("places.zip", shapeZip()));
  if (result.type !== "FeatureCollection") throw new Error("Expected collection");
  expect(result.features.length).toBe(1);
  const feature = result.features[0];
  if (feature?.geometry?.type !== "Point") throw new Error("Expected point");
  expect(feature.geometry.coordinates[0]).toBe(-97);
  expect(feature.geometry.coordinates[1]).toBe(49);
  expect(feature.properties?.["NAME"]).toBe("Home");
});

test("ZIPs combine multiple shapefiles in folders with uppercase extensions", async () => {
  const zip = zipSync({
    "one/PLACES.SHP": pointShape(),
    "one/PLACES.DBF": pointAttributes(),
    "two/places.shp": pointShape(-96, 50),
    "two/places.dbf": pointAttributes(),
  });
  const result = await readDatasetFile(deviceFile("places.ZIP", zip));
  if (result.type !== "FeatureCollection") throw new Error("Expected collection");
  expect(result.features.length).toBe(2);
});

test("shapefile PRJ reprojects Web Mercator into longitude and latitude", async () => {
  const prj =
    'PROJCS["WGS 84 / Pseudo-Mercator",GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Mercator_1SP"],PARAMETER["central_meridian",0],PARAMETER["scale_factor",1],PARAMETER["false_easting",0],PARAMETER["false_northing",0],UNIT["metre",1],EXTENSION["PROJ4","+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs"]]';
  const zip = shapeZip({
    "places.shp": pointShape(-10797990.606947536, 6274861.394006576),
    "places.prj": strToU8(prj),
  });
  const result = await readDatasetFile(deviceFile("projected.zip", zip));
  if (result.type !== "FeatureCollection") throw new Error("Expected collection");
  const point = result.features[0]?.geometry;
  if (point?.type !== "Point") throw new Error("Expected point");
  expect(point.coordinates[0]).toBeCloseTo(-97, 5);
  expect(point.coordinates[1]).toBeCloseTo(49, 5);
});

test("ZIP rejects missing companions, non-shapefile archives and invalid projections", async () => {
  for (const zip of [
    zipSync({ "places.shp": pointShape() }),
    zipSync({ "readme.txt": strToU8("not a dataset") }),
    shapeZip({ "places.prj": strToU8("not a projection") }),
    shapeZip({ "places.shp": pointShape(1000000, 2000000) }),
    strToU8("not a zip"),
  ]) {
    expect(await rejected(deviceFile("bad.zip", zip))).toBe(true);
  }
});

test("device imports enforce the existing 10 MB file limit", async () => {
  expect(await rejected(deviceFile("big.kml", new Uint8Array(10 * 1024 * 1024 + 1)))).toBe(true);
});

test("ZIP expansion is bounded at 50 MB even for ignored files", async () => {
  const zip = shapeZip({ "ignored.bin": new Uint8Array(50 * 1024 * 1024 + 1) });
  expect(await rejected(deviceFile("large.zip", zip))).toBe(true);
});

test("shared device reader still imports GeoJSON and CSV", async () => {
  const csv = await readDatasetFile(new File(["name,lat,lng\nHome,49,-97"], "places.csv"));
  const json = await readDatasetFile(new File([JSON.stringify(csv)], "places.geojson"));
  if (json.type !== "FeatureCollection") throw new Error("Expected collection");
  expect(json.features.length).toBe(1);
});
