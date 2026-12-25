// The settings surface: the deployment's configuration, one section per component
// (docs/reference/webui.md §Settings show the deployment's configuration).
//
// Edits are staged as drafts and written on one Save per section: a save sends every
// changed field through config/set, then re-reads config/describe and shows the answer. A
// save the harness did not accept keeps the drafts; leaving the section discards them.
// A credential is shown as set or unset and is never pre-filled.

import { useCallback, useEffect, useMemo, useState } from "react";
import { configDescribe, configSet } from "./api";
import {
  describeConfig,
  hashForSection,
  isCredentialField,
  sectionFromHash,
  type ConfigSection,
  type DescribedComponent,
} from "./config";
import { draftState, planDrafts, seedDrafts, type Drafts } from "./drafts";
import { SlotView } from "./slotview";

function SectionForm({ section, onChanged }: { section: ConfigSection; onChanged: () => void }) {
  const [drafts, setDrafts] = useState<Drafts>(() => seedDrafts(section.fields));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState<Record<string, string>>({});

  // The describe answer is the source of truth: when it changes, re-seed the drafts.
  // Leaving the section drops every draft (the page is the unit of a save).
  const signature = JSON.stringify(section.fields);
  useEffect(() => {
    setDrafts(seedDrafts(section.fields));
  }, [section.id, signature]);

  const plan = useMemo(() => planDrafts(section.fields, drafts), [section.fields, drafts]);

  const save = useCallback(async () => {
    if (saving || !plan.dirty || plan.invalid) return;
    setSaving(true);
    setFailed(false);
    const refusedNow: Record<string, string> = {};
    try {
      for (const write of plan.writes) {
        try {
          await configSet(section.id, write.key, write.value);
        } catch (e: unknown) {
          refusedNow[write.key] = String(e);
        }
      }
      setRefused(refusedNow);
      if (Object.keys(refusedNow).length > 0) {
        // A save the harness did not accept keeps every draft.
        setFailed(true);
        return;
      }
      onChanged();
    } finally {
      setSaving(false);
    }
  }, [plan, saving, section.id, onChanged]);

  const blocked = !plan.dirty || plan.invalid || saving;

  return (
    <section data-component={section.id} style={{ margin: "var(--space-lg) 0" }}>
      <h3 style={{ fontSize: "var(--font-size-body)", fontWeight: 500, margin: 0 }}>{section.id}</h3>
      <ul style={{ listStyle: "none", padding: 0, margin: "var(--space-sm) 0" }}>
        {section.fields.map((f) => {
          const state = draftState(f, drafts.get(f.key));
          const credential = isCredentialField(f.key);
          return (
            <li
              key={f.key}
              data-field={f.key}
              style={{ display: "flex", gap: "var(--space-sm)", padding: "var(--space-sm) 0" }}
            >
              <label style={{ minWidth: "10rem", color: "var(--color-text-muted)" }}>{f.key}</label>
              {credential ? (
                <input
                  type="password"
                  autoComplete="off"
                  value={state.text}
                  placeholder={state.present ? "set — type to replace" : "unset"}
                  onChange={(e) => setDrafts((d) => new Map(d).set(f.key, e.target.value))}
                  className="u-composer-input"
                  style={{ flex: 1 }}
                />
              ) : (
                <input
                  value={state.text}
                  onChange={(e) => setDrafts((d) => new Map(d).set(f.key, e.target.value))}
                  className="u-composer-input"
                  style={{ flex: 1 }}
                />
              )}
              {refused[f.key] && (
                <span role="alert" style={{ color: "var(--color-error)" }}>
                  {refused[f.key]}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div style={{ display: "flex", gap: "var(--space-sm)", alignItems: "center" }}>
        <button
          type="button"
          data-action="settings-save"
          className="u-btn-primary"
          disabled={blocked}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {failed && (
          <span role="status" style={{ color: "var(--color-error)" }}>
            Not accepted — your changes are kept.
          </span>
        )}
      </div>
    </section>
  );
}

export function SettingsView() {
  const [described, setDescribed] = useState<DescribedComponent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<string>("");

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

  // A section is addressable: the hash names it, so a link to a section opens it and a
  // bookmarked one comes back to it (webui.md §Settings). The URL is read when the sections
  // arrive — before that there is nothing to validate it against — and written when a reader
  // picks a section, so the address always says which one is showing.
  const named = sectionFromHash(window.location.hash);
  useEffect(() => {
    if (sections.length === 0) return;
    if (named && sections.some((s) => s.id === named)) setActive(named);
    else if (!sections.some((s) => s.id === active)) setActive(sections[0].id);
  }, [sections, named, active]);

  // A reader who edits the address, or steps back to one, follows it.
  useEffect(() => {
    const follow = () => {
      const next = sectionFromHash(window.location.hash);
      if (next) setActive(next);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const pick = useCallback((id: string) => {
    setActive(id);
    if (window.location.hash !== hashForSection(id)) {
      window.history.replaceState(null, "", hashForSection(id));
    }
  }, []);

  const shown = sections.find((s) => s.id === active);

  return (
    <div data-page="settings" style={{ padding: "var(--space-lg)", overflow: "auto" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>Settings</h2>
      {error && <div style={{ color: "var(--color-error)" }}>{error}</div>}
      {/* the settings extension point: contributions over the deployment's configuration */}
      <SlotView slot="settings.section" data={{ sections: described, reload: () => void load() }} />
      {sections.length === 0 && !error && (
        <div style={{ color: "var(--color-text-muted)" }}>No deployment configuration to show.</div>
      )}
      {sections.length > 0 && (
        <div className="u-settings-body">
        <nav data-slot="settings.nav" className="u-settings-nav">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              data-action="settings-section"
              data-section={section.id}
              className={section.id === active ? "u-btn-primary" : "u-btn-secondary"}
              onClick={() => pick(section.id)}
            >
              {section.id}
            </button>
          ))}
        </nav>
        {shown && <SectionForm key={shown.id} section={shown} onChanged={() => void load()} />}
        </div>
      )}
    </div>
  );
}
