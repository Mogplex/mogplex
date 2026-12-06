"use client";

import { useEffect, useState } from "react";
import { Calendar, Filter } from "iconoir-react";
import { Chip, ChipRow, SearchField, SelectField, Toolbar } from "@/components/kit/controls";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  TEAM_AUDIT_CATEGORIES,
  TEAM_AUDIT_SINCE_DAYS,
  type TeamAuditCategory,
  type TeamAuditCounts,
  type TeamAuditFilters,
  type TeamAuditSinceDays,
} from "@/lib/team-audit-filters";

const CATEGORY_LABEL: Record<TeamAuditCategory, string> = {
  denied: "Denied",
  members: "Members and invites",
  keys: "Keys and models",
  github: "GitHub",
};

const SINCE_LABEL: Record<TeamAuditSinceDays, string> = {
  1: "Last 24 hours",
  7: "Last 7 days",
  30: "Last 30 days",
  90: "Last 90 days",
};

const SEARCH_DELAY_MS = 250;

type Member = { userId: string; label: string };

/**
 * The audit log's filter bar: search, member and time selects (in a bottom
 * sheet behind "Filters" on a phone), then category chips with counts.
 * Search text settles for a quarter second before it narrows the list.
 */
export function AuditFilters({
  filters,
  counts,
  members,
  onChange,
}: {
  filters: TeamAuditFilters;
  counts: TeamAuditCounts | undefined;
  members: Member[];
  onChange: (next: TeamAuditFilters) => void;
}) {
  const [text, setText] = useState(filters.query ?? "");
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const query = text.trim() || null;
    if (query === filters.query) return;
    const timer = window.setTimeout(
      () => onChange({ ...filters, query }),
      SEARCH_DELAY_MS
    );
    return () => window.clearTimeout(timer);
  }, [text, filters, onChange]);

  const selects = (
    <>
      <SelectField
        label="Member"
        className="set-audit-select"
        value={filters.actorUserId ?? ""}
        onChange={(event) =>
          onChange({ ...filters, actorUserId: event.target.value || null })
        }
      >
        <option value="">All members</option>
        {members.map((member) => (
          <option key={member.userId} value={member.userId}>
            {member.label}
          </option>
        ))}
      </SelectField>
      <span className="set-audit-since">
        <Calendar aria-hidden="true" />
        <SelectField
          label="Time range"
          className="set-audit-select"
          value={filters.sinceDays ? String(filters.sinceDays) : ""}
          onChange={(event) =>
            onChange({
              ...filters,
              sinceDays: event.target.value
                ? (Number(event.target.value) as TeamAuditSinceDays)
                : null,
            })
          }
        >
          {TEAM_AUDIT_SINCE_DAYS.map((days) => (
            <option key={days} value={days}>
              {SINCE_LABEL[days]}
            </option>
          ))}
          <option value="">All time</option>
        </SelectField>
      </span>
    </>
  );

  return (
    <>
      <Toolbar className="set-audit-toolbar">
        <SearchField
          label="Search actions and targets"
          value={text}
          onChange={setText}
        />
        <span className="set-audit-desk">{selects}</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="lg:hidden"
          aria-haspopup="dialog"
          onClick={() => setSheetOpen(true)}
        >
          <Filter aria-hidden="true" className="size-3.5" />
          Filters
        </Button>
      </Toolbar>
      <ChipRow role="group" aria-label="Event filter">
        <Chip
          pressed={filters.category === null}
          count={counts?.all}
          onClick={() => onChange({ ...filters, category: null })}
        >
          All
        </Chip>
        {TEAM_AUDIT_CATEGORIES.map((category) => (
          <Chip
            key={category}
            pressed={filters.category === category}
            count={counts?.[category]}
            onClick={() => onChange({ ...filters, category })}
          >
            {CATEGORY_LABEL[category]}
          </Chip>
        ))}
      </ChipRow>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="set-audit-sheet">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          <div className="set-audit-sheet-body">{selects}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
