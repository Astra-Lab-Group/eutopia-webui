import { StrictMode, useEffect, useState } from "react";
import { rpc } from "./api";
import { onConnectionLost } from "./stream";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import { App } from "./App";
import { t, useLanguage } from "./i18n.ts";

const root = document.getElementById("root");
if (!root) throw new Error("eutopia-webui: no #root element in the document");

function Admission() {
  // The sign-in page speaks the reader's language too.
  useLanguage();
  // `admitted` is the answer the harness gave this connection. It does not survive a
  // reload — a reload is a new socket connection. What survives is the session cookie the
  // interface server set when the login was accepted, and the surface asks the harness to
  // resume that session (protocol.md §Admission) before showing the sign-in form. A cookie
  // the harness no longer honours leaves the form as the answer.
  const [admitted, setAdmitted] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => onConnectionLost(() => {
    setAdmitted(false);
    setChecking(false);
    setError(t("app.connectionLost"));
  }), []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await rpc<string>("access-resume", {});
        if (!cancelled && result === "admitted") setAdmitted(true);
      } catch {
        // no live session to resume: the sign-in form is the answer
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);
  if (admitted) return <App />;
  if (checking) {
    return <main style={{ maxWidth: "24rem", margin: "12vh auto", padding: "var(--space-lg)", fontFamily: "var(--font-body)" }}>
      <h1>Eutopia</h1>
      <p role="status" style={{ color: "var(--color-text-muted)" }}>{t("app.restoring")}</p>
    </main>;
  }
  return <main style={{ maxWidth: "24rem", margin: "12vh auto", padding: "var(--space-lg)", fontFamily: "var(--font-body)" }}>
    <h1>Eutopia</h1>
    <form method="post" style={{ display: "grid", gap: "var(--space-md)" }} onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const form = event.currentTarget;
      const fields = new FormData(form);
      setBusy(true);
      setError("");
      try {
        if (!window.isSecureContext) throw Error("secure connection required");
        // The harness answers the token a login issued (protocol.md §Admission). The
        // interface server stores it in an HttpOnly cookie; the surface only learns that
        // the login was accepted — it never sees the token, and has no copy to keep.
        const result = await rpc<string>("access-login", { username: fields.get("username"), password: fields.get("password") });
        if (typeof result !== "string" || result === "") throw Error("not admitted");
        setAdmitted(true);
      } catch {
        setError(window.isSecureContext ? t("app.signInFailed") : t("app.useHttps"));
      } finally {
        (form.elements.namedItem("password") as HTMLInputElement).value = "";
        setBusy(false);
      }
    }}>
      <label htmlFor="username">{t("app.username")}</label>
      <input required className="u-composer-input" id="username" name="username" autoComplete="username" />
      <label htmlFor="password">{t("app.password")}</label>
      <input required className="u-composer-input" id="password" name="password" type="password" autoComplete="current-password" />
      {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
      <button data-action="login" disabled={busy} className="u-btn-primary">{t("app.signIn")}</button>
    </form>
  </main>;
}

createRoot(root).render(
  <StrictMode>
    <Admission />
  </StrictMode>,
);
