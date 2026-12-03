"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ActionOptions = {
  title: string;
  description: string;
  actionLabel: string;
};
type TextOptions = ActionOptions & { initialValue: string };
type Options = ActionOptions | TextOptions;
type OpenDialog = (
  options: Options,
  signal: AbortSignal
) => Promise<string | null>;
const DialogContext = createContext<OpenDialog | null>(null);

export function ActionDialogProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<Options | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const settle = useRef<((value: string | null) => void) | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback<OpenDialog>((next, signal) => {
    if (signal.aborted || settle.current) return Promise.resolve(null);
    opener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    return new Promise((resolve) => {
      const cancel = () => finish(null);
      function finish(value: string | null) {
        signal.removeEventListener("abort", cancel);
        settle.current = null;
        setOptions(null);
        resolve(value);
      }
      settle.current = finish;
      signal.addEventListener("abort", cancel, { once: true });
      setOptions(next);
    });
  }, []);

  return (
    <DialogContext.Provider value={open}>
      {children}
      {options && (
        <AlertDialog
          open
          onOpenChange={(visible) => {
            if (!visible) settle.current?.(null);
          }}
        >
          <AlertDialogContent
            onOpenAutoFocus={(event) => {
              if (input.current) {
                event.preventDefault();
                input.current.focus();
                input.current.select();
              }
            }}
            onCloseAutoFocus={(event) => {
              if (opener.current?.isConnected) {
                event.preventDefault();
                opener.current.focus();
              }
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{options.title}</AlertDialogTitle>
              <AlertDialogDescription className="break-words">
                {options.description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                settle.current?.(input.current?.value ?? "");
              }}
            >
              {"initialValue" in options && (
                <Input
                  aria-label={options.title}
                  ref={input}
                  defaultValue={options.initialValue}
                />
              )}
              <AlertDialogFooter>
                <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
                <Button
                  variant={
                    "initialValue" in options ? "default" : "destructive"
                  }
                  type="submit"
                >
                  {options.actionLabel}
                </Button>
              </AlertDialogFooter>
            </form>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </DialogContext.Provider>
  );
}

export function useActionDialog() {
  const open = useContext(DialogContext);
  const pathname = usePathname();
  const pending = useRef<AbortController | null>(null);
  // A confirmation belongs to the control and route that requested it.
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [pathname]
  );
  return useMemo(() => {
    function request(options: Options) {
      if (!open) throw new Error("ActionDialogProvider is missing");
      pending.current ??= new AbortController();
      return open(options, pending.current.signal);
    }
    return {
      confirmAction: async (options: ActionOptions) =>
        (await request(options)) !== null,
      requestText: (options: TextOptions) => request(options),
    };
  }, [open]);
}
