// The skills page: the catalogue of what the deployment offers.
//
// webui.md §A management page is a key of `main`: the skills page reads `skills-catalogue` and
// lists the skills by name with the summary the model reads before deciding. It shows; it does
// not load or edit — loading a skill is the model's, through its `skill` tool.

import { useCallback, useEffect, useState } from "react";
import { skillsCatalogue } from "./api";
import { skillsOf } from "./skills";
import { t, useLanguage } from "./i18n.ts";

export function SkillsView() {
  useLanguage();
  const [catalogue, setCatalogue] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCatalogue(await skillsCatalogue());
      setError(null);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const skills = skillsOf(catalogue)?.items ?? [];

  return (
    <div data-page="skills" style={{ padding: "var(--space-lg)", overflow: "auto" }}>
      <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: 600, margin: 0 }}>{t("skills.title")}</h2>
      {error && <div style={{ color: "var(--color-error)" }}>{error}</div>}
      {!error && catalogue === null && (
        <div role="status" style={{ color: "var(--color-text-muted)" }}>{t("page.loading")}</div>
      )}
      {!error && catalogue !== null && skills.length === 0 && (
        <div style={{ color: "var(--color-text-muted)" }}>
          {t("skills.none")}
        </div>
      )}
      {skills.length > 0 && (
        <ul data-slot="skills.list" style={{ listStyle: "none", padding: 0, margin: "var(--space-md) 0 0", display: "grid", gap: "var(--space-sm)" }}>
          {skills.map((skill) => (
            <li
              key={skill.name}
              data-skill={skill.name}
              style={{ border: "1px solid var(--color-border)", borderRadius: "var(--radius-md)", padding: "var(--space-md)" }}
            >
              <div style={{ fontWeight: 600 }}>{skill.name}</div>
              <div style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-small)" }}>
                {skill.summary}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
