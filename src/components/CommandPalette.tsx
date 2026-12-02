import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useData } from "../data/store";
import { span } from "../lib/format";
import { FONTE_NOME } from "../lib/labels";
import { fold } from "../lib/normalize";
import { searchDocumenti, searchFamiglie, searchPersone } from "../lib/search";

export const PAGES = [
  { to: "/persone", label: "Cerca una persona" },
  { to: "/persone?vista=famiglie", label: "Famiglie" },
  { to: "/confronta", label: "Confronta due persone" },
  { to: "/archivio", label: "Archivio dei documenti" },
  { to: "/analisi", label: "Analisi: tutte le domande" },
  { to: "/analisi/famiglie", label: "Analisi: famiglie al potere" },
  { to: "/analisi/ricambio", label: "Analisi: ricambio nel tempo" },
  { to: "/analisi/cerchi", label: "Analisi: cerchi di potere dei Savi" },
  { to: "/rete", label: "Rete delle co-presenze" },
  { to: "/qualita", label: "Qualità dei dati" },
  { to: "/esporta", label: "Esporta i dati" },
  { to: "/guida", label: "Guida e metodo" },
  { to: "/crediti", label: "Crediti e citazione" },
];

interface Item { group: string; label: string; meta?: string; to: string }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const t = q.trim();
    if (!t) return PAGES.map((p) => ({ group: "Pagine", label: p.label, to: p.to }));
    const out: Item[] = [];
    for (const h of searchPersone(data, t, 7)) {
      const p = data.P.get(h.id);
      if (p) out.push({ group: "Persone", label: p.nome ?? p.id, meta: `${span(p.a0, p.a1)}, ${(p.fonti ?? []).map((f) => FONTE_NOME[f]).join(", ")}`, to: `/persona/${encodeURIComponent(p.id)}` });
    }
    for (const h of searchFamiglie(data, t, 4)) {
      const f = data.F.get(h.id);
      if (f) out.push({ group: "Famiglie", label: f.nome, meta: `${f.persone.length} persone, ${f.tot} attestazioni`, to: `/famiglia/${encodeURIComponent(f.k)}` });
    }
    if (t.length >= 3) {
      for (const h of searchDocumenti(data, t, 5)) {
        const d = data.D.get(h.id);
        if (d) out.push({ group: "Documenti", label: d.tit, meta: d.data ?? (d.y ? String(d.y) : ""), to: `/documento/${encodeURIComponent(d.id)}` });
      }
      out.push({ group: "Documenti", label: `Cerca "${t}" in tutti i documenti`, to: `/archivio?q=${encodeURIComponent(t)}` });
    }
    const ft = fold(t);
    for (const p of PAGES) if (fold(p.label).includes(ft)) out.push({ group: "Pagine", label: p.label, to: p.to });
    return out;
  }, [q, data]);

  if (!open) return null;
  const go = (it?: Item) => {
    if (!it) return;
    onClose();
    nav(it.to);
  };
  let lastGroup = "";
  return (
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Cerca in tutto l'archivio">
        <input
          ref={input}
          className="palette__input"
          placeholder="Cerca una persona, una famiglia, un documento o una pagina"
          value={q}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={items[sel] ? `pal-${sel}` : undefined}
          onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            else if (e.key === "Enter") go(items[sel]);
          }}
        />
        {items.length === 0 ? (
          <p className="palette__empty">Nessun risultato per "{q}". Prova con il solo cognome o con una grafia diversa (es. Bertalotti, Bartalocti).</p>
        ) : (
          <ul className="palette__list" id="palette-list" role="listbox">
            {items.map((it, i) => {
              const head = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              return (
                <li key={`${it.to}-${i}`} role="presentation">
                  {head && <div className="palette__group">{head}</div>}
                  <div id={`pal-${i}`} role="option" aria-selected={i === sel} className="palette__item" onMouseEnter={() => setSel(i)} onClick={() => go(it)}>
                    <span>{it.label}</span>
                    {it.meta && <small>{it.meta}</small>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
