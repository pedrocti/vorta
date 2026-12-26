// Smartsupp live chat inside the app, with no floating bubble: the chat script is
// only loaded when someone taps "Chat now", it opens straight into the chat
// window, and closing it hides it again.
const SMARTSUPP_KEY = "b8eefef2db5bad94428bcb64520f3f766ebccc91";

type Smartsupp = ((...args: unknown[]) => void) & { _?: unknown[] };
declare global {
  interface Window {
    smartsupp?: Smartsupp;
    _smartsupp?: Record<string, unknown>;
  }
}

let loaded = false;

function load() {
  if (loaded || window.smartsupp) {
    loaded = true;
    return;
  }
  window._smartsupp = window._smartsupp || {};
  window._smartsupp["key"] = SMARTSUPP_KEY;
  // Smartsupp's own loader: calls made before the script arrives are queued.
  const queue: Smartsupp = Object.assign((...args: unknown[]) => { queue._!.push(args); }, { _: [] as unknown[] });
  window.smartsupp = queue;
  const s = document.createElement("script");
  s.type = "text/javascript";
  s.charset = "utf-8";
  s.async = true;
  s.src = "https://www.smartsuppchat.com/loader.js?";
  document.head.appendChild(s);
  // Never leave the launcher bubble behind: hide it now and after every close.
  window.smartsupp("theme:color", "#5f6168"); // grey, matching the site
  window.smartsupp("chat:hide");
  window.smartsupp("on", "chat:close", () => window.smartsupp?.("chat:hide"));
  loaded = true;
}

export function openLiveChat(visitor?: { name?: string; email?: string }) {
  load();
  const chat = window.smartsupp!;
  if (visitor?.name) chat("name", visitor.name);
  if (visitor?.email) chat("email", visitor.email);
  chat("chat:show");
  chat("chat:open");
}
