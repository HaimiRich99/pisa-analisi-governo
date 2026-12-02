import { useId, useMemo, useState } from "react";
import { useData } from "../data/store";
import { span } from "../lib/format";
import { searchPersone } from "../lib/search";

export function PersonPicker({ label, value, onChange }: { label: string; value?: string; onChange: (id: string) => void }) {
  const data = useData();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const id = useId();
  const hits = useMemo(() => searchPersone(data, q, 8).map((h) => data.P.get(h.id)!).filter(Boolean), [q, data]);
  const cur = value ? data.P.get(value) : undefined;
  const choose = (pid: string) => {
    onChange(pid);
    setQ("");
    setOpen(false);
  };
  return (
    <div className="field picker">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        placeholder={cur ? `${cur.nome} (${cur.id})` : "Scrivi un nome o un ID"}
        value={q}
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={`${id}-l`}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setSel(0); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
          else if (e.key === "Enter" && hits[sel]) choose(hits[sel].id);
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && hits.length > 0 && (
        <ul className="picker__list" id={`${id}-l`} role="listbox">
          {hits.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === sel} onMouseDown={() => choose(p.id)}>
              <span className="person-name">{p.nome}</span> <span className="small muted">{span(p.a0, p.a1)} · {p.id}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
