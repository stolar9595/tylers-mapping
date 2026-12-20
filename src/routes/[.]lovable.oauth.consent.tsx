import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/.lovable/oauth/consent")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id)
      throw new Error("This connection request is missing its authorization ID.");
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error("Could not check your sign-in. Please try again.");
    if (!data.session)
      throw redirect({
        to: "/auth",
        search: { next: location.pathname + location.searchStr + location.hash },
      });
  },
  loaderDeps: ({ search }) => ({ authorizationId: search.authorization_id }),
  loader: async ({ deps }) => {
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(deps.authorizationId);
    if (error)
      throw new Error(
        "This connection request is invalid or expired. Start the connection again in your assistant.",
      );
    if (data && "redirect_url" in data) throw redirect({ href: data.redirect_url });
    if (!data) throw new Error("The connection service returned no request details.");
    const { data: account } = await supabase.auth.getUser();
    return { details: data, email: account.user?.email ?? "Signed-in account" };
  },
  head: () => ({
    meta: [
      { title: "Connect an assistant — GIS Map Viewer" },
      {
        name: "description",
        content:
          "Approve or cancel an assistant's read-only access to your GIS dataset catalog and saved maps.",
      },
      { property: "og:title", content: "Connect an assistant — GIS Map Viewer" },
      {
        property: "og:description",
        content: "Review assistant access to your GIS Map Viewer account.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  pendingComponent: () => (
    <main className="dark min-h-dvh bg-background p-8 text-foreground">
      Loading connection request…
    </main>
  ),
  errorComponent: ({ error }) => (
    <main className="dark min-h-dvh bg-background p-8 text-foreground">
      <h1 className="text-xl font-semibold">Connection unavailable</h1>
      <p role="alert" className="mt-3 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Could not load this connection request."}
      </p>
      <Link to="/" className="mt-4 inline-block text-primary">
        Back to map
      </Link>
    </main>
  ),
  notFoundComponent: () => (
    <main className="dark min-h-dvh bg-background p-8 text-foreground">
      Connection request not found.
    </main>
  ),
  component: ConsentPage,
});

function ConsentPage() {
  const { details, email } = Route.useLoaderData();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = details.client.name ?? "Your assistant";
  async function decide(approve: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = approve
        ? await supabase.auth.oauth.approveAuthorization(authorization_id)
        : await supabase.auth.oauth.denyAuthorization(authorization_id);
      if (result.error)
        throw new Error(
          approve ? "Approval failed. Please try again." : "Cancellation failed. Please try again.",
        );
      const target = result.data?.redirect_url;
      if (!target)
        throw new Error(
          "The connection service returned no destination. Start the connection again.",
        );
      window.location.assign(target);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not complete this connection.");
      setBusy(false);
    }
  }
  async function switchAccount() {
    const { error: failure } = await supabase.auth.signOut();
    if (failure) {
      setError("Could not sign out. Please try again.");
      return;
    }
    window.location.assign(
      `/auth?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
    );
  }
  return (
    <main className="dark flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground">
      <section className="w-full max-w-lg rounded-lg border border-border bg-card p-6 shadow-lg">
        <h1 className="break-words text-xl font-semibold">
          Connect {name} to Remix of Tyler's Mapping
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">This lets {name} use this app as you.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="break-all">{email}</span>
          <Button variant="ghost" size="sm" disabled={busy} onClick={switchAccount}>
            Switch account
          </Button>
        </div>
        <p className="mt-3 break-all text-xs text-muted-foreground">
          Client redirect: {details.redirect_uri}
        </p>
        <ul className="mt-5 list-disc space-y-2 pl-5 text-sm">
          {details.scope
            .split(" ")
            .filter(Boolean)
            .map((scope) => (
              <li key={scope}>
                {scope === "openid"
                  ? "Identify your account"
                  : scope === "email"
                    ? "Share your email address"
                    : scope === "profile"
                      ? "Share your basic profile"
                      : `Additional permission requested: ${scope}`}
              </li>
            ))}
          <li>Browse public GIS dataset names and service URLs</li>
          <li>Read your saved maps' names, layers, drawing counts and views</li>
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">
          This does not bypass this app's permissions or backend policies. These tools cannot edit,
          delete or share maps.
        </p>
        {error && (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button disabled={busy} onClick={() => decide(true)}>
            {busy ? "Please wait…" : "Approve connection"}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => decide(false)}>
            Cancel connection
          </Button>
        </div>
      </section>
    </main>
  );
}
