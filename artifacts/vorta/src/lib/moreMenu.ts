// Anything can open the More menu: the bottom bar's More tab, the dashboard's More button.
export const OPEN_MORE_EVENT = "vorta:open-more";
export function openMoreMenu() {
  window.dispatchEvent(new Event(OPEN_MORE_EVENT));
}
