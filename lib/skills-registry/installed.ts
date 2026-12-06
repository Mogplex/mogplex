/**
 * Whether a skills.sh registry entry is already in the library. An install
 * tags the saved skill with the entry's registry identity, because the saved
 * name comes from the SKILL.md frontmatter and can differ from the listing.
 * An untagged install (made before the tag existed) matches only when its
 * saved name equals the listing name or the skill id.
 */
export function registrySkillTag(entry: { source: string; skillId: string }) {
  return `skills.sh:${entry.source}/${entry.skillId}`.toLowerCase();
}

export function installedSkillNames(
  skills: { name: string; tags?: string[] | null }[]
) {
  const keys = new Set<string>();
  for (const skill of skills) {
    keys.add(skill.name.trim().toLowerCase());
    for (const tag of skill.tags ?? []) keys.add(tag.toLowerCase());
  }
  return keys;
}

export function isRegistrySkillInstalled(
  installed: Set<string>,
  entry: { name: string; skillId?: string; source?: string }
) {
  if (installed.has(entry.name.trim().toLowerCase())) return true;
  if (!entry.skillId) return false;
  if (installed.has(entry.skillId.trim().toLowerCase())) return true;
  return entry.source
    ? installed.has(
        registrySkillTag({ source: entry.source, skillId: entry.skillId })
      )
    : false;
}
