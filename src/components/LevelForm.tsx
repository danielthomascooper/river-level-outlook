"use client";
import { useId, useState } from "react";
import LevelScale, { type LevelContext } from "@/components/LevelScale";
import { isWindow, MAX_M, MAX_NOTE, MIN_M, type Level } from "@/lib/mine";

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const num = (s: string): number | null => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const outside = (v: number | null) => v !== null && (v < MIN_M || v > MAX_M);
const RANGE_ERR = `Type a height in metres between ${MIN_M} and ${MAX_M}.`;

export default function LevelForm({ id, was, context, onSave, onCancel }: {
  id: number; was: Level | null; context: LevelContext; onSave: (l: Level) => void; onCancel: () => void;
}) {
  const uid = useId();
  const win = was && isWindow(was) ? was : null;
  const [range, setRange] = useState(!was || !!win);
  const [lo, setLo] = useState(str(win ? win.lo : was && "m" in was ? was.m : null));
  const [hi, setHi] = useState(str(win?.hi));
  const [note, setNote] = useState(was?.note ?? "");
  const [err, setErr] = useState("");
  const a = num(lo), b = num(hi);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const bad = [...e.currentTarget.elements].some((x) => x instanceof HTMLInputElement && x.type === "number" && x.validity.badInput);
    const name = note.trim();
    if (bad || outside(a) || (range && outside(b))) return setErr(RANGE_ERR);
    if (!range) return a === null ? setErr(RANGE_ERR) : onSave({ m: a, note: name });
    if (a === null && b === null) return setErr("Type a low height, a high height or both.");
    if (a !== null && b !== null && a >= b) return setErr("The high height must be above the low one.");
    onSave({ lo: a, hi: b, note: name });
  };
  const box = (k: string, label: string, v: string, set: (s: string) => void) => (
    <div>
      <label htmlFor={uid + k}>{label}</label>
      <input id={uid + k} type="number" inputMode="decimal" step="any" value={v} aria-describedby={err ? `${uid}e` : undefined}
             onChange={(e) => { set(e.target.value); setErr(""); }} />
    </div>
  );

  return (
    <form onSubmit={submit} className="addlevel" noValidate aria-label={was ? "Edit my level" : "My level"}>
      <fieldset className="kind">
        <legend className="sr">Kind</legend>
        <label><input type="radio" name={`${uid}k`} checked={range} onChange={() => { setRange(true); setErr(""); }} />Range</label>
        <label><input type="radio" name={`${uid}k`} checked={!range} onChange={() => { setRange(false); setErr(""); }} />One height</label>
      </fieldset>
      <label htmlFor={`${uid}n`}>Name</label>
      <input id={`${uid}n`} type="text" autoFocus maxLength={MAX_NOTE} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="two">
        {box("a", range ? "Low (m)" : "Height (m)", lo, setLo)}
        {range && box("b", "High (m)", hi, setHi)}
      </div>
      <LevelScale id={id} ctx={context} w={range && (a !== null || b !== null) ? { lo: a, hi: b } : null} at={range ? null : a} />
      {err && <p id={`${uid}e`} role="alert">{err}</p>}
      <p className="links"><button type="submit" className="btn">Save</button><button type="button" className="btn" onClick={onCancel}>Cancel</button></p>
    </form>
  );
}
