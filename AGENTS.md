<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules
- Keep geographic defaults, place-search bias and catalog prioritization in the SSR-safe geographic-preference module; apply defaults only to new maps. Why: keep regional behaviour consistent without rewriting saved or shared maps.
- Dataset catalog is publicly readable (anon SELECT); writes are admin-only via has_role. Why: user chose a public viewer.
- Saved maps live in `map_sessions` (state jsonb: basemap, overlays, drawings, view); owners manage via RLS, `is_public` enables read-only share links at `/?map=<id>`; nobody but the owner reads the table, and a shared map is opened only through `get_shared_map(id)`, which returns name, state and sharing flags. Why: per-account sessions + sharing without exposing collection labels or owners.
- Embeds render at `/embed/<id>`, a read-only route that shows a public map with the legend and no editing tools; saved maps are grouped by an optional `collection` text on `map_sessions`. Why: other sites can show a map without exposing the editor, and grouping needs no extra table.
- Map sessions are read/written from the browser Supabase client (RLS enforces ownership). Why: simple, no server state needed.
- Measurement math lives in `src/lib/measure.ts` with tests in `src/test/` (run `bun test src/test`). Why: logic the user relies on.
- No function or policy may grant a role to its caller; self-service admin claiming is retired and admins are added only by a direct database change. Why: any sign-up path to admin lets a stranger take over the catalog.
- Admin-access integration tests execute the production migrations in isolated PGlite PostgreSQL with synthetic accounts. Why: test the actual permission boundary without touching real accounts.
- MCP uses SDK-generated TanStack routes and OAuth client-claim verification; all database tools use a lazy caller-scoped client and own-map filters. Why: preserve identity and RLS without exposing browser sessions or widening public access.
- Browser-local tools use useWebMCP in their owning screens, shared UI actions, and static fail-open telemetry; omit consequential actions. Why: keep screen permissions and tool lifetimes aligned with the normal UI.
- Sign-in validates local return paths once and preserves them through password, email confirmation and existing social providers. Why: consent requests must survive every offered login method without open redirects.
- Map controls use a shared responsive wrapper: a left drawer below 768px or on portrait screens below 1024px, existing floating panels otherwise; navigation stays on the map. Why: keep portrait maps unobstructed without changing desktop workflows.
- Current location is requested only on a user click in the browser; its marker is transient. Why: avoid unsolicited permission prompts and storing device location as map data.
- Catalog device files are normalized to GeoJSON, uploaded only on confirmed form submission to a private bucket, and readable by visitors only while referenced in the public catalog; storage writes stay admin-only. Why: preserve public map compatibility without exposing unlisted files or device folders.
- Both device pickers use the shared local dataset reader with lazy-loaded KML/shapefile converters and bounded ZIP expansion. Why: keep format validation and conversion consistent without uploading originals or fetching KML links.
- Resolve shpjs's but-unzip dependency to its bundled browser entry in Vite, without externalizing it or globally adding browser conditions. Why: its package exports omit the hosting runtime conditions, while its browser entry has no Node dependencies.
- A WMS layer link may carry a `version` query parameter, which the map passes to the WMS request instead of the link. Why: some servers accept only WMS 1.3.0.
- Background maps declare `maxNativeZoom` when the provider stops short of the map's zoom range. Why: low-resolution sources upscale instead of going blank.
- Saved-map timestamps are stamped by a database trigger on insert and update, never taken from the caller. Why: the browser writes maps directly, so any value it sends could be forged.
- The phone app (`expo/`) reads and writes saved maps only through the operations in `src/routes/api/public/maps*.ts`; `src/lib/api-schemas/map.ts` translates between the phone's map shape and the website's `state`, keeps website-only layers on a phone save, and every write is validated with `parseMapState`. Why: one stored format for both apps, and the phone can never store a map the website rejects.
- The phone app overrides react-native-svg's `css-select` to ^7 in `expo/package.json`; remove the override once react-native-svg itself requires it. Why: css-select 5 only accepts domutils 3, which has no patched release.
