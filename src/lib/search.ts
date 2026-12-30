// Every query word must start a word of the name: "Ouse" finds the Great Ouse but not Woodhouse.

export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();

export const words = (s: string) => norm(s).split(" ").filter(Boolean);

export function fit(name: string, q: string[]): 0 | 1 | 2 | 3 {
  if (!q.length) return 0;
  const n = norm(name), qs = q.join(" ");
  if (n === qs) return 3;
  if (n.startsWith(qs)) return 2;
  const nw = n.split(" ");
  return q.every((w) => nw.some((x) => x.startsWith(w))) ? 1 : 0;
}

export function outcode(q: string): string | null {
  const t = norm(q);
  const m = t.includes(" ") ? /^([a-z]{1,2}\d[a-z\d]?) \d(?:[a-z]{0,2})$/.exec(t)
    : /^([a-z]{1,2}\d[a-z\d]?)\d[a-z]{2}$/.exec(t) ?? /^([a-z]{1,2}\d[a-z\d]?)$/.exec(t);
  return m ? m[1].toUpperCase() : null;
}
