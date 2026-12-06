/**
 * Display names for AI Gateway provider ids. The catalog stores the gateway's
 * lowercase id (`moonshotai`, `zai`); every place that shows a provider to a
 * person goes through `providerLabel`.
 */
const PROVIDER_LABELS: Record<string, string> = {
  alibaba: "Alibaba",
  amazon: "Amazon",
  anthropic: "Anthropic",
  bedrock: "Amazon Bedrock",
  bytedance: "ByteDance",
  cohere: "Cohere",
  deepseek: "DeepSeek",
  google: "Google",
  inception: "Inception",
  meituan: "Meituan",
  meta: "Meta",
  minimax: "MiniMax",
  mistral: "Mistral",
  moonshotai: "Moonshot AI",
  morph: "Morph",
  openai: "OpenAI",
  "openai-compatible": "OpenAI-compatible",
  openrouter: "OpenRouter",
  perplexity: "Perplexity",
  vercel: "Vercel",
  xai: "xAI",
  zai: "Z.ai",
};

/** `anthropic` → `Anthropic`; unknown ids are title-cased per segment. */
export function providerLabel(provider: string | null | undefined): string {
  if (!provider) return "";
  const known = PROVIDER_LABELS[provider.toLowerCase()];
  if (known) return known;
  return provider
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((segment) => segment[0].toUpperCase() + segment.slice(1))
    .join(" ");
}
