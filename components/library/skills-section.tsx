"use client";
import { useState, useCallback, useEffect, useMemo } from "react";
import useSWR, { mutate as mutateCache } from "swr";
import { OpenNewWindow, Plus } from "iconoir-react";
import { toast } from "@/hooks/use-toast";
import { skillCatalogKey } from "@/hooks/use-skill-catalog";
import { installedSkillNames, registrySkillTag } from "@/lib/skills-registry/installed";
import { AgentsPageHead } from "@/components/agents/agents-page-head";
import { SearchField, Toolbar } from "@/components/kit/controls";
import { Page } from "@/components/kit/page-head";
import { Button } from "@/components/ui/button";
import { SkillEditor } from "./skill-editor";
import { BrowseTab, VercelTab, InstalledTab } from "./skills-tabs";
import {
  type Skill,
  type RegistrySkill,
  type VercelDoc,
  type TabType,
  encodePathSegments,
  readJsonSafely,
} from "./skills-section-types";

interface Props {
  /** Compact mode for split-pane usage */
  compact?: boolean;
}

// Throws on failure so the subnav count hides instead of reading 0.
const skillsFetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load skills");
  return res.json();
};

const SEARCH_PLACEHOLDER: Record<TabType, string> = {
  browse: "Search skills.sh…",
  vercel: "Search Vercel docs…",
  installed: "Search installed skills",
};

export function SkillsSection({ compact }: Props) {
  const [tab, setTab] = useState<TabType>("browse");
  const [registry, setRegistry] = useState<RegistrySkill[]>([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Skill | null>(null);
  const [creating, setCreating] = useState(false);
  // The default tab fetches the registry on mount.
  const [loading, setLoading] = useState(true);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [vercelDocs, setVercelDocs] = useState<VercelDoc[]>([]);
  const [vercelPreview, setVercelPreview] = useState<string | null>(null);
  const [vercelMarkdown, setVercelMarkdown] = useState("");
  const [installingRegistryId, setInstallingRegistryId] = useState<string | null>(null);
  const [installingVercelPath, setInstallingVercelPath] = useState<string | null>(null);

  const skillsKey = tab === "installed" && search
    ? `/api/skills?q=${encodeURIComponent(search)}`
    : "/api/skills";
  const { data: skills = [], mutate: mutateSkills, isLoading: skillsLoading } = useSWR<Skill[]>(skillsKey, skillsFetcher);
  const { data: allSkills = [], mutate: mutateAllSkills, isLoading: allSkillsLoading } = useSWR<Skill[]>("/api/skills", skillsFetcher);
  // Best effort: built from the same /api/skills list as the Installed tab, so
  // it is empty until that loads and sees only the newest 200 skills. Names
  // and registry tags both count (lib/skills-registry/installed.ts); an
  // untagged install whose SKILL.md name differs from the listing still reads
  // Install.
  // The phone chrome's action; memoized per the shell chrome contract.
  const newSkillAction = useMemo(
    () => (
      <Button type="button" size="sm" onClick={() => setCreating(true)}>
        <Plus aria-hidden="true" />
        New skill
      </Button>
    ),
    []
  );
  const installedNames = useMemo(() => installedSkillNames(allSkills), [allSkills]);
  const installedLabel = allSkillsLoading ? "Installed" : `Installed (${allSkills.length})`;

  const fetchRegistry = useCallback(async (q?: string) => {
    setRegistryError(null);
    setLoading(true);
    const url = q ? `/api/skills/registry?q=${encodeURIComponent(q)}` : "/api/skills/registry";
    try {
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setRegistry(data.skills || []);
      } else {
        setRegistry([]);
        setRegistryError(`Registry returned ${res.status}`);
      }
    } catch { setRegistry([]); setRegistryError("Failed to load registry"); }
    setLoading(false);
  }, []);

  const fetchVercelDocs = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const params = q ? `?q=${encodeURIComponent(q)}` : "";
      const res = await fetch(`/api/skills/vercel-docs${params}`);
      if (res.ok) {
        const data = await res.json();
        setVercelDocs(data.docs || []);
      }
    } catch { setVercelDocs([]); }
    setLoading(false);
  }, []);

  const previewVercelDoc = async (path: string) => {
    if (vercelPreview === path) {
      setVercelPreview(null);
      setVercelMarkdown("");
      return;
    }
    setVercelPreview(path);
    setVercelMarkdown("Loading...");
    try {
      const res = await fetch(`/api/skills/vercel-docs/${encodePathSegments(path)}`);
      setVercelMarkdown(res.ok ? (await res.json()).markdown || "" : "Failed to load document.");
    } catch {
      setVercelMarkdown("Failed to load document.");
    }
  };

  const showInstalledSkills = useCallback(() => {
    setSearch("");
    setTab("installed");
  }, []);

  const saveSkill = async (skill: Partial<Skill>) => {
    const method = skill.id ? "PUT" : "POST";
    const res = await fetch("/api/skills", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(skill),
    });

    if (!res.ok) {
      const errorData = await readJsonSafely(res);
      throw new Error(errorData?.error || `Failed to ${skill.id ? "save" : "create"} skill`);
    }

    const savedSkill = await res.json() as Skill;
    setEditing(null);
    setCreating(false);
    await Promise.all([mutateSkills(), mutateAllSkills(), mutateCache(skillCatalogKey())]);
    return savedSkill;
  };

  const deleteSkill = async (id: string) => {
    const res = await fetch(`/api/skills?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      const errorData = await readJsonSafely(res);
      toast({ title: "Delete failed", description: errorData?.error || "Failed to delete skill", variant: "destructive" });
      return;
    }
    await Promise.all([mutateSkills(), mutateAllSkills(), mutateCache(skillCatalogKey())]);
    toast({ variant: "info", title: "Skill deleted" });
  };

  const installVercelDoc = async (doc: VercelDoc) => {
    setInstallingVercelPath(doc.path);
    try {
      const res = await fetch(`/api/skills/vercel-docs/${encodePathSegments(doc.path)}`);
      if (!res.ok) {
        const errorData = await readJsonSafely(res);
        throw new Error(errorData?.error || `Failed to fetch doc (${res.status})`);
      }
      const data = await res.json();
      await saveSkill({
        name: data.title || doc.title,
        content: data.markdown,
        description: doc.description || `Vercel docs: ${doc.path}`,
        is_public: false,
      });
      showInstalledSkills();
      toast({ variant: "success", title: "Skill installed", description: data.title || doc.title });
    } catch (error) {
      toast({ title: "Install failed", description: error instanceof Error ? error.message : "Failed to install skill", variant: "destructive" });
    } finally {
      setInstallingVercelPath(null);
    }
  };

  const installFromRegistry = async (rs: RegistrySkill) => {
    setInstallingRegistryId(rs.id);
    try {
      const detailPath = encodePathSegments(`${rs.source}/${rs.skillId}`);
      const detailRes = await fetch(`/api/skills/registry/${detailPath}`);
      const detailData = detailRes.ok ? await detailRes.json() : null;
      const content = detailData?.content?.trim()
        ? detailData.content
        : `# Installed from skills.sh\n# Source: ${rs.source}\n# Skill: ${rs.skillId}\n# Run: ${detailData?.installCommand || `npx skills add ${rs.source} --skill ${rs.skillId}`}\n\n${detailData?.description || rs.description || ""}`;

      await saveSkill({
        name: detailData?.name || rs.name,
        content,
        is_public: false,
        description: detailData?.description || rs.description || null,
        // The registry identity, so the row reads Installed whatever SKILL.md names it.
        tags: [registrySkillTag(rs)],
      });
      showInstalledSkills();
      toast({ variant: "success", title: "Skill installed", description: detailData?.name || rs.name });
    } catch (error) {
      toast({ title: "Install failed", description: error instanceof Error ? error.message : "Failed to install skill", variant: "destructive" });
    } finally {
      setInstallingRegistryId(null);
    }
  };

  useEffect(() => { if (tab === "browse") void fetchRegistry(); }, [tab, fetchRegistry]);
  useEffect(() => { if (tab === "vercel") void fetchVercelDocs(); }, [tab, fetchVercelDocs]);

  if (editing || creating) {
    return (
      <SkillEditor
        skill={editing}
        onSave={saveSkill}
        onCancel={() => { setEditing(null); setCreating(false); }}
        compact={compact}
      />
    );
  }

  if (compact) {
    return (
      <div className="flex flex-col h-full">
        <div role="tablist" className="flex border-b border-border">
          <button role="tab" aria-selected={tab === "browse"} onClick={() => setTab("browse")} className={`flex-1 px-2 py-2 text-[11px] ${tab === "browse" ? "bg-muted text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
            Skills.sh
          </button>
          <button role="tab" aria-selected={tab === "vercel"} onClick={() => setTab("vercel")} className={`flex-1 px-2 py-2 text-[11px] ${tab === "vercel" ? "bg-muted text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
            Vercel Docs
          </button>
          <button role="tab" aria-selected={tab === "installed"} onClick={() => setTab("installed")} className={`flex-1 px-2 py-2 text-[11px] ${tab === "installed" ? "bg-muted text-foreground border-b-2 border-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
            {installedLabel}
          </button>
        </div>
        {tab === "browse" && <BrowseTab compact search={search} setSearch={setSearch} fetchRegistry={fetchRegistry} loading={loading} registry={registry} registryError={registryError} setRegistryError={setRegistryError} installingRegistryId={installingRegistryId} installFromRegistry={installFromRegistry} installedNames={installedNames} />}
        {tab === "vercel" && <VercelTab compact search={search} setSearch={setSearch} fetchVercelDocs={fetchVercelDocs} loading={loading} vercelDocs={vercelDocs} vercelPreview={vercelPreview} vercelMarkdown={vercelMarkdown} previewVercelDoc={previewVercelDoc} installingVercelPath={installingVercelPath} installVercelDoc={installVercelDoc} />}
        {tab === "installed" && <InstalledTab compact search={search} setSearch={setSearch} setCreating={setCreating} skills={skills} loading={skillsLoading} setEditing={setEditing} deleteSkill={deleteSkill} />}
      </div>
    );
  }

  // Enter searches the two remote sources; the installed list filters as you type.
  const submitSearch = () => {
    if (tab === "browse") void fetchRegistry(search);
    if (tab === "vercel") void fetchVercelDocs(search);
  };
  const sourceTabs: TabType[] = ["browse", "vercel", "installed"];
  const panelId = (value: TabType) => `skill-source-panel-${value}`;
  const tabId = (value: TabType) => `skill-source-tab-${value}`;
  // Arrow keys move between the source tabs the way Radix tabs do.
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const index = sourceTabs.indexOf(tab);
    const next =
      event.key === "ArrowRight" ? sourceTabs[(index + 1) % sourceTabs.length]
      : event.key === "ArrowLeft" ? sourceTabs[(index - 1 + sourceTabs.length) % sourceTabs.length]
      : event.key === "Home" ? sourceTabs[0]
      : event.key === "End" ? sourceTabs[sourceTabs.length - 1]
      : null;
    if (!next) return;
    event.preventDefault();
    setSearch("");
    setTab(next);
    document.getElementById(tabId(next))?.focus();
  };
  const sourceTab = (value: TabType, label: React.ReactNode) => (
    <button
      type="button"
      role="tab"
      id={tabId(value)}
      aria-selected={tab === value}
      aria-controls={panelId(value)}
      tabIndex={tab === value ? 0 : -1}
      className="app-seg justify-center aria-selected:bg-[var(--app-main)] aria-selected:text-[var(--text-1)] aria-selected:shadow-[0_0_0_1px_var(--line)] max-lg:flex-1"
      onClick={() => { setSearch(""); setTab(value); }}
      onKeyDown={onTabKeyDown}
    >
      {label}
    </button>
  );

  return (
    <Page data-testid="agent-skills">
      <AgentsPageHead
        phoneAction={newSkillAction}
        actions={
          <Button type="button" onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            New skill
          </Button>
        }
      />
      <Toolbar>
        <div role="tablist" aria-label="Skill source" className="app-segmented max-lg:w-full">
          {sourceTab("browse", "skills.sh")}
          {sourceTab("vercel", "Vercel docs")}
          {sourceTab(
            "installed",
            allSkillsLoading ? "Installed" : <>Installed <span className="text-[var(--text-4)]">{allSkills.length}</span></>,
          )}
        </div>
        <SearchField
          label="Search skills"
          placeholder={SEARCH_PLACEHOLDER[tab]}
          value={search}
          onChange={setSearch}
          className="w-full max-lg:max-w-none lg:max-w-[360px] lg:flex-1"
          inputProps={{ onKeyDown: (event) => { if (event.key === "Enter") submitSearch(); } }}
        />
        <Button asChild variant="ghost" size="sm" className="ml-auto max-lg:hidden">
          <a href="https://skills.sh" target="_blank" rel="noopener noreferrer">
            Browse more at skills.sh
            <OpenNewWindow aria-hidden="true" />
          </a>
        </Button>
      </Toolbar>
      <p className="app-meta mb-3">
        Global: applies to every space unless excluded in that space&apos;s settings. Project-specific skills are managed in each space&apos;s settings.
      </p>

      <div role="tabpanel" id={panelId(tab)} aria-labelledby={tabId(tab)}>
        {tab === "browse" && <BrowseTab search={search} setSearch={setSearch} fetchRegistry={fetchRegistry} loading={loading} registry={registry} registryError={registryError} setRegistryError={setRegistryError} installingRegistryId={installingRegistryId} installFromRegistry={installFromRegistry} installedNames={installedNames} />}
        {tab === "vercel" && <VercelTab search={search} setSearch={setSearch} fetchVercelDocs={fetchVercelDocs} loading={loading} vercelDocs={vercelDocs} vercelPreview={vercelPreview} vercelMarkdown={vercelMarkdown} previewVercelDoc={previewVercelDoc} installingVercelPath={installingVercelPath} installVercelDoc={installVercelDoc} />}
        {tab === "installed" && <InstalledTab search={search} setSearch={setSearch} setCreating={setCreating} skills={skills} loading={skillsLoading} setEditing={setEditing} deleteSkill={deleteSkill} />}
      </div>
    </Page>
  );
}
