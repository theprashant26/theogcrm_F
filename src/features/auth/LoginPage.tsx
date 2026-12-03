import { useSearch } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { api, unwrap } from "../../api/client";
import { errorMessage } from "../../api/errors";
import type { OtpRequired } from "../../api/types";
import { useSession } from "../../app/session-context";
import { Button } from "../../design-system/Button";
import { Field } from "../../design-system/Field";
import { RedirectOnce } from "../../app/RedirectOnce";
import { FullPageLoader } from "../../design-system/Loader";
import { Logo } from "../../design-system/Logo";
import { Alert } from "../../design-system/Panel";
import { ThemeSwitch } from "../../design-system/ThemeSwitch";

export function LoginPage() {
  const session = useSession();
  const { redirect } = useSearch({ from: "/login" });
  const [challenge, setChallenge] = useState<OtpRequired | null>(null);

  if (session.status === "booting") return <FullPageLoader />;
  if (session.status === "signed_in") {
    // redirect is checked to be a same-site path by the route's validateSearch.
    return <RedirectOnce href={redirect ?? "/"} />;
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-deep p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo inverted />
        <div className="relative z-10 max-w-md">
          <p className="text-[32px] leading-tight font-semibold tracking-tight">Every lead, every follow-up, in one calm place.</p>
          <p className="mt-4 text-[15px] text-white/70">Sign in to your workspace to pick up where your team left off.</p>
        </div>
        <svg aria-hidden="true" viewBox="0 0 400 400" className="absolute -right-24 -bottom-24 w-[28rem] opacity-60">
          <circle cx="200" cy="200" r="150" fill="none" stroke="#FFFFFF" strokeOpacity=".18" strokeWidth="40" />
          <circle cx="300" cy="100" r="44" fill="#D8B062" fillOpacity=".85" />
        </svg>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <span className="lg:invisible">
            <Logo />
          </span>
          <ThemeSwitch />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          {challenge ? (
            <CodeStep challenge={challenge} onChallenge={setChallenge} onBack={() => setChallenge(null)} />
          ) : (
            <PasswordStep onChallenge={setChallenge} />
          )}
        </div>
      </main>
    </div>
  );
}

function PasswordStep({ onChallenge }: { onChallenge: (c: OtpRequired) => void }) {
  const session = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await unwrap(api.POST("/api/v1/auth/login", { body: { email, password } }));
      if ("access_token" in result) session.signedIn(result.access_token);
      else onChallenge(result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Sign in</h1>
        <p className="mt-1 text-[15px] text-muted">Use the email your workspace admin added you with.</p>
      </div>
      {error && <Alert>{error}</Alert>}
      <Field label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Button type="submit" busy={busy} disabled={!email || !password} className="h-11">
        Sign in
      </Button>
    </form>
  );
}

function CodeStep({
  challenge,
  onChallenge,
  onBack,
}: {
  challenge: OtpRequired;
  onChallenge: (c: OtpRequired) => void;
  onBack: () => void;
}) {
  const session = useSession();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function verify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await unwrap(
        api.POST("/api/v1/auth/login/verify", { body: { challenge_id: challenge.challenge_id, code } }),
      );
      session.signedIn(result.access_token);
    } catch (err) {
      setError(errorMessage(err));
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      const next = await unwrap(api.POST("/api/v1/auth/login/resend", { body: { challenge_id: challenge.challenge_id } }));
      onChallenge(next);
      setNotice("A new code is on its way.");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const where = challenge.channels.includes("whatsapp") ? "by email and WhatsApp" : `to ${challenge.email_masked}`;
  return (
    <form onSubmit={verify} className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Enter your code</h1>
        <p className="mt-1 text-[15px] text-muted">We sent a 6-digit code {where}. It expires in {Math.round(challenge.expires_in / 60)} minutes.</p>
      </div>
      {error && <Alert>{error}</Alert>}
      {notice && !error && <Alert tone="info">{notice}</Alert>}
      <Field
        label="Code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        className="[&_input]:text-center [&_input]:text-xl [&_input]:tracking-[0.5em]"
      />
      <Button type="submit" busy={busy} disabled={code.length !== 6} className="h-11">
        Verify and sign in
      </Button>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={resend} className="font-medium text-primary underline-offset-4 hover:underline">
          Send a new code
        </button>
        <button type="button" onClick={onBack} className="text-muted underline-offset-4 hover:text-ink hover:underline">
          Use a different account
        </button>
      </div>
    </form>
  );
}
