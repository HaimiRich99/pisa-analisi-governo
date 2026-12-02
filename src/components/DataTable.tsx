import { useMemo, useState, type ReactNode } from "react";
import { downloadCsv, downloadXlsx, type Cell } from "../lib/export";
import { fold } from "../lib/normalize";
import { Icon } from "./ui";

export interface Column<T> {
  key: string;
  label: string;
  get: (r: T) => Cell;
  render?: (r: T) => ReactNode;
  num?: boolean;
}

export function DataTable<T>({ rows, columns, pageSize = 25, filename, searchable = true, initialSort, empty = "Nessun risultato con questi filtri.", tools }: {
  rows: T[];
  columns: Column<T>[];
  pageSize?: number;
  filename?: string;
  searchable?: boolean;
  initialSort?: { key: string; desc?: boolean };
  empty?: string;
  tools?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!q.trim()) return rows;
    const t = fold(q.trim());
    return rows.filter((r) => columns.some((c) => {
      const v = c.get(r);
      return v != null && fold(String(v)).includes(t);
    }));
  }, [rows, q, columns]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return filtered;
    const dir = sort.desc ? -1 : 1;
    return [...filtered].sort((a, b) => {
      const x = col.get(a), y = col.get(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "it")) * dir;
    });
  }, [filtered, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const view = sorted.slice(cur * pageSize, cur * pageSize + pageSize);
  const exportRows = () => sorted.map((r) => columns.map((c) => c.get(r)));

  return (
    <div className="panel panel--flush">
      {(searchable || filename || tools) && (
        <div className="table-tools">
          <div className="row">
            {searchable && (
              <input className="input" type="search" placeholder="Filtra le righe" aria-label="Filtra le righe della tabella" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
            )}
            {tools}
          </div>
          {filename && (
            <div className="row">
              <button type="button" className="btn btn--ghost" onClick={() => downloadCsv(filename, columns.map((c) => c.label), exportRows())}><Icon name="download" /> CSV</button>
              <button type="button" className="btn btn--ghost" onClick={() => downloadXlsx(filename, [{ name: "Dati", columns: columns.map((c) => c.label), rows: exportRows() }])}><Icon name="download" /> Excel</button>
            </div>
          )}
        </div>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th key={c.key} className={c.num ? "num" : undefined} aria-sort={active ? (sort!.desc ? "descending" : "ascending") : "none"}>
                    <button type="button" onClick={() => setSort(active ? { key: c.key, desc: !sort!.desc } : { key: c.key, desc: !!c.num })}>
                      {c.label}{active ? (sort!.desc ? " ↓" : " ↑") : ""}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {view.length === 0 ? (
              <tr><td colSpan={columns.length} className="muted">{empty}</td></tr>
            ) : (
              view.map((r, i) => (
                <tr key={i}>
                  {columns.map((c) => <td key={c.key} className={c.num ? "num" : undefined}>{c.render ? c.render(r) : (c.get(r) as ReactNode)}</td>)}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        <span>{sorted.length.toLocaleString("it-IT")} righe{q && ` su ${rows.length.toLocaleString("it-IT")}`}. Clic sull'intestazione di una colonna per ordinare.</span>
        {pages > 1 && (
          <span className="pager">
            <button type="button" className="btn btn--ghost" disabled={cur === 0} onClick={() => setPage(cur - 1)}>Precedenti</button>
            <span className="num">{cur + 1} / {pages}</span>
            <button type="button" className="btn btn--ghost" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Successive</button>
          </span>
        )}
      </div>
    </div>
  );
}
