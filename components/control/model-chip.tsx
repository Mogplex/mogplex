"use client";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { NavArrowDown } from "iconoir-react";
import { ProviderIcon } from "@/components/provider-icon";

export const CHIP_CLASS = "control-chip";

/** The model's name without its provider. */
export function shortModelName(modelId: string) {
  return modelId.split("/").pop() ?? modelId;
}

function modelProvider(modelId: string) {
  return modelId.split("/")[0] ?? modelId;
}

export function ModelChip({
  modelId,
  modelIds,
  onSelect,
  disabled,
  loading = false,
}: {
  modelId: string | null;
  modelIds: string[];
  onSelect: (modelId: string) => void;
  disabled: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [menuPos, setMenuPos] = useState<{
    left: number;
    bottom: number;
  } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (btnRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const filtered = modelIds.filter(
    (m) => !filter || m.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="control-model-chip relative">
      <button
        ref={btnRef}
        disabled={disabled || loading}
        onClick={() => {
          setOpen((o) => {
            if (!o && btnRef.current) {
              const rect = btnRef.current.getBoundingClientRect();
              setMenuPos({
                left: rect.left,
                bottom: window.innerHeight - rect.top + 4,
              });
            }
            return !o;
          });
          setFilter("");
        }}
        className={CHIP_CLASS}
      >
        {modelId ? (
          <ProviderIcon
            provider={modelProvider(modelId)}
            className="size-3.5 border-0"
          />
        ) : null}
        <span className="control-chip-text">
          {loading ? "Loading models…" : modelId ? shortModelName(modelId) : "Model"}
        </span>
        <NavArrowDown strokeWidth={2} aria-hidden="true" />
      </button>
      {open && !loading &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-[9999] flex max-h-64 w-72 flex-col overflow-hidden rounded-[10px] bg-popover text-popover-foreground shadow-[var(--shadow-float)]"
            style={{ left: menuPos.left, bottom: menuPos.bottom }}
          >
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search models..."
              className="h-9 border-b border-border bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
              autoFocus
            />
            <div className="flex-1 overflow-auto p-1">
              {filtered.length === 0 && (
                <div className="px-2 py-1.5 text-sm text-muted-foreground">
                  No models
                </div>
              )}
              {filtered.map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    onSelect(m);
                    setOpen(false);
                    setFilter("");
                  }}
                  className={`flex min-h-7 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-accent ${
                    m === modelId ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  <ProviderIcon
                    provider={modelProvider(m)}
                    className="size-4 border-0"
                  />
                  <span className="truncate">{m}</span>
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

