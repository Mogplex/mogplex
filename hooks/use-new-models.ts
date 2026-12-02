"use client";
import useSWR from "swr";
import { useCallback } from "react";
import { fetchJsonObject } from "@/lib/client-fetch";
import { toast } from "@/hooks/use-toast";

export type NewModel = {
  id: string;
  name: string;
  provider: string;
};

type NewModelsResponse = {
  models: NewModel[];
  autoEnable: boolean;
  // Absent from older servers; read as on, the column default.
  announce?: boolean;
};

type SettingsPatch = { autoEnable?: boolean; announce?: boolean };

const fetcher = (url: string) =>
  fetchJsonObject<NewModelsResponse>(url, "Failed to load new models");

// dismiss: acknowledge the models shown. disable: also turn auto-enable off.
// hide: "Don't show again", the popup stays off and auto-enable is untouched.
type NewModelsAction = "dismiss" | "disable" | "hide";

async function acknowledge(action: NewModelsAction) {
  const response = await fetch("/api/models/new-arrivals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  if (!response.ok) {
    throw new Error(`Failed to update new models (${response.status})`);
  }
}

async function patchSettings(patch: SettingsPatch) {
  const response = await fetch("/api/models/new-arrivals", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) {
    throw new Error(`Failed to update setting (${response.status})`);
  }
}

export function useNewModels() {
  const { data, mutate } = useSWR<NewModelsResponse>(
    "/api/models/new-arrivals",
    fetcher,
    { revalidateOnFocus: false }
  );

  const newModels = data?.models ?? [];
  const autoEnable = data?.autoEnable ?? true;
  const announce = data?.announce ?? true;

  const resolve = useCallback(
    async (action: NewModelsAction) => {
      // Optimistically clear the popup so it does not flash back on revalidate.
      await mutate(
        (previous) =>
          previous
            ? {
                models: [],
                autoEnable: action === "disable" ? false : previous.autoEnable,
                announce: action === "hide" ? false : previous.announce,
              }
            : previous,
        false
      );
      try {
        await acknowledge(action);
      } catch (error) {
        toast({
          title: "Could not save your choice",
          description:
            error instanceof Error
              ? error.message
              : "Please try again in a moment.",
          variant: "destructive",
        });
        await mutate();
      }
    },
    [mutate]
  );

  const dismiss = useCallback(() => resolve("dismiss"), [resolve]);
  const disable = useCallback(() => resolve("disable"), [resolve]);
  const hide = useCallback(() => resolve("hide"), [resolve]);

  const updateSettings = useCallback(
    async (patch: SettingsPatch) => {
      await mutate(
        (previous) => (previous ? { ...previous, ...patch } : previous),
        false
      );
      try {
        await patchSettings(patch);
      } catch (error) {
        toast({
          title: "Could not save your choice",
          description:
            error instanceof Error
              ? error.message
              : "Please try again in a moment.",
          variant: "destructive",
        });
        await mutate();
      }
    },
    [mutate]
  );

  const setAutoEnable = useCallback(
    (value: boolean) => updateSettings({ autoEnable: value }),
    [updateSettings]
  );
  const setAnnounce = useCallback(
    (value: boolean) => updateSettings({ announce: value }),
    [updateSettings]
  );

  return {
    newModels,
    autoEnable,
    announce,
    dismiss,
    disable,
    hide,
    setAutoEnable,
    setAnnounce,
  };
}
