import { ShieldCheck } from "lucide-react";

export function AdminSetup({ status }: { status: string | undefined }) {
  if (status !== "admin") return null;
  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-primary" role="status">
      <ShieldCheck className="h-4 w-4" /> Admin access active
    </p>
  );
}
