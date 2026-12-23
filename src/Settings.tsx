// The settings surface: the deployment's configuration, one section per component
// (docs/reference/webui.md §Settings show the deployment's configuration).
//
// The surface keeps no copy of the values: it shows what config/describe answered last, and
// a change is a config/set call whose answer is shown again. A credential is shown as set
// or unset and is never pre-filled.

import { useCallback, useEffect, useState } from "react";
import { configDescribe, configSet } from "./api";
import { describeConfig, isCredentialField, type ConfigField, type DescribedComponent } from "./config";
import { SlotView } from "./slotview";

function FieldRow({
  component,
  field,
  onChanged,
}: {
  component: string;
  field: ConfigField;
  onChanged: () => void;
}) {
  // Never pre-fill a credential: the value the describe answered is a presence, not a value.
  const [draft, setDraft] = useState<string>(
    field.present === undefined ? String(field.value ?? "") : "",
  );
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const credential = isCredentialField(field.key);

  const save = useCallback(async () => {
    setSaving(true);
    setFailure("");
    try {
      await configSet(component, field.key, draft);
      onChanged();
    } catch (error) {
      setFailure(String(error));
    } finally {
      setSaving(false);
      if (credential) setDraft("");
    }
  }, [component, field.key, draft, credential, onChanged]);

  return (
    <li data-field={field.key} style={{ display: "flex", gap: "var(--space-sm)", padding: "var(--space-sm) 0" }}>
      <label style={{ minWidth: "10rem", color: "var(--color-text-muted)" }}>{field.key}</label>
      {credential ? (
        <input
          type="password"
          autoComplete="off"
          value={draft}
          placeholder={field.present ? "set — type to replace" : "unset"}
          onChange={(e) => setDraft(e.target.value)}
          className="u-composer-input"
          style={{ flex: 1 }}
        />
      ) : (
        <input value={draft} onChange={(e) => setDraft(e.target.value)} className="u-composer-input" style={{ flex: 1 }} />
      )}
      <button type="button" className="u-btn-secondary" disabled={saving || draft === ""} onClick={() => void save()}>
        {saving ? "Saving…" : "Save"}
      </button>
      {failure && <span role="alert" style={{ color: "var(--color-error)" }}>{failure}</span>}
    </li>
  );
}

export function SettingsView() {
  const [described, setDescribed] = useState<DescribedComponent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const reply = await configDescribe();
      // The reply is the list, or an object carrying it as `components`.
      const list = Array.isArray(reply) ? reply : (reply?.components ?? []);
      setDescribed(list);
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sections = describeConfig(described);

  return (
    <div data-page="settings" style={{ padding: "var(--space-lg)", overflow: "auto" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>Settings</h2>
      {error && <div style={{ color: "var(--color-error)" }}>{error}</div>}
      {/* the settings extension point: contributions over the deployment's configuration */}
      <SlotView slot="settings.section" data={{ sections: described, reload: () => void load() }} />
      {sections.length === 0 && !error && (
        <div style={{ color: "var(--color-text-muted)" }}>No deployment configuration to show.</div>
      )}
      {sections.map((section) => (
        <section key={section.id} data-component={section.id} style={{ margin: "var(--space-lg) 0" }}>
          <h3 style={{ fontSize: "var(--font-size-body)", fontWeight: 500, margin: 0 }}>{section.id}</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: "var(--space-sm) 0" }}>
            {section.fields.map((f) => (
              <FieldRow key={f.key} component={section.id} field={f} onChanged={() => void load()} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
