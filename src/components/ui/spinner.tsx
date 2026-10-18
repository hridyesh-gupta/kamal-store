import { Loader2 } from "lucide-react";

// Inherits color from the parent (text-*), so it works on dark and light.
export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`h-8 w-8 animate-spin opacity-70 ${className}`} />;
}
