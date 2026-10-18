"use client";

import { useActionState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  loginAction,
  verifyTotpAction,
  type LoginState,
} from "@/app/actions/auth-actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function AdminLoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {}
  );
  const [codeState, codeAction, codePending] = useActionState<
    LoginState,
    FormData
  >(verifyTotpAction, {});

  // The password step hands over by returning stage:"totp". We stay on the code
  // form until the code step reports a failure with no stage, which is how it
  // says "your short-lived token expired, start again with the password".
  const expired = Boolean(codeState.error) && codeState.stage === undefined;
  const showCode = state.stage === "totp" && !expired;

  if (showCode) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <form
          action={codeAction}
          className="w-full max-w-sm rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-6"
        >
          <div className="mb-1 flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#c026a0]" />
            <h1 className="text-2xl font-bold">Two-factor</h1>
          </div>
          <p className="mb-5 text-sm text-[var(--admin-muted)]">
            Enter the 6-digit code from your authenticator app.
          </p>
          <Input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="123456"
            autoFocus
            required
            className="text-center text-lg tracking-[0.3em]"
          />
          {codeState.error && (
            <p className="mt-2 text-sm font-semibold text-[#dc341e]">
              {codeState.error}
            </p>
          )}
          <Button type="submit" disabled={codePending} className="mt-4 w-full">
            {codePending ? "Checking…" : "Verify"}
          </Button>
        </form>
      </main>
    );
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <form
        action={action}
        className="w-full max-w-sm rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-panel)] p-6"
      >
        <h1 className="mb-1 text-2xl font-bold">Admin login</h1>
        <p className="mb-5 text-sm text-[var(--admin-muted)]">
          Enter your admin password to manage the store.
        </p>
        <Input
          name="password"
          type="password"
          placeholder="Password"
          autoFocus
          required
        />
        {state.error && (
          <p className="mt-2 text-sm font-semibold text-[#dc341e]">{state.error}</p>
        )}
        {codeState.error && !state.error && (
          <p className="mt-2 text-sm font-semibold text-[#dc341e]">
            {codeState.error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="mt-4 w-full">
          {pending ? "Checking…" : "Log in"}
        </Button>
      </form>
    </main>
  );
}
