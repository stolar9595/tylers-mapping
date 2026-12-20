import { useQuery } from "@tanstack/react-query";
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
