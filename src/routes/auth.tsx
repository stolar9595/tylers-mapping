import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2, LogIn } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { oauthReturnPath } from "@/lib/oauth-return-path";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => s['next'] === undefined ? {} : { next: oauthReturnPath(s['next']) },
  head: () => ({
    meta: [
      { title: "Sign in — GIS Map Viewer Accounts" },
      {
        name: "description",
        content:
           "Sign in to save and share maps, or complete first-account administrator setup for the GIS Map Viewer.",
      },
      { property: "og:title", content: "Sign in — GIS Map Viewer Accounts" },
      {
        property: "og:description",
        content: "Save and share your GIS maps and claim first-account administrator access after confirming your email.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const next = Route.useSearch().next ?? "/catalog";
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ href: next });
    });
  }, [navigate, next]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: new URL(next, window.location.origin).href },
        });
        if (err) throw err;
        if (data.session) navigate({ href: next });
        else setMessage("Check your email to confirm your account, then sign in. First-account admin setup is on the dataset catalog page.");
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        navigate({ href: next });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: new URL(next, window.location.origin).href,
    });
    if (result.error) {
      setError("Google sign-in failed. Try again.");
      return;
    }
    if (result.redirected) return;
    navigate({ href: next });
  }

  return (
    <div className="dark flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="w-full max-w-sm">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to map
        </Link>

        <div className="mt-4 rounded-xl border border-border bg-card p-5 shadow-lg">
          <h1 className="text-lg font-bold tracking-tight">
            {mode === "signin" ? "Sign in" : "Create an account"}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Save your maps and complete account setup.
          </p>

          <form onSubmit={submit} className="mt-4 space-y-2.5">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-label="Email"
              className="w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-ring"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              aria-label="Password"
              className="w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-ring"
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
            {message && <p className="text-xs text-primary">{message}</p>}
            <Button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {mode === "signin" ? "Sign in" : "Sign up"}
            </Button>
          </form>

          <Button variant="outline"
            type="button"
            onClick={google}
            className="mt-2.5 w-full rounded-md border border-input px-3 py-2 text-sm font-medium hover:bg-accent"
          >
            Continue with Google
          </Button>

          <Button variant="ghost"
            type="button"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            className="mt-3 w-full text-center text-xs text-muted-foreground hover:text-foreground"
          >
            {mode === "signin"
              ? "No account? Create one"
              : "Already have an account? Sign in"}
          </Button>
        </div>
      </div>
    </div>
  );
}
