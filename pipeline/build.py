"""
Build dei dati per l'app statica.

Legge  data/sources/  (consegne Gemini + fonti storiche importate con import_sources.py)
Scrive public/data/*.json  (letti dall'app)  e  tests/fixtures/parity.json  (test di parita' JS/Python)

Uso (dalla cartella app-react):  python pipeline/build.py
Esce con codice 1 e un messaggio chiaro se una fonte non rispetta lo schema atteso.
"""
from __future__ import annotations

import collections
import datetime as dt
import json
import re
import sys
import unicodedata
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ruoli import classify  # noqa: E402

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "sources"
OUT = ROOT / "public" / "data"
FIX = ROOT / "tests" / "fixtures"

ID_RE = re.compile(r"\b\d{1,5}_\d{4}\b")
YEAR_RE = re.compile(r"\b(1[2-4]\d\d)\b")
MESI = {m: i + 1 for i, m in enumerate(
    ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"])}
MESI_ABBR = {k[:3]: v for k, v in MESI.items()}

PREFIX_QUARTIERE = {"01": "Ponte", "002": "Medio", "0003": "Foriporta", "00004": "Kinzica",
                    "2": "Ponte", "22": "Medio", "222": "Foriporta", "2222": "Kinzica"}
PREFIX_SERIE = {"01": "Anzianato", "002": "Anzianato", "0003": "Anzianato", "00004": "Anzianato",
                "1": "Cancellieri degli Anziani", "11": "Notai degli Anziani", "111": "Cancellieri maggiori",
                "2": "Consiglio dei Savi", "22": "Consiglio dei Savi", "222": "Consiglio dei Savi", "2222": "Consiglio dei Savi",
                "22222": "Consiglio dei Savi", "3": "Comune A 39", "4": "Comune A 145 e 148", "5": "Diplomatico"}
PREFIX_PRIORITY = ["01", "002", "0003", "00004", "1", "11", "111", "2", "22", "222", "2222", "22222", "3", "4", "5"]

FONTI = {
    "ANZ": "Anzianato",
    "SAV": "Consiglio dei Savi",
    "A39": "Comune A 39 (elezioni)",
    "A145": "Comune A 145 (spese)",
    "DIPL": "Diplomatico (pergamene)",
    "CANC": "Registri di cancelleria (A 66-70)",
}

# Slot della griglia degli Anziani: (nome, famiglia, mestiere, id, ruolo, quartiere). Nomi di colonna come nel file.
ANZ_SLOTS = [
    ("NOME PRIORE PONTE", "Nota Priore Ponte", "Altre Note Priore Ponte", "ID PRIORE PONTE", "priore", "Ponte"),
    ("NOME ANZIANO PONTE #1", "Note Anziano Ponte #1", "Altra Nota Anziano Ponte #1", "ID ANZIANO PONTE I", "anziano #1", "Ponte"),
    ("NOME ANZIANO PONTE #2", "Nota Anziano Ponte #2", "Altra Note Anziano Ponte #2", "ID ANZIANO PONTE 2", "anziano #2", "Ponte"),
    ("PRIORE MEDIO", "Note Priore Medio", "Altra Nota Priore Medio", "ID PRIORE MEDIO", "priore", "Medio"),
    ("NOME ANZIANO MEDIO #1", "Note Anziano Medio #1", "Altra Nota Anziano Medio #1", "ID ANZIANO MEDIO 1", "anziano #1", "Medio"),
    ("NOME ANZIANO MEDIO #2", "Note Anziano Medio #2", "Altra Nota Anziano Medio #2", "ID ANZIANO MEDIO 2", "anziano #2", "Medio"),
    ("NOME PRIORE FORIPORTA", "Note Priore Foriporta", "Altre Note Priore Foriporta", "ID PRIORE FORIPORTA", "priore", "Foriporta"),
    ("NOME ANZIANO FORIPORTA #1", "Note Anziano Foriporta #1", "Altra Nota Anziano Foriporta #1", "ID ANZIANO FORIPORTA", "anziano #1", "Foriporta"),
    ("NOME ANZIANO FORIPORTA #2", "Note Anziano Foriporta #2", "Altra Nota Anziano Foriporta #2", "ID ANZIANO FORIPORTA 2", "anziano #2", "Foriporta"),
    ("NOME PRIORE KINZICA", "Note Priore Kinzica", "Altra Nota Priore Kinzica", "ID PRIORE KINZICA", "priore", "Kinzica"),
    ("ANZIANO KINZICA #1", "Note Anziano Kinzica #1", "Altra Nota Anziano Kinzica #1", "ID ANZIANO KINZICA 1", "anziano #1", "Kinzica"),
    ("NOME ANZIANO KINZICA #2", "Note Anziano Kinzica #2", "Altra Nota Anziano Kinzica #2", "ID ANZIANI KINZICA 2", "anziano #2", "Kinzica"),
    ("NOME CANCELLIERE ANZIANI", "Note Cancelliere Anziani", "Altra nota Cancelliere Anziani", "ID CANCELLIERE ANZIANI", "cancelliere anziani", None),
    ("NOME NOTAIO ANZIANI", "Note Notaio Anziani", "Altra Nota Notaio Anziani", "ID NOTAIO ANZIANI", "notaio anziani", None),
    ("Canc. Maior", "Nota Canc. Maior", None, "ID CANCELLIERE MAGGIORE DEGLI ANZIANI", "canc. maior", None),
]


class BuildError(Exception):
    pass


# ----------------------------------------------------------------------------- utilita'
def clean(v):
    if v is None:
        return None
    try:
        if pd.isna(v):
            return None
    except (TypeError, ValueError):
        pass
    s = " ".join(str(v).replace("\xa0", " ").split())
    if s.endswith(".0") and s[:-2].isdigit():
        s = s[:-2]
    return s or None


def year_of(*texts):
    for t in texts:
        t = clean(t)
        if not t:
            continue
        m = YEAR_RE.search(t.replace("[", "").replace("]", ""))
        if m:
            return int(m.group(1))
    return None


def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def prefix(pid: str) -> str:
    return pid.split("_")[0]


def read_csv(rel: str) -> pd.DataFrame:
    p = SRC / rel
    if not p.exists():
        raise BuildError(f"Fonte mancante: data/sources/{rel}")
    return pd.read_csv(p, sep=";", encoding="utf-8-sig", dtype=str)


def read_xlsx(rel: str, sheet) -> pd.DataFrame:
    p = SRC / rel
    if not p.exists():
        raise BuildError(f"Fonte mancante: data/sources/{rel}")
    try:
        return pd.read_excel(p, sheet_name=sheet, dtype=str)
    except ValueError as e:
        raise BuildError(f"{rel}: foglio '{sheet}' non trovato ({e})")


def require(df: pd.DataFrame, cols, where: str):
    norm = {" ".join(str(c).split()).lower(): c for c in df.columns}
    out = {}
    for c in cols:
        if c is None:
            continue
        k = " ".join(c.split()).lower()
        if k not in norm:
            raise BuildError(f"{where}: colonna attesa '{c}' non trovata. Colonne presenti: {list(df.columns)}")
        out[c] = norm[k]
    return out


def mode(values, prefer_long=False):
    vals = [v for v in values if v]
    if not vals:
        return None
    c = collections.Counter(vals)
    best = max(c.items(), key=lambda kv: (kv[1], len(kv[0]) if prefer_long else 0))
    return best[0]


def drop_none(d: dict) -> dict:
    return {k: v for k, v in d.items() if v is not None and v != [] and v != ""}


def seduta_doc(data: str | None, anno):
    """Documento 'seduta' per i Savi: data piena -> SAV-AAAA-MM-GG, altrimenti seduta non datata dell'anno."""
    if data:
        m = re.search(r"(\d{1,2})\s+([a-zA-Z]+)\s+(1[34]\d\d)", data)
        if m and m.group(2).lower() in MESI:
            d, mo, y = int(m.group(1)), MESI[m.group(2).lower()], int(m.group(3))
            return f"SAV-{y}-{mo:02d}-{d:02d}", f"Seduta del {int(m.group(1))} {m.group(2).lower()} {y}", y, True
    y = year_of(data) or (int(float(anno)) if clean(anno) else None)
    return f"SAV-{y}-nd", f"Sedute {y} senza data", y, False


# ----------------------------------------------------------------------------- normalizzazioni
class Famiglie:
    PARTICLES = re.compile(r"^(de'|de|da|dei|del|della|degli|delli|di|d')\s+", re.I)

    def __init__(self, varianti: dict):
        self.lookup = {}
        for canon, vs in varianti.items():
            for v in vs + [canon]:
                self.lookup[self._k(v)] = self._k(canon)
        self.forms = collections.defaultdict(collections.Counter)

    def _k(self, s: str) -> str:
        s = strip_accents(s.lower()).replace("’", "'").strip()
        s = self.PARTICLES.sub("", s)
        return re.sub(r"[^a-z' ]", "", s).strip()

    def key(self, s):
        s = clean(s)
        if not s or s.lower() in ("nan", "?", "-", "\\"):
            return None
        k = self._k(s)
        k = self.lookup.get(k, k)
        if not k:
            return None
        self.forms[k][s] += 1
        return k

    def display(self, k):
        if not k:
            return None
        forms = self.forms.get(k)
        return forms.most_common(1)[0][0] if forms else k.title()


class Mestieri:
    def __init__(self, glossario: pd.DataFrame):
        self.lookup = {}
        c = require(glossario, ["Termine nel Database (e varianti)", "Traduzione Storiografica Accreditata",
                                "Categoria / Settore Socio-Professionale"], "legacy/mestieri_glossario.csv")
        for _, r in glossario.iterrows():
            trad, sett = clean(r[c["Traduzione Storiografica Accreditata"]]), clean(r[c["Categoria / Settore Socio-Professionale"]])
            for v in re.split(r"\s*/\s*|\s*,\s*", clean(r[c["Termine nel Database (e varianti)"]]) or ""):
                v = v.strip(" .").lower()
                if v:
                    self.lookup[v] = (trad, sett)
            if trad:
                self.lookup.setdefault(trad.lower(), (trad, sett))

    def norm(self, s):
        s = clean(s)
        if not s:
            return None, None
        k = s.strip(" .").lower()
        first = re.split(r"[\s(/,]", k)[0]
        for cand in (k, first):
            # forme latine -> volgari (Tabernarius -> tabernario, Faber resta Faber)
            for v in (cand, re.sub(r"ius$", "io", cand), re.sub(r"us$", "o", cand), re.sub(r"(i|e)s$", "e", cand)):
                if v in self.lookup:
                    return self.lookup[v]
        return s, None


class Alias:
    """Union-find sugli ID primari/secondari. L'ID canonico e' quello della serie 'piu' alta'."""

    def __init__(self):
        self.parent = {}
        self.pairs = collections.Counter()

    def find(self, a):
        self.parent.setdefault(a, a)
        while self.parent[a] != a:
            self.parent[a] = self.parent[self.parent[a]]
            a = self.parent[a]
        return a

    def add(self, primary, secondary_cell):
        primary = clean(primary)
        if not primary:
            return
        for s in ID_RE.findall(clean(secondary_cell) or ""):
            if s == primary:
                continue
            self.pairs[(primary, s)] += 1
            ra, rb = self.find(primary), self.find(s)
            if ra != rb:
                self.parent[rb] = ra

    @staticmethod
    def rank(pid):
        p = prefix(pid)
        return (PREFIX_PRIORITY.index(p) if p in PREFIX_PRIORITY else 99, pid)

    def canonical_map(self):
        groups = collections.defaultdict(list)
        for a in list(self.parent):
            groups[self.find(a)].append(a)
        cmap = {}
        for members in groups.values():
            best = min(members, key=self.rank)
            for m in members:
                cmap[m] = best
        return cmap


# ----------------------------------------------------------------------------- lettura fonti
def load_anziani(att, docs, fam: Famiglie, mest: Mestieri, quality):
    rel = "anziani/Id Anziani.xlsx"
    df = read_xlsx(rel, 0)
    cols = require(df, ["ANNO", "MESI"] + [c for s in ANZ_SLOTS for c in s[:4]], rel)
    for idx, row in df.iterrows():
        m = idx + 1
        anno, mesi = clean(row[cols["ANNO"]]), clean(row[cols["MESI"]])
        y = year_of(anno)
        did = f"ANZ-{m}"
        docs[did] = {"id": did, "f": "ANZ", "tit": f"Collegio di {mesi or '?'} {anno or ''}".strip(), "y": y,
                     "data": f"{mesi or ''} {anno or ''}".strip(), "serie": "Anzianato", "tipo": "Collegio degli Anziani", "m": m}
        for name_c, fam_c, prof_c, id_c, ruolo, q in ANZ_SLOTS:
            name = clean(row[cols[name_c]])
            ids = ID_RE.findall(clean(row[cols[id_c]]) or "")
            if not name and not ids:
                continue
            famv = clean(row[cols[fam_c]])
            profv = clean(row[cols[prof_c]]) if prof_c else None
            names = [name]
            if len(ids) > 1:
                parts = [p.strip() for p in re.split(r"\s*//\s*|\s+/\s+", name or "") if p.strip()]
                names = parts if len(parts) == len(ids) else [name] * len(ids)
                quality["celle_multi_id"].append({"mandato": m, "anno": anno, "mesi": mesi, "ruolo": ruolo, "nome": name, "id": ids})
            if not ids:
                ids = [None]
                quality["senza_id"].append({"fonte": "ANZ", "mandato": m, "anno": anno, "ruolo": ruolo, "nome": name})
            for pid, nm in zip(ids, names):
                prof, sett = mest.norm(profv)
                att.append(drop_none({"p": pid, "f": "ANZ", "d": did, "r": ruolo, "nf": nm, "y": y, "q": q, "m": m, "mesi": mesi,
                                      "anno": anno, "fk": fam.key(famv), "prof": prof, "sett": sett, "profo": profv if prof != profv else None}))


def load_savi(att, docs, anag, alias: Alias, fam: Famiglie):
    a = read_csv("savi/Anagrafica_Savi_Master_CON_A148.csv")
    c = require(a, ["ID_Individuo", "ID_Secondario", "Nome_Normalizzato", "Famiglia", "Profilo_Sociale", "Varianti_Schedatura",
                    "Cursus_Anzianato_Note", "Criterio_Disambiguazione", "Quartieri_Savo"], "savi/Anagrafica_Savi")
    for _, r in a.iterrows():
        pid = clean(r[c["ID_Individuo"]])
        alias.add(pid, r[c["ID_Secondario"]])
        anag["SAV"][pid] = {"nome": clean(r[c["Nome_Normalizzato"]]), "fk": fam.key(r[c["Famiglia"]]), "prof": clean(r[c["Profilo_Sociale"]]),
                            "var": re.split(r"\s*//\s*|\s*;\s*", clean(r[c["Varianti_Schedatura"]]) or ""),
                            "crit": clean(r[c["Criterio_Disambiguazione"]]), "cursus": clean(r[c["Cursus_Anzianato_Note"]])}
    s = read_csv("savi/Attestazioni_Verticali_Savi_CON_A148.csv")
    c = require(s, ["ID_Individuo", "ID_Secondario", "Quartiere_Savo", "Nome_Come_Da_Schedatura", "Famiglia", "Profilo_Sociale",
                    "Data_Seduta_Pulita", "Anno_Stile_Pisano", "Nota_Seduta"], "savi/Attestazioni_Verticali_Savi")
    for _, r in s.iterrows():
        pid = clean(r[c["ID_Individuo"]])
        alias.add(pid, r[c["ID_Secondario"]])
        data = clean(r[c["Data_Seduta_Pulita"]])
        did, tit, y, datata = seduta_doc(data, r[c["Anno_Stile_Pisano"]])
        if did not in docs:
            docs[did] = {"id": did, "f": "SAV", "tit": tit, "y": y, "data": data if datata else str(y), "serie": "Consiglio dei Savi",
                         "tipo": "Seduta" if datata else "Attestazioni senza data di seduta", "datata": datata}
        q = clean(r[c["Quartiere_Savo"]])
        att.append(drop_none({"p": pid, "f": "SAV", "d": did, "r": "savio", "nf": clean(r[c["Nome_Come_Da_Schedatura"]]), "y": y,
                              "q": q.title() if q and q != "APOLIDE" else None, "data": data, "fk": fam.key(r[c["Famiglia"]]),
                              "ps": clean(r[c["Profilo_Sociale"]]), "note": clean(r[c["Nota_Seduta"]])}))


def load_registro(att, docs, anag, alias, fam, code, att_rel, schede_df, schede_where, extra_col):
    """Comune A 39 / A 145: un documento per riga della schedatura, attestazioni verticali con Riga_Excel."""
    c = require(schede_df, ["N. Carta", "Regesto", "Data", "Tipologia Documento"], schede_where)
    registro = "Comune A 39" if code == "A39" else "Comune A 145"
    testi = {}
    for i, r in schede_df.iterrows():
        riga = i + 2
        did = f"{code}-r{riga}"
        carta = clean(r[c["N. Carta"]])
        data = clean(r[c["Data"]])
        docs[did] = drop_none({"id": did, "f": code, "tit": f"{registro}, c. {carta or '?'}", "y": year_of(data), "data": data,
                               "serie": registro, "tipo": clean(r[c["Tipologia Documento"]]), "reg": clean(r[c["Regesto"]]), "car": carta,
                               "ogg": clean(r.get("Oggetto")), "uff": clean(r.get("Carica / Ufficio")), "dur": clean(r.get("Durata Carica"))})
        t = drop_none({"tr": clean(r.get("Trascrizione")), "note": clean(r.get("Note Documento")), "form": clean(r.get("Formulario importante"))})
        if t:
            testi[did] = t
    a = read_csv(att_rel)
    cols = ["ID_Individuo", "ID_Secondario", "Riga_Excel", "Ruolo_Nell_Atto", "Nome_Come_Da_Fonte", "Nome_Normalizzato_Proposto",
            "Famiglia", "Profilo_Sociale", "Criterio_ID", extra_col]
    c = require(a, cols, att_rel)
    for _, r in a.iterrows():
        pid = clean(r[c["ID_Individuo"]])
        alias.add(pid, r[c["ID_Secondario"]])
        riga = clean(r[c["Riga_Excel"]])
        did = f"{code}-r{int(float(riga))}" if riga else None
        doc = docs.get(did, {})
        ruolo = clean(r[c["Ruolo_Nell_Atto"]])
        rec = {"p": pid, "f": code, "d": did, "r": ruolo, "nf": clean(r[c["Nome_Come_Da_Fonte"]]), "nn": clean(r[c["Nome_Normalizzato_Proposto"]]),
               "y": doc.get("y") or year_of(r.get("Data")), "data": clean(r.get("Data")) or doc.get("data"), "fk": fam.key(r[c["Famiglia"]]),
               "ps": clean(r[c["Profilo_Sociale"]]), "uff": clean(r[c[extra_col]]), "crit": clean(r[c["Criterio_ID"]]),
               "note": clean(r.get("Note_Prosopografiche"))}
        if code == "A145" and ruolo:
            parts = [x.strip() for x in ruolo.split("/", 1)]
            rec["rap"], rec["fun"] = parts[0], (parts[1] if len(parts) > 1 else None)
        att.append(drop_none(rec))
    return testi


def load_diplomatico(att, docs, anag, alias, fam, override, quality):
    rel = "diplomatico/Diplomatico_Master_Unificato_COMPILATO_CORRETTO.xlsx"
    an = read_xlsx(rel, "Anagrafica_Diplomatico_Master")
    c = require(an, ["ID_Individuo", "ID_Secondario", "Nome_Normalizzato", "Famiglia", "Profilo_Sociale", "Mestieri_Titoli",
                     "Varianti_Testuali", "Criterio_ID", "Cappelle_Origini"], rel + " / Anagrafica")
    for _, r in an.iterrows():
        pid = clean(r[c["ID_Individuo"]])
        alias.add(pid, r[c["ID_Secondario"]])
        anag["DIPL"][pid] = {"nome": clean(r[c["Nome_Normalizzato"]]), "fk": fam.key(r[c["Famiglia"]]), "prof": clean(r[c["Profilo_Sociale"]]),
                             "var": re.split(r"\s*//\s*|\s*;\s*|\s*\|\s*", clean(r[c["Varianti_Testuali"]]) or ""),
                             "mest": clean(r[c["Mestieri_Titoli"]]), "crit": clean(r[c["Criterio_ID"]]), "cap": clean(r[c["Cappelle_Origini"]])}
    per = read_xlsx(rel, "Pergamene_Master_478")
    c = require(per, ["Blocco_Schedatura", "Fondo", "Segnatura", "Link_ICAR", "Data_Estratta", "Regesto", "Trascrizione_Traduzione",
                      "Note_Gennaro", "Link_Secondari"], rel + " / Pergamene")
    testi = {}
    for _, r in per.iterrows():
        seg = clean(r[c["Segnatura"]])
        if not seg:
            continue
        data = clean(r[c["Data_Estratta"]])
        docs[seg] = drop_none({"id": seg, "f": "DIPL", "tit": f"Pergamena {seg}", "y": year_of(data), "data": data, "serie": clean(r[c["Fondo"]]),
                               "tipo": "Pergamena", "reg": clean(r[c["Regesto"]]), "link": clean(r[c["Link_ICAR"]]), "link2": clean(r[c["Link_Secondari"]]),
                               "blocco": clean(r[c["Blocco_Schedatura"]]), "notag": clean(r[c["Note_Gennaro"]]), "seg": seg})
        t = drop_none({"tr": clean(r[c["Trascrizione_Traduzione"]])})
        if t:
            testi[seg] = t
    at = read_xlsx(rel, "Attestazioni_Verticali_Master")
    c = require(at, ["ID_Individuo", "ID_Secondario", "Segnatura", "Link_ICAR", "Data_Pergamena", "Ruolo_Nell_Atto", "Nome_Come_Da_Fonte",
                     "Nome_Normalizzato_Proposto", "Famiglia", "Profilo_Sociale", "Cappella_Origine", "Mestiere_Titolo",
                     "Note_Prosopografiche", "Criterio_ID"], rel + " / Attestazioni")
    unclassified = collections.Counter()
    for _, r in at.iterrows():
        pid = clean(r[c["ID_Individuo"]])
        alias.add(pid, r[c["ID_Secondario"]])
        seg = clean(r[c["Segnatura"]])
        ruolo = clean(r[c["Ruolo_Nell_Atto"]])
        k = classify(ruolo)
        manual = override.get(ruolo or "")
        cats = [x for x in k["categorie"].split(" | ") if x]
        main = [x for x in k["categoria_principale"].split(" | ") if x]
        if manual:
            main = [x.strip() for x in manual.split("|") if x.strip()]
            cats = sorted(set(cats) | set(main))
        if not cats:
            unclassified[ruolo] += 1
        data = clean(r[c["Data_Pergamena"]])
        doc = docs.get(seg, {})
        att.append(drop_none({"p": pid, "f": "DIPL", "d": seg, "r": ruolo, "cat": main, "cats": cats,
                              "kin": [x for x in k["parentela"].split(" | ") if x], "cit": True if k["citato"] else None,
                              "nf": clean(r[c["Nome_Come_Da_Fonte"]]), "nn": clean(r[c["Nome_Normalizzato_Proposto"]]),
                              "y": year_of(data) or doc.get("y"), "data": data or doc.get("data"), "fk": fam.key(r[c["Famiglia"]]),
                              "ps": clean(r[c["Profilo_Sociale"]]), "cap": clean(r[c["Cappella_Origine"]]),
                              "mest": clean(r[c["Mestiere_Titolo"]]), "note": clean(r[c["Note_Prosopografiche"]]), "crit": clean(r[c["Criterio_ID"]])}))
    quality["ruoli_non_classificati"] = [{"ruolo": k, "n": v} for k, v in unclassified.most_common()]
    return testi


def load_cancelleria(docs):
    df = read_csv("cancelleria/schedature_cancelleria.csv")
    c = require(df, ["Registro", "Pagina", "Regesto"], "cancelleria/schedature_cancelleria.csv")
    testi = {}
    counters = collections.Counter()
    for _, r in df.iterrows():
        reg = clean(r[c["Registro"]])
        counters[reg] += 1
        did = f"CANC-{reg.replace('Comune A ', 'A')}-{counters[reg]}"
        data = clean(r.get("Data"))
        docs[did] = drop_none({"id": did, "f": "CANC", "tit": f"{reg}, p. {clean(r[c['Pagina']]) or '?'}", "y": year_of(data),
                               "data": data, "serie": reg, "tipo": "Scheda di cancelleria", "reg": clean(r[c["Regesto"]]),
                               "car": clean(r[c["Pagina"]]), "attori": clean(r.get("Attori"))})
        t = drop_none({"tr": clean(r.get("Trascrizione")), "trad": clean(r.get("Traduzione")), "note": clean(r.get("Note Pagina / Documento")),
                       "rifl": clean(r.get("Riflessioni"))})
        if t:
            testi[did] = t
    return testi


# ----------------------------------------------------------------------------- persone e famiglie
def build_persone(att, anag, cmap, fam: Famiglie):
    by = collections.defaultdict(list)
    for a in att:
        if a.get("p"):
            a["p"] = cmap.get(a["p"], a["p"])
            by[a["p"]].append(a)
    rev = collections.defaultdict(list)
    for k, v in cmap.items():
        if k != v:
            rev[v].append(k)
    persone = []
    for pid, rows in by.items():
        ids = [pid] + rev.get(pid, [])
        an = [anag[src][i] for src in ("SAV", "DIPL", "A145") for i in ids if i in anag[src]]
        nome = next((x["nome"] for x in an if x.get("nome")), None) or mode([r.get("nn") for r in rows]) \
            or mode([r.get("nf") for r in rows], prefer_long=True)
        fk = next((x["fk"] for x in an if x.get("fk")), None) or mode([r.get("fk") for r in rows])
        prof = next((x["prof"] for x in an if x.get("prof")), None) or mode([r.get("ps") for r in rows])
        varianti = sorted({r["nf"] for r in rows if r.get("nf")} | {v for x in an for v in x.get("var", []) if v} - {nome})
        anni = [r["y"] for r in rows if r.get("y")]
        q = PREFIX_QUARTIERE.get(prefix(pid)) or mode([r.get("q") for r in rows if r["f"] == "ANZ"]) or mode([r.get("q") for r in rows])
        mest = {r["prof"] for r in rows if r.get("prof")} | {r["mest"] for r in rows if r.get("mest")} \
            | {m.strip() for x in an for m in re.split(r"\s*[;/|]\s*", x.get("mest") or "") if m.strip()}
        cap = {r["cap"] for r in rows if r.get("cap")}
        flags = []
        if anni and max(anni) - min(anni) > 25:
            flags.append("arco>25")
        qs = {r["q"] for r in rows if r["f"] == "ANZ" and r.get("q")}
        if len(qs) > 1:
            flags.append("quartieri")
        persone.append(drop_none({
            "id": pid, "nome": nome, "fk": fk, "fam": fam.display(fk), "prof": prof, "q": q, "serie": PREFIX_SERIE.get(prefix(pid)),
            "var": varianti[:30], "fonti": sorted({r["f"] for r in rows}, key=list(FONTI).index), "a0": min(anni) if anni else None,
            "a1": max(anni) if anni else None, "n": len(rows),
            "crit": next((x["crit"] for x in an if x.get("crit")), None) or mode([r.get("crit") for r in rows]),
            "cursus": next((x.get("cursus") for x in an if x.get("cursus")), None),
            "alias": sorted(rev.get(pid, [])), "mest": sorted(mest)[:12], "cap": sorted(cap)[:8], "flags": flags,
        }))
    persone.sort(key=lambda p: Alias.rank(p["id"]))
    return persone


def build_famiglie(persone, att, fam: Famiglie, profili: pd.DataFrame, sintesi: pd.DataFrame):
    prof_by = {}
    if profili is not None and len(profili):
        c0 = profili.columns[0]
        fasi = [c for c in profili.columns[2:7]]
        for _, r in profili.iterrows():
            k = fam.key(r[c0])
            if k:
                prof_by[k] = {"profilo": clean(r.get("Profilo e Fazione Politica")), "stima": clean(r.iloc[1]),
                              "fasi": {f: clean(r[f]) for f in fasi if clean(r[f])}}
    sint_by = {}
    if sintesi is not None and len(sintesi):
        for _, r in sintesi.iterrows():
            k = fam.key(r.get("Famiglia / Lignaggio"))
            if k:
                sint_by[k] = {"qprinc": clean(r.get("Quartiere Principale")), "esponenti": clean(r.get("Esponenti Principali Rilevati nel Database"))}
    fams = collections.defaultdict(lambda: {"persone": [], "nAtt": collections.Counter(), "q": collections.Counter(), "anni": []})
    pmap = {p["id"]: p for p in persone}
    for p in persone:
        if p.get("fk"):
            fams[p["fk"]]["persone"].append(p["id"])
    for a in att:
        k = a.get("fk") or (pmap.get(a.get("p"), {}).get("fk"))
        if not k:
            continue
        f = fams[k]
        f["nAtt"][a["f"]] += 1
        if a.get("q"):
            f["q"][a["q"]] += 1
        if a.get("y"):
            f["anni"].append(a["y"])
    out = []
    for k, f in fams.items():
        out.append(drop_none({"k": k, "nome": fam.display(k), "persone": sorted(set(f["persone"]), key=Alias.rank), "nAtt": dict(f["nAtt"]),
                              "tot": sum(f["nAtt"].values()), "q": dict(f["q"]), "a0": min(f["anni"]) if f["anni"] else None,
                              "a1": max(f["anni"]) if f["anni"] else None, "grafie": [s for s, _ in fam.forms[k].most_common(6)],
                              **prof_by.get(k, {}), **sint_by.get(k, {})}))
    out.sort(key=lambda x: -x["tot"])
    return out


# ----------------------------------------------------------------------------- rete del Diplomatico
def build_rete(att, persone):
    pub = {p["id"] for p in persone if set(p.get("fonti", [])) & {"ANZ", "SAV", "A39", "A145"}}
    # posizioni stabili per tutte le persone che compaiono insieme in un atto o in una carta dei registri;
    # i legami veri e propri li calcola l'app, con i filtri scelti dall'utente
    by_doc = collections.defaultdict(set)
    for a in att:
        if a["f"] in ("DIPL", "A39", "A145") and a.get("p") and not a.get("cit") and a.get("d"):
            by_doc[a["d"]].add(a["p"])
    w = collections.Counter()
    for ps in by_doc.values():
        ps = sorted(ps)
        for i in range(len(ps)):
            for j in range(i + 1, len(ps)):
                w[(ps[i], ps[j])] += 1
    nodes = sorted({x for e in w for x in e})
    idx = {n: i for i, n in enumerate(nodes)}
    n = len(nodes)
    rng = np.random.default_rng(7)
    pos = rng.normal(size=(n, 2)).astype(np.float32)
    E = np.array([[idx[a], idx[b]] for a, b in w], dtype=int)
    W = np.array([w[e] for e in w], dtype=np.float32)
    k = np.float32(1.0 / np.sqrt(n))
    t = 0.1
    for _ in range(220):  # Fruchterman-Reingold con gravita' verso il centro
        delta = pos[:, None, :] - pos[None, :, :]
        dist = np.sqrt((delta ** 2).sum(-1)) + 1e-6
        rep = (k * k / dist ** 2)[:, :, None] * delta
        disp = rep.sum(1)
        d = pos[E[:, 0]] - pos[E[:, 1]]
        dl = np.sqrt((d ** 2).sum(-1)) + 1e-6
        f = (dl / k) * np.sqrt(W)
        fv = d * (f / dl)[:, None] * k
        np.add.at(disp, E[:, 0], -fv)
        np.add.at(disp, E[:, 1], fv)
        disp -= pos * 0.6
        ln = np.sqrt((disp ** 2).sum(-1)) + 1e-9
        pos += disp / ln[:, None] * np.minimum(ln, t)[:, None]
        t *= 0.985
    pos = (pos - pos.min(0)) / (pos.max(0) - pos.min(0))
    deg = collections.Counter()
    for (a, b), x in w.items():
        deg[a] += x
        deg[b] += x
    return {"nodi": [{"id": nd, "x": round(float(pos[i, 0]), 4), "y": round(float(pos[i, 1]), 4), "s": deg[nd], "pub": nd in pub}
                     for i, nd in enumerate(nodes)],
            "archi": [[idx[a], idx[b], x] for (a, b), x in w.items()]}


# ----------------------------------------------------------------------------- parita' con l'app Streamlit
def parity_fixtures(att):
    """Riimplementa in Python gli algoritmi di app.py (compute_turnover_metrics, coorti, ricorrenza, Gini)
    sulle attestazioni dell'Anzianato, per confrontarli con il porting TypeScript."""
    df = pd.DataFrame([a for a in att if a["f"] == "ANZ"])
    df["fam_res"] = df["fk"]
    units = {"nf": "nf", "p": "p", "fk": "fk", "q": "q"}
    cases = []
    for start, end, roles, step, unit, block in [
        (1339, 1392, ["anziano #1", "anziano #2"], 3, "nf", 5),
        (1360, 1380, ["priore", "anziano #1", "anziano #2"], 6, "p", 4),
        (1344, 1392, ["priore"], 12, "fk", 10),
        (1370, 1392, ["anziano #1", "anziano #2", "priore", "notaio anziani"], 18, "q", 3),
    ]:
        col = units[unit]
        ft = df[(df["y"] >= start) & (df["y"] <= end)]
        ms = sorted(ft["m"].dropna().unique())
        sm, em = int(ms[0]), int(ms[-1])
        dr = df[df["r"].isin(roles)]

        def members(m):
            return set(dr[dr["m"] == m][col].dropna().unique())

        win = dr[(dr["m"] >= sm) & (dr["m"] <= em)]
        active = sorted(win["m"].dropna().unique())
        turn = []
        for i in range(len(active)):
            if i + step < len(active):
                a, b = members(active[i]), members(active[i + step])
                if a and b:
                    turn.append(len(b - a) / len(b))
        dur = []
        for i in range(len(active)):
            a = members(active[i])
            if not a:
                continue
            for j in range(i + 1, len(active)):
                b = members(active[j])
                if not b:
                    continue
                if not (a & b):
                    dur.append(j - i)
                    break
        s_m, e_m = members(sm), members(em)
        rolling = {"avgTurnover": float(np.mean(turn) * 100) if turn else 0.0, "avgSteps": float(np.mean(dur)) if dur else None,
                   "pctOverlapStart": len(s_m & e_m) / len(s_m) * 100 if s_m else 0.0, "nShared": len(s_m & e_m)}
        blocks, cy = [], start
        while cy <= end:
            blocks.append((cy, min(cy + block - 1, end)))
            cy += block
        fr = ft[ft["r"].isin(roles)]
        bm = [set(fr[(fr["y"] >= b0) & (fr["y"] <= b1)][col].dropna().unique()) for b0, b1 in blocks]
        coh = [len(bm[i + 1] - bm[i]) / len(bm[i + 1]) * 100 for i in range(len(blocks) - 1) if bm[i] and bm[i + 1]]
        sc = fr[col].dropna().value_counts()
        cut = pd.cut(sc, bins=[0, 1, 2, 4, 100], labels=["1", "2", "3-4", "5+"]).value_counts().reindex(["1", "2", "3-4", "5+"]).fillna(0)
        arr = np.sort(sc.values.astype(float))
        nn = len(arr)
        gini = float(((2 * np.arange(1, nn + 1) - nn - 1) * arr).sum() / (nn * arr.sum())) if nn else 0.0
        desc = sorted(sc.values, reverse=True)
        cum = np.cumsum(desc) / sum(desc) * 100
        topk = max(1, int(len(desc) * 0.1))
        cases.append({"params": {"start": start, "end": end, "roles": roles, "step": step, "unit": unit, "block": block},
                      "rolling": rolling, "cohorts": {"values": coh, "avg": float(np.mean(coh)) if coh else None},
                      "recurrence": {"unique": int(len(sc)), "rate": float((sc > 1).sum() / len(sc) * 100), "bins": [int(x) for x in cut.values]},
                      "concentration": {"gini": gini, "top10Share": float(cum[topk - 1])}})
    return cases


# ----------------------------------------------------------------------------- qualita'
def quality_report(att, persone, alias: Alias, docs, quality):
    pmap = {p["id"]: p for p in persone}
    quality["arco_lungo"] = sorted([{"id": p["id"], "nome": p.get("nome"), "a0": p.get("a0"), "a1": p.get("a1"), "fonti": p.get("fonti")}
                                    for p in persone if "arco>25" in p.get("flags", [])], key=lambda x: x["a0"] - x["a1"])
    quality["quartieri_multipli"] = [{"id": p["id"], "nome": p.get("nome")} for p in persone if "quartieri" in p.get("flags", [])]
    names = collections.defaultdict(set)
    for a in att:
        if a["f"] == "ANZ" and a.get("p") and a.get("nf"):
            names[strip_accents(a["nf"].lower())].add(a["p"])
    quality["nomi_piu_id"] = sorted([{"nome": k, "id": sorted(v), "nomi": [pmap[i].get("nome") for i in sorted(v)]}
                                     for k, v in names.items() if len(v) > 1], key=lambda x: x["nome"])
    quality["alias_invertiti"] = sorted({tuple(sorted(p)) for p in alias.pairs if (p[1], p[0]) in alias.pairs})
    quality["alias_invertiti"] = [list(x) for x in quality["alias_invertiti"]]
    noy = collections.Counter(d["f"] for d in docs.values() if not d.get("y"))
    quality["documenti_senza_anno"] = dict(noy)
    return quality


# ----------------------------------------------------------------------------- main
def main():
    t0 = dt.datetime.now()
    varianti = json.loads((SRC / "mappings" / "varianti_nomi.json").read_text(encoding="utf-8"))
    fam = Famiglie(varianti["famiglie"])
    mest = Mestieri(read_csv("legacy/mestieri_glossario.csv"))
    override = {}
    ov = SRC / "mappings" / "ruoli_override.csv"
    if ov.exists():
        o = pd.read_csv(ov, sep=";", encoding="utf-8-sig", dtype=str)
        override = {clean(r["ruolo_originale"]): clean(r["categoria_manuale"]) for _, r in o.iterrows() if clean(r.get("categoria_manuale"))}
    alias = Alias()
    att, docs = [], {}
    anag = {"SAV": {}, "DIPL": {}, "A145": {}}
    quality = {"celle_multi_id": [], "senza_id": []}
    testi = {}

    load_anziani(att, docs, fam, mest, quality)
    load_savi(att, docs, anag, alias, fam)
    testi |= load_registro(att, docs, anag, alias, fam, "A39", "comune_a39/Attestazioni_Verticali_Comune_A_39_ID.csv",
                           read_csv("comune_a39/Comune_A_39_schede.csv"), "comune_a39/Comune_A_39_schede.csv", "Carica_Ufficio")
    a145 = read_xlsx("comune_a145/Comune A 145_COMPILATO.xlsx", "Comune_A_145_Con_ID")
    testi |= load_registro(att, docs, anag, alias, fam, "A145", "comune_a145/Attestazioni_Verticali_Comune_A_145_ID.csv",
                           a145, "comune_a145/Comune A 145_COMPILATO.xlsx", "Ambito_Spesa_Funzione")
    an145 = read_xlsx("comune_a145/Comune A 145_COMPILATO.xlsx", "Anagrafica_Unica_A145")
    for _, r in an145.iterrows():
        pid = clean(r.get("ID_Individuo"))
        if pid:
            alias.add(pid, r.get("ID_Secondario"))
            anag["A145"][pid] = {"nome": clean(r.get("Nome_Normalizzato")), "fk": fam.key(r.get("Famiglia")), "prof": clean(r.get("Profilo_Sociale")),
                                 "var": re.split(r"\s*//\s*|\s*;\s*", re.sub(r"\(in [^)]*\)", "", clean(r.get("Varianti_Testuali")) or "")),
                                 "crit": clean(r.get("Criterio_ID"))}
    testi |= load_diplomatico(att, docs, anag, alias, fam, override, quality)
    testi |= load_cancelleria(docs)

    for p in [a.get("p") for a in att if a.get("p")]:
        alias.find(p)
    cmap = alias.canonical_map()
    persone = build_persone(att, anag, cmap, fam)
    for a in att:
        if a.get("fk"):
            a["fam"] = fam.display(a["fk"])
    famiglie = build_famiglie(persone, att, fam, read_csv("legacy/famiglie_profili.csv"), read_csv("legacy/famiglie_sintesi.csv"))
    rete = build_rete(att, persone)
    n_doc = collections.Counter(a["d"] for a in att if a.get("d"))
    for d in docs.values():
        d["n"] = n_doc.get(d["id"], 0)
    quality = quality_report(att, persone, alias, docs, quality)

    anni = [a["y"] for a in att if a.get("y")]
    meta = {
        "generato": t0.strftime("%Y-%m-%d %H:%M"),
        "fonti": {k: {"nome": v, "attestazioni": sum(1 for a in att if a["f"] == k), "documenti": sum(1 for d in docs.values() if d["f"] == k)}
                  for k, v in FONTI.items()},
        "persone": len(persone), "attestazioni": len(att), "documenti": len(docs), "famiglie": len(famiglie),
        "anni": [min(anni), max(anni)],
        "incroci": {str(k): sum(1 for p in persone if len(p.get("fonti", [])) >= k) for k in (2, 3, 4)},
        "copertura": {k: dict(sorted(collections.Counter(a["y"] for a in att if a["f"] == k and a.get("y")).items())) for k in FONTI},
        "varianti_nomi": varianti,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    FIX.mkdir(parents=True, exist_ok=True)

    def dump(name, obj):
        (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"  {name:22s} {(OUT / name).stat().st_size / 1e6:6.2f} MB")

    dump("meta.json", meta)
    dump("persone.json", persone)
    dump("attestazioni.json", att)
    dump("documenti.json", sorted(docs.values(), key=lambda d: (list(FONTI).index(d["f"]), d.get("y") or 9999, d["id"])))
    dump("testi.json", testi)
    dump("famiglie.json", famiglie)
    dump("rete.json", rete)
    dump("qualita.json", quality)
    (FIX / "parity.json").write_text(json.dumps(parity_fixtures(att), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Persone {len(persone)}, attestazioni {len(att)}, documenti {len(docs)}, famiglie {len(famiglie)}, "
          f"nodi rete {len(rete['nodi'])}, in {(dt.datetime.now() - t0).seconds}s")


if __name__ == "__main__":
    try:
        main()
    except BuildError as e:
        print(f"ERRORE DI BUILD: {e}", file=sys.stderr)
        sys.exit(1)
