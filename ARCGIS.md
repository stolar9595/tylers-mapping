# Elevation setup for Tylers Mapping

Public layers, GPS, downloaded field maps, spatial filtering and NASA imagery work independently of this key. Elevation profiles are optional and can incur charges.

1. Sign in to [ArcGIS Location Platform](https://location.arcgis.com/). Open **Developer credentials** and create an **API key credential**. If the account opens ArcGIS Online, use **Content → My content → New item → Developer credentials → API key credentials**.
2. Use a descriptive name such as *Tylers Mapping elevation*. Grant only **Elevation** (`premium:user:elevation`). Leave private items and other privileges unselected. Choose an expiration date and review the account's usage and billing settings. Browser referrer restrictions can reject server requests because this integration runs on the server.
3. Generate and copy the key directly into a secret manager. Keep it out of chat, tracked files, browser code, screenshots and URLs. Do not use a `VITE_` prefix.
4. For development, enter the value for **ARCGIS_ELEVATION_API_KEY** in the Codex cloud environment's secret settings. Review and save the draft. Its HTTPS destination is `elevation-api.arcgis.com`. Publish the configuration for future cloud tasks when ready.
5. For deployment, configure the same secret name on the **TanStack Start server runtime** that handles the map app. Use a separate production key. A Codex secret does not carry over to the deployed site. A Supabase Edge Function secret alone does not configure this server. Restart or redeploy after changing runtime secrets as required by your host.
6. Sign in as the map administrator, zoom to street level and finish a short line with **Distance**. In **Field tools**, select the line and choose **Request elevation** once. This sends 32 sampled locations to Esri. Check the chart and the usage dashboard. The profile is temporary and is excluded from saved maps.

If access fails, check admin status, expiration, Elevation privilege, server secret availability and HTTPS access to the service. Revoke any key that has been exposed. Never share a key to troubleshoot an error.

## Elevation usage safeguards

Only signed-in administrators can request a profile. Each request requires confirmation and sends 32 points. The server counts attempts before contacting Esri, including unsuccessful calls. It allows one attempt per 10 seconds and defaults to 30 attempts (960 sampled points) per UTC day per running server instance. Set the server variable `ARCGIS_ELEVATION_DAILY_LIMIT` to a positive integer to adjust it, or `0` to disable requests.

Restarts and additional server instances have independent counters. This safeguard cannot enforce an account-wide spending cap. Check the ArcGIS dashboard for actual usage, billing terms and available alerts. Revoke the credential in ArcGIS to stop all use of that key.
