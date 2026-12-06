export const THEME_COOKIE_NAME = "mogplex-theme";
// Must match the storageKey passed to ThemeProvider for next-themes.
export const THEME_STORAGE_KEY = "theme";

export const THEME_OPTIONS = ["dark", "light", "system"] as const;

/**
 * The browser and install chrome colours: the app shell's computed
 * `--background` in each theme (`--app-main` in app/dashboard.css: the white
 * ground in light, the panel in dark), so the bar matches where signed-in
 * users spend their time.
 */
export const APP_THEME_COLORS = { light: "#ffffff", dark: "#0f1011" } as const;

export type ThemePreference = (typeof THEME_OPTIONS)[number];

type ThemePreferenceGlobal = typeof globalThis & {
  __mogplexThemePreferenceMutationVersion?: number;
};

function getThemePreferenceGlobal() {
  return globalThis as ThemePreferenceGlobal;
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return (
    typeof value === "string" &&
    THEME_OPTIONS.includes(value as ThemePreference)
  );
}

export function readStoredThemePreference() {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(storedTheme) ? storedTheme : null;
  } catch {
    return null;
  }
}

export function getThemePreferenceMutationVersion() {
  return (
    getThemePreferenceGlobal().__mogplexThemePreferenceMutationVersion ?? 0
  );
}

export function applyThemePreference(preference: ThemePreference) {
  const themePreferenceGlobal = getThemePreferenceGlobal();
  // ThemeSettingsSync discards in-flight settings reads after any local theme mutation.
  themePreferenceGlobal.__mogplexThemePreferenceMutationVersion =
    (themePreferenceGlobal.__mogplexThemePreferenceMutationVersion ?? 0) + 1;
  const resolvedTheme =
    preference === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : preference;

  const root = document.documentElement;
  root.classList.remove("dark", "light");
  root.classList.add(resolvedTheme);

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage failures in constrained environments.
  }

  return resolvedTheme;
}

/**
 * Inline script for a document that renders without the theme provider (the
 * global error boundary). Same resolution as next-themes in the root layout:
 * the stored preference (including "system") wins, the theme cookie the
 * layout passes as the default applies only when storage is empty, and
 * "system" or nothing follows the system preference. Runs before first
 * paint so a dark preference never flashes light.
 */
export const PREPAINT_THEME_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var c=${JSON.stringify(THEME_COOKIE_NAME)};var t=null;try{t=localStorage.getItem(k)}catch(e){}if(!t){var m=document.cookie.match(new RegExp("(?:^|; )"+c+"=([^;]*)"));t=m?decodeURIComponent(m[1]):null}var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
