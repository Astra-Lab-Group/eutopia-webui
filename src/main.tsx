import { StrictMode, useEffect, useState } from "react";
import { rpc } from "./api";
import { onConnectionLost } from "./stream";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import { App } from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("eutopia-webui: no #root element in the document");

function Admission() {
  const [admitted, setAdmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => onConnectionLost(() => {
    setAdmitted(false);
    setError("Connection lost. Please sign in again.");
  }), []);
  if (admitted) return <App />;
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
        const result = await rpc("access-login", { username: fields.get("username"), password: fields.get("password") });
        if (result !== "admitted") throw Error("not admitted");
        setAdmitted(true);
      } catch {
        setError(window.isSecureContext ? "Sign-in failed." : "Use HTTPS to sign in.");
      } finally {
        (form.elements.namedItem("password") as HTMLInputElement).value = "";
        setBusy(false);
      }
    }}>
      <label htmlFor="username">Username</label>
      <input required className="u-composer-input" id="username" name="username" autoComplete="username" />
      <label htmlFor="password">Password</label>
      <input required className="u-composer-input" id="password" name="password" type="password" autoComplete="current-password" />
      {error && <div role="alert" style={{ color: "var(--color-error)" }}>{error}</div>}
      <button data-action="login" disabled={busy} className="u-btn-primary">Sign in</button>
    </form>
  </main>;
}

createRoot(root).render(
  <StrictMode>
    <Admission />
  </StrictMode>,
);
