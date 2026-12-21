import { useCallback, useEffect, useState, type ReactNode } from "react";
import { fetchSession, type Session } from "./api";
import { Brand } from "./Brand";
import { CARD, PRIMARY_BUTTON } from "./styles";

type GateState =
  | { kind: "checking" }
  | { kind: "error" }
  | { kind: "done"; session: Session };

const SIGN_IN_MESSAGES: Record<string, string> = {
  denied: "That Google account can't open this app.",
  failed: "Sign-in didn't finish. Try again.",
};

/** Shows the app only to the signed-in owner (or to anyone in demo mode). */
export function SignInGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>({ kind: "checking" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchSession().then(
      (session) => {
        if (!cancelled) setState({ kind: "done", session });
      },
      (error: unknown) => {
        console.error("Checking sign-in failed", error);
        if (!cancelled) setState({ kind: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ kind: "checking" });
    setAttempt((count) => count + 1);
  }, []);

  if (state.kind === "done" && state.session.kind === "signed-in")
    return children;

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5">
      <Brand />
      {state.kind === "checking" && (
        <p role="status" className="text-sm text-muted">
          Loading…
        </p>
      )}
      {state.kind === "error" && (
        <div role="alert" className={CARD}>
          <p className="font-semibold">Couldn't reach the app.</p>
          <p className="text-sm text-muted">
            Check your connection, then try again.
          </p>
          <button
            type="button"
            onClick={retry}
            className={`self-start ${PRIMARY_BUTTON}`}
          >
            Try again
          </button>
        </div>
      )}
      {state.kind === "done" && <SignInCard />}
    </main>
  );
}

function SignInCard() {
  const reason =
    new URLSearchParams(window.location.search).get("signin") ?? "";
  const message = SIGN_IN_MESSAGES[reason];
  return (
    <section aria-labelledby="sign-in-heading" className={CARD}>
      <h1 id="sign-in-heading" className="text-lg font-bold">
        Sign in
      </h1>
      <p className="text-sm text-muted">
        Only the owner's Google account can open this app.
      </p>
      {message !== undefined && (
        <p
          role="alert"
          className="rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          {message}
        </p>
      )}
      <a href="/api/v1/auth/google" className={`mt-2 ${PRIMARY_BUTTON}`}>
        Sign in with Google
      </a>
    </section>
  );
}
