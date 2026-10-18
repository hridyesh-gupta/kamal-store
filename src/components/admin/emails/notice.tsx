import { CircleAlert, CircleCheck } from "lucide-react";

/** The one "that worked" / "that didn't" strip the Emails screen uses. */
export function Notice({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "bad";
  children: React.ReactNode;
}) {
  const styles = {
    ok: "bg-[#1f9d55]/15 text-[#1f9d55]",
    warn: "bg-[#ffc900]/20 text-[#8a6d00]",
    bad: "bg-[#dc341e]/10 text-[#dc341e]",
  } as const;
  return (
    <div
      className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ${styles[tone]}`}
    >
      <span className="mt-0.5 flex-shrink-0">
        {tone === "ok" ? <CircleCheck size={16} /> : <CircleAlert size={16} />}
      </span>
      <span>{children}</span>
    </div>
  );
}
