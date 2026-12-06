import { StatusDot, type StatusTone } from "@/components/kit/status-dot";
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon";
import "./settings-status.css";

/** Board glyph per tone; info and neutral have none and keep the kit dot. */
const BOARD_STATE: Partial<Record<StatusTone, StatusIconState>> = {
  ok: "done",
  bad: "fail",
  warn: "warn",
  empty: "draft",
};

/**
 * Status mark for settings rows, chips and notes. The board draws these as
 * the kit's 14px status glyphs (a check for ok, a cross for bad or denied,
 * "!" for warn, a dotted ring for not set up); tones the board has no glyph
 * for stay the 8px dot.
 */
export function SettingsStatus({
  tone,
  label,
  className,
}: {
  tone: StatusTone;
  label?: string;
  className?: string;
}) {
  const state = BOARD_STATE[tone];
  if (!state) return <StatusDot tone={tone} label={label} className={className} />;
  return <StatusIcon state={state} label={label} className={className} />;
}
