import {
  DataCell,
  DataTable,
  DataTableHead,
  DataTableHeadCell,
  DataTableRow,
} from "@/components/kit/data-table";
import { EmptyState } from "@/components/kit/empty-state";
import { SettingsCard, SettingsSection } from "@/components/kit/settings";
import type { CapacityBillingSummaryV2 } from "@/lib/billing/capacity-summary-types";
import { formatDate, formatUsd } from "./capacity-billing-format";

/** What used the inference balance, newest first. */
export function BillingUsage({ summary }: { summary: CapacityBillingSummaryV2 }) {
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
            columns="minmax(0,1fr) 168px 96px"
            aria-label="Recent usage costs"
          >
            <DataTableHead>
              <DataTableHeadCell>Operation</DataTableHeadCell>
              <DataTableHeadCell>When</DataTableHeadCell>
              <DataTableHeadCell align="end">Cost</DataTableHeadCell>
            </DataTableHead>
            {summary.recentCosts.map((cost) => (
              <DataTableRow key={cost.operationId}>
                <DataCell variant="main">{cost.description}</DataCell>
                <DataCell>
                  {formatDate(cost.occurredAt)} · {cost.status.replaceAll("_", " ")}
                </DataCell>
                <DataCell variant="num">
                  {cost.totalCents === null ? "In progress" : formatUsd(cost.totalCents)}
                </DataCell>
              </DataTableRow>
            ))}
          </DataTable>
        )}
      </SettingsCard>
    </SettingsSection>
  );
}
