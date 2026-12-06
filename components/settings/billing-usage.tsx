import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table";
import { EmptyState } from "@/components/kit/empty-state";
import { SettingsCard, SettingsSection } from "@/components/kit/settings";
import { StatusIcon, type StatusIconState } from "@/components/kit/status-icon";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";
import { formatDate, formatUsd } from "./capacity-billing-format";

type CostStatus = CapacityBillingSummaryV2["recentCosts"][number]["status"];

/** The board's row glyph per cost state; the Status column carries the words. */
const STATUS_ICON: Record<CostStatus, StatusIconState> = {
  in_progress: "run",
  settled: "done",
  failed: "fail",
  cancelled: "draft",
};

/** What used the inference balance, newest first. */
export function BillingUsage({
  summary,
}: {
  summary: CapacityBillingSummaryV2;
}) {
  return (
    <SettingsSection
      title="Recent usage costs"
      description="See what used your inference balance."
    >
      <SettingsCard>
        {summary.recentCosts.length === 0 ? (
          <EmptyState title="No usage costs yet." />
        ) : (
          <DataTable
            columns="14px minmax(0,1fr) 96px 88px 80px"
            aria-label="Recent usage costs"
          >
            <DataTableHead>
              <DataTableHeadCell>
                <span className="sr-only">State</span>
              </DataTableHeadCell>
              <DataTableHeadCell>Description</DataTableHeadCell>
              <DataTableHeadCell>Date</DataTableHeadCell>
              <DataTableHeadCell>Status</DataTableHeadCell>
              <DataTableHeadCell align="end">Amount</DataTableHeadCell>
            </DataTableHead>
            {summary.recentCosts.map((cost) => {
              const date = formatDate(cost.occurredAt);
              const status = cost.status.replaceAll("_", " ");
              return (
                <DataTableRow key={cost.operationId}>
                  <DataCell variant="lead">
                    <StatusIcon state={STATUS_ICON[cost.status] ?? "draft"} />
                  </DataCell>
                  <DataCell variant="main">{cost.description}</DataCell>
                  <DataCell cardOnly>
                    {date} · {status}
                  </DataCell>
                  <DataCell deskOnly>{date}</DataCell>
                  <DataCell deskOnly>{status}</DataCell>
                  <DataCell variant="num">
                    {cost.totalCents === null
                      ? "In progress"
                      : formatUsd(cost.totalCents)}
                  </DataCell>
                </DataTableRow>
              );
            })}
          </DataTable>
        )}
      </SettingsCard>
    </SettingsSection>
  );
}
