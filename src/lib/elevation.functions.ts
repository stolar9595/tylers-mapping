import { reserveElevation } from "./elevation-budget.server";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sampleLine } from "./field";
import { fetchHeights } from "./elevation.server";

export const elevationProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .array(z.tuple([z.number().min(-85.05).max(85.05), z.number().min(-179.99).max(179.99)]))
      .min(2)
      .max(5000)
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const role = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (role.error || role.data !== true)
      throw new Error("Only a signed-in map administrator can request elevation.");
    const key = process.env["ARCGIS_ELEVATION_API_KEY"];
    if (!key) throw new Error("The server elevation key has not been configured.");
    const points = sampleLine(data);
    reserveElevation(process.env["ARCGIS_ELEVATION_DAILY_LIMIT"]);
    return fetchHeights(points, key);
  });
