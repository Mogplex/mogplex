import { useEffect, useMemo, useState } from "react";
import type { Installation } from "./types";

export type FlowCreateBrowseState = {
  createInstallationId: string;
  setCreateInstallationId: (id: string) => void;
  createRepository: string;
  setCreateRepository: (repo: string) => void;
  createRepositoryOptions: Array<{ id: string; full_name: string }>;
  isCreating: boolean;
  setIsCreating: (creating: boolean) => void;
};

export type FlowCreateBrowseStateParams = {
  installations: Installation[] | undefined;
};

/**
 * Manages the account and repository a new automation is created for.
 * Browsing and filtering existing automations lives on the list page.
 */
export function useFlowCreateBrowseState({
  installations,
}: FlowCreateBrowseStateParams): FlowCreateBrowseState {
  const [createInstallationId, setCreateInstallationId] = useState("");
  const [createRepository, setCreateRepository] = useState("all");
  const [isCreating, setIsCreating] = useState(false);

  const createRepositoryOptions = useMemo(() => {
    const installation = (installations || []).find(
      (candidate) => String(candidate.installation_id) === createInstallationId
    );
    return [...(installation?.repositories ?? [])].sort((left, right) =>
      left.full_name.localeCompare(right.full_name)
    );
  }, [createInstallationId, installations]);

  // Reset create repository if no longer available in the selected installation
  useEffect(() => {
    if (
      createRepository !== "all" &&
      !createRepositoryOptions.some(
        (repository) => repository.full_name === createRepository
      )
    ) {
      setCreateRepository("all");
    }
  }, [createRepository, createRepositoryOptions]);

  // Default to first installation when none selected
  useEffect(() => {
    if (!createInstallationId && installations && installations.length > 0) {
      setCreateInstallationId(String(installations[0].installation_id));
    }
  }, [createInstallationId, installations]);

  return {
    createInstallationId,
    setCreateInstallationId,
    createRepository,
    setCreateRepository,
    createRepositoryOptions,
    isCreating,
    setIsCreating,
  };
}
