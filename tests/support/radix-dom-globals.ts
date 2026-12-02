const DOM_GLOBALS = new Set([
  "Element",
  "Node",
  "NodeFilter",
  "MutationObserver",
  "getComputedStyle",
  // Node ships its own Event classes, which JSDOM nodes refuse to dispatch.
  "Event",
  "CustomEvent",
  "UIEvent",
  "FocusEvent",
  "KeyboardEvent",
  "MouseEvent",
  "PointerEvent",
]);

/**
 * Radix's focus scope and portal reach for DOM globals (element classes,
 * NodeFilter, getComputedStyle, JSDOM's event classes) that the bare JSDOM
 * install leaves on window. Expose them for the test and restore after.
 */
export function installRadixDomGlobals() {
  const view = (globalThis as unknown as { window: Record<string, unknown> })
    .window;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const key of Object.getOwnPropertyNames(view)) {
    if (!(DOM_GLOBALS.has(key) || key.startsWith("HTML"))) continue;
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    const value = view[key];
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value:
        key === "getComputedStyle"
          ? (value as (...args: unknown[]) => unknown).bind(view)
          : value,
    });
  }
  return () => {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  };
}
