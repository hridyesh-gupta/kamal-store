"use client";

import { useState, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

export type ThemeValue = "light" | "dark";

function adminRoot(): HTMLElement | null {
  return document.querySelector(".admin-root");
}

/**
 * The admin theme's one source of truth on the client is the `data-theme`
 * attribute on `.admin-root` — both this control and the topbar's moon/sun
 * button write to it. Subscribing rather than holding a copy is what keeps
 * them in step: this control used to seed `useState` once from the server and
 * then never hear about the topbar's changes, so flipping the theme up there
 * left the segmented control still highlighting the old value.
 */
function subscribe(onChange: () => void) {
  const root = adminRoot();
  if (!root) return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * Segmented light/dark control that posts its value with the settings form.
 *
 * The admin surface also flips `.admin-root` as you click, because a theme
 * picker you can't see the effect of until after a save is a guessing game.
 * The storefront can't be previewed from in here, so that one only saves.
 */
export function ThemeToggleField({
  name,
  surface,
  defaultValue,
}: {
  name: string;
  surface: "admin" | "store";
  defaultValue: ThemeValue;
}) {
  // The store theme has nowhere live to read from, so it owns its own value.
  const [storeValue, setStoreValue] = useState<ThemeValue>(defaultValue);
  const liveAdmin = useSyncExternalStore(
    subscribe,
    () => (adminRoot()?.getAttribute("data-theme") === "dark" ? "dark" : "light"),
    () => defaultValue
  );
  const value: ThemeValue = surface === "admin" ? liveAdmin : storeValue;

  function choose(next: ThemeValue) {
    if (surface === "admin") {
      // Writing the attribute is enough — the subscription above re-renders
      // this control, and the form posts whatever it currently shows.
      adminRoot()?.setAttribute("data-theme", next);
    } else {
      setStoreValue(next);
    }
  }

  const options: { id: ThemeValue; label: string; Icon: typeof Sun }[] = [
    { id: "light", label: "Light", Icon: Sun },
    { id: "dark", label: "Dark", Icon: Moon },
  ];

  return (
    <div>
      <input type="hidden" name={name} value={value} />
      <div
        role="radiogroup"
        aria-label={surface === "admin" ? "Admin panel theme" : "Store theme"}
        className="inline-flex overflow-hidden rounded-xl border border-[var(--admin-border)]"
      >
        {options.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => choose(id)}
            className={`flex cursor-pointer items-center gap-2 px-4 py-2 text-sm font-semibold transition-colors ${
              value === id
                ? "bg-[#ff90e8] text-black"
                : "bg-[var(--admin-bg)] text-[var(--admin-muted)] hover:bg-[var(--admin-hover)]"
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
