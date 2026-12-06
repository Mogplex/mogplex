/**
 * Whether a skills.sh registry entry is already in the library. An install
 * saves the skill under the registry's name, so a case-insensitive match on
 * the name (or the registry's skill id) marks it installed.
 */
export function installedSkillNames(skills: { name: string }[]) {
  return new Set(skills.map((skill) => skill.name.trim().toLowerCase()));
}

export function isRegistrySkillInstalled(
  installed: Set<string>,
  entry: { name: string; skillId?: string }
) {
  if (installed.has(entry.name.trim().toLowerCase())) return true;
  return entry.skillId
    ? installed.has(entry.skillId.trim().toLowerCase())
    : false;
}
