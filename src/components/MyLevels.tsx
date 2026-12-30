"use client";
import { useState } from "react";
import LevelForm from "@/components/LevelForm";
import type { LevelContext } from "@/components/LevelScale";
import LevelsTable, { govNote, LEVELS_NOTE } from "@/components/LevelsTable";
import { useMine } from "@/components/useMine";
import { isWindow, MAX_LEVELS, setLevels, type Height, type Level, type Window } from "@/lib/mine";
import type { LeadForecast } from "@/lib/types";
import { boundsText } from "@/lib/windows";
import "@/components/windowbars.css";

export default function MyLevels({ id, leads, held, noChances, govOffset, context }: {
  id: number; leads: LeadForecast[]; held: boolean; noChances: boolean; govOffset?: number | null; context: LevelContext;
}) {
  const levels = useMine().levels[String(id)] ?? [];
  const [form, setForm] = useState<{ was: Level | null } | null>(null);
  const heights = levels.filter((l): l is Height => !isWindow(l)), windows = levels.filter(isWindow);
  const gov = govNote(govOffset);

  const save = (l: Level) => {
    const i = form?.was ? levels.indexOf(form.was) : -1;
    setLevels(id, i >= 0 ? levels.map((x, j) => (j === i ? l : x)) : [...levels, l]);
    setForm(null);
  };
  const remove = (l: Level) => { setLevels(id, levels.filter((x) => x !== l)); if (form?.was === l) setForm(null); };
  const edit = (l: Level) => setForm({ was: l });

  return (
    <section id="my-levels" aria-labelledby={levels.length ? "my-h" : undefined} className="mylevelsec">
      {levels.length > 0 && <h2 id="my-h">My levels</h2>}
      {windows.length > 0 && (
        <ul className="mywin">
          {windows.map((w: Window, i) => (
            <li key={i}>
              <span className="nm">{w.note ? <><b>{w.note}</b><span>{boundsText(w)}</span></> : <b>{boundsText(w)}</b>}</span>
              <span className="acts">
                <button type="button" className="btn small" onClick={() => edit(w)}>Edit<span className="sr"> {w.note || boundsText(w)}</span></button>
                <button type="button" className="btn small" onClick={() => remove(w)}>Remove<span className="sr"> {w.note || boundsText(w)}</span></button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {heights.length > 0 && (
        <>
          <LevelsTable levels={heights} leads={leads} noChances={noChances} held={held} onEdit={edit} onRemove={remove} />
          {!held && <p className="sub">{LEVELS_NOTE}</p>}
        </>
      )}
      {levels.length > 0 && gov && <p className="sub">{gov}</p>}
      {form ? <LevelForm key={form.was ? levels.indexOf(form.was) : "new"} id={id} was={form.was} context={context} onSave={save} onCancel={() => setForm(null)} />
        : levels.length < MAX_LEVELS && <p><button type="button" className="btn" onClick={() => setForm({ was: null })}>+ My level</button></p>}
    </section>
  );
}
