export interface Entry<P = unknown> {
  place?: P | null; q?: string | null;
  pushed?: boolean;
  clean?: boolean;
}
export interface Change<P = unknown> { g?: number | null; r?: string | null; k?: string | null; place?: P | null; q?: string | null }

export function nextEntry<P>(href: string, old: Entry<P>, p: Change<P>, how: "push" | "replace"): { url: string; rlo: Entry<P> } {
  const u = new URL(href), had = u.searchParams.has("g") || u.searchParams.has("r") || !!old.place || !!old.q;
  const put = (k: string, v: string | number | null | undefined) => {
    if (v === null) u.searchParams.delete(k); else if (v !== undefined) u.searchParams.set(k, String(v));
  };
  u.searchParams.delete("d");
  put("g", p.g);
  put("r", p.r);
  put("k", p.k);
  return { url: `${u.pathname}${u.search}${u.hash}`,
           rlo: { place: p.place !== undefined ? p.place : old.place ?? null, q: p.q !== undefined ? p.q : old.q ?? null,
                  pushed: how === "push" || !!old.pushed, clean: how === "push" ? !had : !!old.clean } };
}

export const riverHow = (href: string): "push" | "replace" => { const u = new URL(href).searchParams; return u.has("g") || u.has("r") ? "replace" : "push"; };
