import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listDatasets from "./tools/list-datasets";
import listSavedMaps from "./tools/list-saved-maps";
import getSavedMap from "./tools/get-saved-map";

const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";
export default defineMcp({
  name: "remix-of-tyler-s-mapping",
  title: "Remix of Tyler's Mapping",
  version: "0.1.0",
  instructions:
    "Browse the GIS dataset catalog and inspect the signed-in user's saved maps. All tools are read-only; map changes, uploads and sharing remain in the app. Browser-only unsaved maps and localStorage are not available through this server.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listDatasets, listSavedMaps, getSavedMap],
});
