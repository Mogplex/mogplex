import type { ReactNode } from "react";
import { ActionDialogProvider } from "@/components/action-dialog-provider";
import "../dashboard.css";
import "../app-kit.css";

export default function DashboardStyles({ children }: { children: ReactNode }) {
  return <ActionDialogProvider>{children}</ActionDialogProvider>;
}
