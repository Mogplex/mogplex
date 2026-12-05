import useSWRInfinite from "swr/infinite";
import { getActiveTeamRequestHeaders } from "@/components/active-scope-provider";
import type {
  PersonalFlowTemplate,
  PersonalFlowTemplatePage,
} from "@/lib/types";

async function fetchTemplatePage(
  url: string,
  activeTeamId: string | null
): Promise<PersonalFlowTemplatePage> {
  const response = await fetch(url, {
    headers: getActiveTeamRequestHeaders(undefined, activeTeamId),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `API error: ${response.status}`);
  }
  return response.json();
}

function uniqueTemplates(pages: PersonalFlowTemplatePage[] | undefined) {
  const seen = new Set<string>();
  const templates: PersonalFlowTemplate[] = [];
  for (const template of (pages ?? []).flatMap((page) => page.templates)) {
    if (seen.has(template.id)) continue;
    seen.add(template.id);
    templates.push(template);
  }
  return templates;
}

/**
 * The saved personal and team templates the template picker offers, paged
 * through `/api/flows/templates`.
 */
export function useFlowTemplatePages(
  activeTeamId: string | null,
  /** False keeps the pages unfetched while the picker cannot open. */
  enabled = true
) {
  const personal = useSWRInfinite<PersonalFlowTemplatePage>(
    (_pageIndex, previousPage) => {
      if (!enabled || (previousPage && !previousPage.next_cursor)) return null;
      return previousPage?.next_cursor
        ? `/api/flows/templates?cursor=${encodeURIComponent(previousPage.next_cursor)}`
        : "/api/flows/templates";
    },
    (url: string) => fetchTemplatePage(url, null)
  );
  const team = useSWRInfinite<PersonalFlowTemplatePage>(
    (_pageIndex, previousPage) => {
      if (
        !enabled ||
        !activeTeamId ||
        (previousPage && !previousPage.next_cursor)
      ) {
        return null;
      }
      const scopeQuery = `team_scope=${encodeURIComponent(activeTeamId)}`;
      return previousPage?.next_cursor
        ? `/api/flows/templates?${scopeQuery}&cursor=${encodeURIComponent(previousPage.next_cursor)}`
        : `/api/flows/templates?${scopeQuery}`;
    },
    (url: string) => fetchTemplatePage(url, activeTeamId)
  );

  return {
    personalTemplates: uniqueTemplates(personal.data),
    personalTemplatesHaveMore: Boolean(personal.data?.at(-1)?.next_cursor),
    personalTemplatesLoadingMore:
      personal.isValidating && Boolean(personal.data?.length),
    loadMorePersonalTemplates: () => void personal.setSize(personal.size + 1),
    setPersonalTemplatePageCount: personal.setSize,
    mutatePersonalTemplates: personal.mutate,
    teamTemplates: uniqueTemplates(team.data),
    teamTemplatesHaveMore: Boolean(team.data?.at(-1)?.next_cursor),
    teamTemplatesLoadingMore: team.isValidating && Boolean(team.data?.length),
    loadMoreTeamTemplates: () => void team.setSize(team.size + 1),
    setTeamTemplatePageCount: team.setSize,
    mutateTeamTemplates: team.mutate,
    teamTemplatesCanWrite: team.data?.[0]?.can_write !== false,
  };
}
