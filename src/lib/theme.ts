export type Theme = "light" | "dark" | "system";
export const THEME_KEY = "rlo.theme.v1";
const EVENT = "rlo:theme";
const DARK = "(prefers-color-scheme: dark)";

// Inlined in <head> so the page never flashes the other theme.
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export function storedTheme(): Theme {
  try { const t = localStorage.getItem(THEME_KEY); return t === "light" || t === "dark" ? t : "system"; } catch { return "system"; }
}
export function setTheme(t: Theme) {
  try { if (t === "system") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, t); } catch { }
  if (t === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  dispatchEvent(new Event(EVENT));
}
export function isDark(): boolean {
  const t = document.documentElement.dataset.theme;
  return t === "dark" || (t !== "light" && matchMedia(DARK).matches);
}
export function onTheme(cb: () => void): () => void {
  const m = matchMedia(DARK);
  m.addEventListener("change", cb); addEventListener(EVENT, cb);
  return () => { m.removeEventListener("change", cb); removeEventListener(EVENT, cb); };
}
