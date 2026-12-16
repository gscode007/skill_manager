"use client";

import { useMemo, useState } from "react";
import { postJson, type InstalledData, type InstalledRow, type UninstallOutcome } from "../lib/client.ts";
import { UpdatePanel } from "./UpdatePanel.tsx";
import { Badge, Button, Empty, ErrorBox, Spinner } from "./ui.tsx";

interface Group {
  key: string;
  heading: string;
  readOnly: boolean;
  skills: InstalledRow[];
}

function groupsOf(skills: InstalledRow[]): Group[] {
  const groups = new Map<string, Group>();
  for (const s of skills) {
    const key = `${s.origin}|${s.plugin ?? ""}|${s.scope}`;
    let g = groups.get(key);
    if (!g) {
      const heading = s.origin === "plugin" ? `via plugin ${s.plugin}` : s.origin === "system" ? "bundled system skills" : s.scope;
      g = { key, heading, readOnly: s.readOnly, skills: [] };
      groups.set(key, g);
    }
    g.skills.push(s);
  }
  // Your own skills first, then plugin and system ones.
  return [...groups.values()].sort((a, b) => Number(a.readOnly) - Number(b.readOnly));
}

export function InstalledTab({ data, error, onReload, onChanged }: { data: InstalledData | null; error: string; onReload: () => Promise<void>; onChanged: (message?: string) => void }) {
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const f = filter.trim().toLowerCase();
  const tools = useMemo(
    () =>
      (data?.tools ?? []).map((t) => ({
        ...t,
        shown: f ? t.skills.filter((s) => s.name.toLowerCase().includes(f) || s.description.toLowerCase().includes(f) || (s.plugin ?? "").toLowerCase().includes(f)) : t.skills,
      })),
    [data, f],
  );

  const remove = async (s: InstalledRow) => {
    const question = s.managed
      ? `Uninstall ${s.name}? It moves to ~/.skill-manager/trash, so you can restore it.`
      : `${s.name} wasn't installed by skill-manager. Move it to ~/.skill-manager/trash anyway?`;
    if (!window.confirm(question)) return;
    setBusy(`${s.tool}|${s.path}`);
    setActionError("");
    try {
      const r = await postJson<UninstallOutcome>("/api/uninstall", { name: s.name, tool: s.tool, force: !s.managed });
      onChanged(r.status === "needs-choice" ? `${r.message} ${r.choices.join("; ")}` : r.message);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  if (error) return <div className="p-3"><ErrorBox>{error}</ErrorBox></div>;
  if (!data)
    return (
      <div className="flex items-center justify-center gap-2 p-8 text-xs text-zinc-500">
        <Spinner /> reading your skills…
      </div>
    );

  return (
    <div className="space-y-3 px-3 py-3">
      <div className="flex gap-2">
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by name, description or plugin"
          aria-label="Filter installed skills"
          className="h-7 min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 text-xs outline-none placeholder:text-zinc-400 focus:border-[var(--color-accent)] dark:border-zinc-700 dark:bg-zinc-800"
        />
        <Button variant="ghost" onClick={() => void onReload()} title="Read the skill folders again">
          Refresh
        </Button>
      </div>
      {actionError && <ErrorBox>{actionError}</ErrorBox>}

      {tools.map((t) => (
        <section key={t.tool}>
          <h2 className="sticky top-0 z-10 -mx-3 flex items-baseline gap-2 bg-zinc-50/95 px-3 py-1 text-xs font-semibold backdrop-blur dark:bg-zinc-900/95">
            {t.label}
            <span className="font-normal text-zinc-500">{t.detected ? `${f ? `${t.shown.length} of ` : ""}${t.skills.length} skills` : "not detected on this machine"}</span>
          </h2>
          {t.notes.map((n, i) => (
            <p key={i} className="text-[11px] text-zinc-500">
              {n}
            </p>
          ))}
          {groupsOf(t.shown).map((g) => (
            <details key={g.key} open={!g.readOnly || !!f} className="group mt-1">
              <summary className="cursor-pointer list-none py-1 text-[11px] text-zinc-500 select-none">
                <span className="inline-block transition group-open:rotate-90">›</span> {g.heading} · {g.skills.length}
                {g.readOnly && " · read-only"}
              </summary>
              <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
                {g.skills.map((s) => (
                  <Row
                    key={`${s.tool}|${s.path}`}
                    s={s}
                    busy={busy === `${s.tool}|${s.path}`}
                    onUpdate={() => setUpdating(s.name)}
                    onRemove={() => void remove(s)}
                  />
                ))}
              </ul>
            </details>
          ))}
        </section>
      ))}
      {f && tools.every((t) => !t.shown.length) && <Empty>No installed skill matches “{filter}”.</Empty>}

      {updating && <UpdatePanel key={updating} name={updating} onClose={() => setUpdating(null)} onChanged={onChanged} />}
    </div>
  );
}

function Row({ s, busy, onUpdate, onRemove }: { s: InstalledRow; busy: boolean; onUpdate: () => void; onRemove: () => void }) {
  return (
    <li className="group/row flex items-center gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-medium" title={s.path}>
            {s.name}
          </span>
          {s.managed && <Badge tone="accent" title="Installed by skill-manager">managed</Badge>}
          {s.linked && <Badge title="A link to a folder elsewhere">link</Badge>}
          {s.problems.length > 0 && (
            <Badge tone="warn" title={s.problems.join("; ")}>
              frontmatter
            </Badge>
          )}
        </div>
        <p className="truncate text-[11px] text-zinc-500" title={s.description}>
          {s.description || "(no description)"}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {s.source &&
          (s.source.startsWith("https://") ? (
            <a href={s.source} target="_blank" rel="noreferrer" className="px-1 text-[11px] text-zinc-500 hover:text-[var(--color-accent)] hover:underline">
              source
            </a>
          ) : (
            <span className="px-1 text-[11px] text-zinc-500" title={s.source}>
              local
            </span>
          ))}
        {s.managed && s.source?.startsWith("https://") && (
          <Button variant="ghost" onClick={onUpdate} disabled={busy}>
            Update
          </Button>
        )}
        {!s.readOnly && (
          <Button
            variant="ghost"
            onClick={onRemove}
            disabled={busy}
            // Skills you manage by hand: the button appears on hover/focus only, so 100+ rows don't shout "Uninstall".
            className={`hover:text-red-600 ${s.managed || busy ? "" : "opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"}`}
          >
            {busy ? <Spinner /> : "Uninstall"}
          </Button>
        )}
      </div>
    </li>
  );
}
