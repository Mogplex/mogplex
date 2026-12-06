"use client";

import { useEffect, useMemo, useRef } from "react";
import { Plus } from "iconoir-react";
import { Button } from "@/components/ui/button";
import { useShellChromeOverride } from "@/hooks/use-shell-chrome";

/**
 * Command Center's 56px phone chrome: the session title in place of the
 * navigation label and a "New" pill, so no second bar is needed below it.
 * `onNew` null leaves the pill out (the new-session view).
 */
export function useControlPhoneChrome(title: string, onNew: (() => void) | null) {
  const onNewRef = useRef(onNew);
  useEffect(() => {
    onNewRef.current = onNew;
  });
  const hasNew = onNew !== null;
  const action = useMemo(
    () =>
      hasNew ? (
        <Button type="button" size="sm" className="control-chrome-new" aria-label="New session" onClick={() => onNewRef.current?.()}>
          <Plus aria-hidden="true" />
          New
        </Button>
      ) : null,
    [hasNew]
  );
  useShellChromeOverride(title, action);
}
