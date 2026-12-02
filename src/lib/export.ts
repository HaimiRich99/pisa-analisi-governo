export type Cell = string | number | boolean | null | undefined;

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function toCsv(columns: string[], rows: Cell[][]) {
  const esc = (v: Cell) => {
    if (v == null) return "";
    const s = String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // separatore ";" e BOM: si apre correttamente in Excel con impostazioni italiane
  return "﻿" + [columns, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}

export function downloadCsv(filename: string, columns: string[], rows: Cell[][]) {
  save(new Blob([toCsv(columns, rows)], { type: "text/csv;charset=utf-8" }), filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

export async function downloadXlsx(filename: string, sheets: { name: string; columns: string[]; rows: Cell[][] }[]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.columns, ...s.rows.map((r) => r.map((v) => (v == null ? "" : v)))]);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  save(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

export function downloadText(filename: string, text: string, type = "text/markdown;charset=utf-8") {
  save(new Blob([text], { type }), filename);
}

export async function downloadZip(filename: string, files: { name: string; content: string | Blob }[]) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.content);
  save(await zip.generateAsync({ type: "blob" }), filename);
}
