type Chain = { primary: string; fallbacks: string[] };

/**
 * One-line summary of an unsaved routing-chain edit for the editor foot:
 * `Unsaved changes. Gemini 2.5 Pro added as fallback 2.` Names come from
 * `nameOf`; an edit that only reorders reads `Fallback order changed.`
 */
export function describeChainChange(
  value: Chain,
  saved: Chain,
  nameOf: (id: string) => string
): string {
  const sentences: string[] = [];
  if (value.primary !== saved.primary && value.primary) {
    sentences.push(`${nameOf(value.primary)} is the new primary.`);
  }
  const before = new Set([saved.primary, ...saved.fallbacks]);
  const after = new Set([value.primary, ...value.fallbacks]);
  for (const [index, id] of value.fallbacks.entries()) {
    if (!before.has(id))
      sentences.push(`${nameOf(id)} added as fallback ${index + 1}.`);
  }
  for (const id of saved.fallbacks) {
    if (!after.has(id)) sentences.push(`${nameOf(id)} removed.`);
  }
  if (sentences.length === 0) {
    const reordered = value.fallbacks.some(
      (id, index) => saved.fallbacks[index] !== id
    );
    if (reordered) sentences.push("Fallback order changed.");
  }
  return ["Unsaved changes.", ...sentences].join(" ");
}
