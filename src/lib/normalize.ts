/**
 * Normalizzazione dei nomi per la ricerca. Riprende le regole del vecchio motore (cross_searcher.py):
 * titoli e particelle ignorati, varianti latine/volgari dei nomi di battesimo e delle casate ricondotte
 * a una forma comune. I dizionari arrivano da meta.varianti_nomi (una sola fonte di verita' col Python).
 */
const STOP = new Set([
  "di", "de", "del", "dei", "degli", "della", "delle", "dello", "da", "dal", "dalla", "fu", "q", "qm", "quondam", "olim",
  "ser", "messer", "misser", "signor", "signore", "don", "dompnus", "domino", "dominus", "maestro", "magister", "mastro",
  "frate", "fra", "notarius", "notaro", "cittadino", "pisano", "civis", "pisanus", "e", "et", "d", "nobile", "nobilis",
]);

let firstNames: Record<string, string> = {};
let familyTokens: Record<string, string> = {};
let familyPhrases: [RegExp, string][] = [];

export function configureVariants(v: { famiglie: Record<string, string[]>; nomi: Record<string, string> }) {
  firstNames = Object.fromEntries(Object.entries(v.nomi).map(([k, x]) => [fold(k), fold(x)]));
  familyTokens = {};
  familyPhrases = [];
  for (const [canon, variants] of Object.entries(v.famiglie)) {
    const c = fold(canon).replace(/\s+/g, "");
    for (const raw of [canon, ...variants]) {
      const f = fold(raw).replace(/^(de|da|di|dei|del)\s+/, "");
      if (f.includes(" ")) familyPhrases.push([new RegExp(`\\b${f.replace(/\s+/g, "\\s+")}\\b`, "g"), c]);
      else if (f) familyTokens[f] = c;
    }
  }
  familyPhrases.sort((a, b) => b[0].source.length - a[0].source.length);
}

export function fold(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, " ");
}

/** Testo -> token normalizzati (usato sia per indicizzare sia per la query). */
export function tokenize(text: string): string[] {
  let t = fold(text);
  for (const [re, c] of familyPhrases) t = t.replace(re, c);
  return t.split(/[^a-z0-9]+/).filter(Boolean);
}

export function processTerm(term: string): string | null {
  const t = term.toLowerCase();
  if (STOP.has(t) || t.length < 2) return null;
  return familyTokens[t] ?? firstNames[t] ?? t;
}

/** Evidenzia nel testo le parole della query (per gli snippet dei regesti). */
export function highlightTerms(query: string) {
  return tokenize(query).filter((t) => processTerm(t) !== null && t.length > 2);
}
