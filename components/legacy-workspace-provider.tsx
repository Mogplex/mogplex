"use client";

import { createContext, useContext } from "react";
import type { ReactNode } from "react";

const LegacyWorkspaceContext = createContext(false);

/**
 * Carries the server's `MOGPLEX_LEGACY_WORKSPACE` flag to client UI that links
 * to the legacy multi-pane workspace.
 */
export function LegacyWorkspaceProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return (
    <LegacyWorkspaceContext.Provider value={enabled}>
      {children}
    </LegacyWorkspaceContext.Provider>
  );
}

export function useLegacyWorkspaceEnabled(): boolean {
  return useContext(LegacyWorkspaceContext);
}
