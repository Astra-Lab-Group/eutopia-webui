import { declareSurface, contributionsOf, slots } from "./slots";

// The interface's shell. It declares the places (the slot contract as data) and renders the
// conversation. It decides nothing on the user's behalf and infers no state beyond the
// stream: what it shows is what the interface server pushed.

declareSurface();

export function App() {
  const declared = slots();
  const main = contributionsOf("main");
  return (
    <main style={{ maxWidth: "var(--content-max-width)", margin: "0 auto", padding: "var(--space-lg)" }}>
      <h1 style={{ fontSize: "var(--font-size-h1)", fontWeight: 600, letterSpacing: "-0.02em" }}>
        Eutopia
      </h1>
      <p style={{ color: "var(--color-text-muted)" }}>
        {declared.length} slots declared · {main.length} contributions to main
      </p>
    </main>
  );
}
