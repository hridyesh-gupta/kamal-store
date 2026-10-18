import { cn } from "@/lib/utils";

// Form primitives for the admin. Styled with the soft --admin-* tokens so they
// match the dashboard shell and follow the light/dark toggle. (Only admin
// screens use these; the storefront has its own markup.)
export const inputClasses =
  "w-full rounded-xl border border-[var(--admin-border)] bg-[var(--admin-bg)] px-3 py-2 text-sm text-[var(--admin-text)] outline-none transition-colors focus:border-[#ff90e8]";

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label htmlFor={htmlFor} className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-[var(--admin-text)]">
        {label}
      </span>
      {children}
      {hint && (
        <span className="mt-1.5 block text-xs text-[var(--admin-muted)]">
          {hint}
        </span>
      )}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClasses, props.className)} />;
}

export function Textarea(
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement>
) {
  return <textarea {...props} className={cn(inputClasses, props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(inputClasses, "cursor-pointer", props.className)}
    />
  );
}

export function CheckboxRow({
  name,
  label,
  defaultChecked,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--admin-text)]">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="h-4 w-4 cursor-pointer rounded border border-[var(--admin-border)] accent-[#ff90e8]"
      />
      {label}
    </label>
  );
}
