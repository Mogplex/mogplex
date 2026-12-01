/** Window event the app sidebar listens for; ⌘B dispatches it. */
export const APP_SIDEBAR_TOGGLE_EVENT = "mogplex:toggle-app-sidebar";

export function requestAppSidebarToggle() {
  window.dispatchEvent(new Event(APP_SIDEBAR_TOGGLE_EVENT));
}
