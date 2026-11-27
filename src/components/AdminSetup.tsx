import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function useAdminSetup(signedIn: boolean) {
  return useQuery({
    queryKey: ["admin-setup"],
    enabled: signedIn,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_setup_status");
      if (error) throw new Error("Could not check admin access. Please try again.");
      return data;
    },
  });
}

export function AdminSetup({ status }: { status: string | undefined }) {
  const queryClient = useQueryClient();
  const claim = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("claim_first_account_admin");
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-setup"] });
    },
  });

  if (status === "admin") {
    return <p className="mt-4 flex items-center gap-2 text-sm text-primary" role="status"><ShieldCheck className="h-4 w-4" /> Admin access active</p>;
  }
  if (status !== "eligible" && status !== "unconfirmed") return null;

  return (
    <section className="mt-5 border-y border-border py-4">
      <h2 className="text-sm font-semibold">First-account setup</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {status === "unconfirmed" ? "Confirm your email before claiming admin access." : "Your account is eligible to become this viewer’s first administrator."}
      </p>
      <Button size="sm" className="mt-3" disabled={status !== "eligible" || claim.isPending} onClick={() => claim.mutate()}>
        {claim.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
        Claim admin access
      </Button>
      {claim.error && <p role="alert" className="mt-2 text-sm text-destructive">{claim.error.message}</p>}
    </section>
  );
}