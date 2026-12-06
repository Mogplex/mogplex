"use client";

import { Book, Check, Trash } from "iconoir-react";
import { isRegistrySkillInstalled } from "@/lib/skills-registry/installed";
import { useSkillCatalog } from "@/hooks/use-skill-catalog";
import { SkeletonList } from "@/components/skeleton-list";
import { EmptyState } from "@/components/kit/empty-state";
import { ListRow } from "@/components/kit/list-row";
import { Panel, PanelBody, PanelHead } from "@/components/kit/panel";
import { Button } from "@/components/ui/button";
import { formatSkillScope } from "@/lib/skills";
import type { Skill, RegistrySkill, VercelDoc } from "./skills-section-types";
import { formatInstalls } from "./skills-section-types";

interface BrowseTabProps {
  compact?: boolean;
  search: string;
  setSearch: (v: string) => void;
  fetchRegistry: (q?: string) => void;
  loading: boolean;
  registry: RegistrySkill[];
  registryError: string | null;
  setRegistryError: (v: string | null) => void;
  installingRegistryId: string | null;
  installFromRegistry: (rs: RegistrySkill) => void;
  /** Lower-cased names already in the library; those rows read Installed. */
  installedNames?: Set<string>;
}

// Desktop: name and "source · description" on one baseline. Phone: stacked,
// the installs under the name, no leading icon.
const REGISTRY_ROW =
  "lg:[&_.app-list-row-main]:flex-row lg:[&_.app-list-row-main]:justify-start lg:[&_.app-list-row-main]:items-baseline lg:[&_.app-list-row-main]:gap-3 lg:[&_.app-list-row-title]:max-w-[280px] lg:[&_.app-list-row-title]:flex-none max-lg:[&_.app-list-row-lead]:hidden [&_.app-list-row-meta]:gap-4";

export function BrowseTab({
  compact,
  search,
  setSearch,
  fetchRegistry,
  loading,
  registry,
  registryError,
  setRegistryError,
  installingRegistryId,
  installFromRegistry,
  installedNames = new Set<string>(),
}: BrowseTabProps) {
  if (compact) {
    return (
      <>
        <div className="flex gap-1 p-1 border-b border-border">
          <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && fetchRegistry(search)} placeholder="SEARCH SKILLS.SH..." className="flex-1 px-2 py-1 bg-input text-foreground text-[11px] border border-border" />
          <button onClick={() => fetchRegistry(search)} className="px-2 py-1 bg-secondary text-[11px] text-muted-foreground border border-border hover:text-foreground">Find</button>
        </div>
        <div className="flex-1 overflow-auto p-2 space-y-1">
          {loading && <SkeletonList label="Searching skills" rowClassName="h-10" />}
          {!loading && registry.length === 0 && <div className="text-muted-foreground text-[11px]">No skills found</div>}
          {registryError && <div className="text-destructive text-[11px]">{registryError} <button onClick={() => { setRegistryError(null); fetchRegistry(); }} className="underline">Retry</button></div>}
          {registry.map((rs, i) => (
            <div key={rs.id || i} className="border border-border p-2 group">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-foreground text-[11px] font-medium truncate">{rs.name}</div>
                  <div className="text-muted-foreground text-[11px] truncate">{rs.source}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-muted-foreground">{formatInstalls(rs.installs)}</span>
                  {isRegistrySkillInstalled(installedNames, rs) ? (
                    <span className="text-[11px] text-muted-foreground">Installed</span>
                  ) : (
                    <button onClick={() => installFromRegistry(rs)} disabled={installingRegistryId === rs.id} className="text-[11px] px-2 py-1 bg-primary text-primary-foreground rounded hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60">
                      {installingRegistryId === rs.id ? "Adding..." : "Add"}
                    </button>
                  )}
                </div>
              </div>
              {rs.description && <div className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{rs.description}</div>}
            </div>
          ))}
        </div>
        <div className="p-2 border-t border-border text-[11px] text-muted-foreground">
          <a href="https://skills.sh" target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">Browse more at skills.sh</a>
        </div>
      </>
    );
  }

  return (
    <Panel flush data-testid="skills-browse">
      <PanelHead meta={search ? `Results for “${search}”` : "Sorted by installs"}>
        {search ? "skills.sh" : "Popular on skills.sh"}
      </PanelHead>
      <PanelBody>
        {loading && <SkeletonList label="Searching skills" className="p-2" rowClassName="h-11 rounded-lg" />}
        {registryError && (
          <EmptyState
            role="alert"
            title={registryError}
            actions={<Button type="button" variant="secondary" size="sm" onClick={() => { setRegistryError(null); fetchRegistry(); }}>Retry</Button>}
          />
        )}
        {!loading && !registryError && registry.length === 0 && <EmptyState title="No skills found" text="Try another search, or browse the full registry at skills.sh." />}
        {!loading && registry.map((rs, i) => (
          <ListRow
            key={rs.id || i}
            tall
            className={REGISTRY_ROW}
            data-testid="skills-registry-row"
            leading={<Book aria-hidden="true" className="size-3.5 text-[var(--text-4)]" />}
            title={rs.name}
            description={
              <>
                {rs.source}
                {rs.description ? <span className="hidden lg:inline"> · {rs.description}</span> : null}
                <span className="lg:hidden"> · {formatInstalls(rs.installs)} installs</span>
              </>
            }
            meta={
              <>
                <span className="hidden w-24 text-right lg:inline">{formatInstalls(rs.installs)} installs</span>
                {isRegistrySkillInstalled(installedNames, rs) ? (
                  <span className="inline-flex h-7 items-center justify-center gap-1.5 text-[var(--text-3)] max-lg:px-1.5 lg:w-[84px]" data-testid="skills-registry-installed">
                    <Check aria-hidden="true" className="size-3.5" />
                    Installed
                  </span>
                ) : (
                  <Button type="button" variant="secondary" size="sm" className="lg:w-[84px]" disabled={installingRegistryId === rs.id} onClick={() => installFromRegistry(rs)}>
                    {installingRegistryId === rs.id ? "Installing…" : "Install"}
                  </Button>
                )}
              </>
            }
          />
        ))}
      </PanelBody>
    </Panel>
  );
}

interface VercelTabProps {
  compact?: boolean;
  search: string;
  setSearch: (v: string) => void;
  fetchVercelDocs: (q?: string) => void;
  loading: boolean;
  vercelDocs: VercelDoc[];
  vercelPreview: string | null;
  vercelMarkdown: string;
  previewVercelDoc: (path: string) => void;
  installingVercelPath: string | null;
  installVercelDoc: (doc: VercelDoc) => void;
}

export function VercelTab({
  compact,
  search,
  setSearch,
  fetchVercelDocs,
  loading,
  vercelDocs,
  vercelPreview,
  vercelMarkdown,
  previewVercelDoc,
  installingVercelPath,
  installVercelDoc,
}: VercelTabProps) {
  if (compact) {
    return (
      <>
        <div className="flex gap-1 p-1 border-b border-border">
          <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && fetchVercelDocs(search)} placeholder="SEARCH VERCEL DOCS..." className="flex-1 px-2 py-1 bg-input text-foreground text-[11px] border border-border" />
          <button onClick={() => fetchVercelDocs(search)} className="px-2 py-1 bg-secondary text-[11px] text-muted-foreground border border-border hover:text-foreground">Find</button>
        </div>
        <div className="flex-1 overflow-auto p-2 space-y-1">
          {loading && <SkeletonList label="Searching docs" rowClassName="h-10" />}
          {!loading && vercelDocs.length === 0 && <div className="text-muted-foreground text-[11px]">No docs found</div>}
          {vercelDocs.map((doc) => (
            <div key={doc.path} className="border border-border p-2 group">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-foreground text-[11px] font-medium truncate">{doc.title}</div>
                  <div className="text-muted-foreground text-[11px] truncate">{doc.path}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={() => previewVercelDoc(doc.path)} className="text-[11px] px-2 py-1 border border-border rounded hover:bg-secondary">{vercelPreview === doc.path ? "Hide" : "Preview"}</button>
                  <button onClick={() => installVercelDoc(doc)} disabled={installingVercelPath === doc.path} className="text-[11px] px-2 py-1 bg-primary text-primary-foreground rounded hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60">
                    {installingVercelPath === doc.path ? "Installing..." : "Install"}
                  </button>
                </div>
              </div>
              {doc.description && <div className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{doc.description}</div>}
              {vercelPreview === doc.path && (
                <pre className="mt-2 p-2 bg-muted text-[11px] text-foreground font-mono overflow-auto max-h-40 whitespace-pre-wrap border border-border">{vercelMarkdown.slice(0, 2000)}{vercelMarkdown.length > 2000 ? "\n..." : ""}</pre>
              )}
            </div>
          ))}
        </div>
        <div className="p-2 border-t border-border text-[11px] text-muted-foreground">
          Powered by <a href="https://vercel.com/docs" target="_blank" rel="noopener noreferrer" className="text-accent-blue hover:underline">vercel.com/docs</a>
        </div>
      </>
    );
  }

  return (
    <Panel flush data-testid="skills-vercel">
      <PanelHead meta={<a href="https://vercel.com/docs" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--text-1)]">Powered by vercel.com/docs</a>}>
        Vercel docs
      </PanelHead>
      <PanelBody>
        {loading && <SkeletonList label="Searching docs" className="p-2" rowClassName="h-11 rounded-lg" />}
        {!loading && vercelDocs.length === 0 && <EmptyState title="No docs found" text="Try another search term." />}
        {!loading && vercelDocs.map((doc) => (
          <div key={doc.path}>
            <ListRow
              tall
              leading={<Book aria-hidden="true" className="size-3.5 text-[var(--text-4)]" />}
              title={doc.title}
              description={doc.description ? `${doc.path} · ${doc.description}` : doc.path}
              meta={
                <>
                  <Button type="button" variant="ghost" size="sm" onClick={() => previewVercelDoc(doc.path)}>
                    {vercelPreview === doc.path ? "Hide" : "Preview"}
                  </Button>
                  <Button type="button" variant="secondary" size="sm" className="w-[84px]" disabled={installingVercelPath === doc.path} onClick={() => installVercelDoc(doc)}>
                    {installingVercelPath === doc.path ? "Installing…" : "Install"}
                  </Button>
                </>
              }
            />
            {vercelPreview === doc.path && (
              <pre className="mx-3 mb-2 max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--wash)] p-3 font-mono text-xs text-[var(--text-2)]">{vercelMarkdown.slice(0, 3000)}{vercelMarkdown.length > 3000 ? "\n..." : ""}</pre>
            )}
          </div>
        ))}
      </PanelBody>
    </Panel>
  );
}

interface InstalledTabProps {
  compact?: boolean;
  search: string;
  setSearch: (v: string) => void;
  setCreating: (v: boolean) => void;
  skills: Skill[];
  loading: boolean;
  setEditing: (s: Skill) => void;
  deleteSkill: (id: string) => void;
}

export function InstalledTab({
  compact,
  search,
  setSearch,
  setCreating,
  skills,
  loading,
  setEditing,
  deleteSkill,
}: InstalledTabProps) {
  // The handle a skill answers to in any composer: /slug or $slug.
  const { skills: catalog } = useSkillCatalog();
  const handles = new Map(catalog.map(entry => [entry.id, entry.slug]));
  if (compact) {
    return (
      <>
        <div className="flex gap-1 p-1 border-b border-border">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="SEARCH..." className="flex-1 px-2 py-1 bg-input text-foreground text-[11px] border border-border" />
          <button onClick={() => setCreating(true)} className="px-2 py-1 bg-primary text-primary-foreground text-[11px] rounded">New</button>
        </div>
        <div className="flex-1 overflow-auto p-2 space-y-1">
          {loading ? <SkeletonList label="Loading skills" rowClassName="h-14 rounded-lg" /> : skills.length === 0 && (
            <div className="text-muted-foreground text-[11px]">No skills yet</div>
          )}
          {skills.map(s => (
            <div key={s.id} onClick={() => setEditing(s)} className="rounded-lg border border-border p-2 cursor-pointer hover:bg-secondary group">
              <div className="flex items-center justify-between">
                <span className="text-foreground text-[11px]">{s.name}</span>
                <button onClick={e => { e.stopPropagation(); deleteSkill(s.id); }} className="opacity-0 group-hover:opacity-100 text-destructive text-[11px]">Delete</button>
              </div>
              {s.description && <div className="text-muted-foreground text-[11px] mt-0.5">{s.description}</div>}
              <div className="flex gap-2 mt-1 text-[11px] text-muted-foreground">
                {handles.has(s.id) && <span className="font-mono text-accent-blue" title="Type this in any composer to use the skill">${handles.get(s.id)}</span>}
                <span>Scope: {formatSkillScope(s.scope)}</span>
                {s.is_public && <span className="text-accent-green">Public</span>}
                <span>{s.usage_count} uses</span>
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <Panel flush data-testid="skills-installed">
      <PanelHead meta={loading ? undefined : `${skills.length} skill${skills.length === 1 ? "" : "s"}`}>Installed</PanelHead>
      <PanelBody>
        {loading ? (
          <SkeletonList label="Loading skills" className="p-2" rowClassName="h-11 rounded-lg" />
        ) : skills.length === 0 ? (
          <EmptyState
            title="No skills yet."
            text="Install one from skills.sh or the Vercel docs, or write your own."
            actions={<Button type="button" variant="secondary" size="sm" onClick={() => setCreating(true)}>New skill</Button>}
          />
        ) : (
          skills.map(s => (
            <ListRow
              key={s.id}
              tall
              role="button"
              tabIndex={0}
              className="cursor-pointer"
              onClick={() => setEditing(s)}
              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setEditing(s); } }}
              leading={<Book aria-hidden="true" className="size-3.5 text-[var(--text-4)]" />}
              title={s.name}
              description={s.description || undefined}
              meta={
                <>
                  {handles.has(s.id) && <span data-testid="skill-handle" className="font-mono text-[var(--text-2)]" title="Type this in any composer to use the skill">${handles.get(s.id)}</span>}
                  <span className="hidden lg:inline">Scope: {formatSkillScope(s.scope)}</span>
                  {s.is_public && <span className="text-[var(--ok)]">Public</span>}
                  <span className="hidden lg:inline">{s.usage_count} uses</span>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Delete" className="rounded-md" onClick={e => { e.stopPropagation(); deleteSkill(s.id); }}>
                    <Trash aria-hidden="true" />
                  </Button>
                </>
              }
            />
          ))
        )}
      </PanelBody>
    </Panel>
  );
}
