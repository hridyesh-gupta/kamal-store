import { Spinner } from "@/components/ui/spinner";

// Fills the admin content area (the admin layout header stays visible) so pages
// don't feel laggy while their data loads.
export default function Loading() {
  return (
    <div className="flex items-center justify-center py-24 text-black">
      <Spinner />
    </div>
  );
}
