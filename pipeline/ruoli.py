"""
Categorizzazione dei ruoli nelle fonti (Diplomatico + Comune A 145).

Principio: il ruolo originale NON si tocca. Si aggiungono colonne derivate:
  - categorie       : una o piu' funzioni nell'atto (multi-etichetta, separate da " | ")
  - parentela       : legame familiare dichiarato nel ruolo (figlio, vedova, ...)
  - citato          : True se la persona e' solo menzionata (defunto, confinante, soggetto citato...)
  - nota_atto       : frammenti non-ruolo trovati nel campo (date, "2° atto", luoghi)
  - stato           : 'auto' | 'non_classificato'  (+ colonna vuota 'categoria_manuale' per override)

Uso:  python build_ruoli.py <Diplomatico_Master...xlsx> <Attestazioni_Verticali_Comune_A_145_ID.csv> <out_dir>
Le regole sono in testa al file: aggiungere una regola = aggiungere una riga.
"""
import re
import sys
from pathlib import Path

import pandas as pd

# ---------------------------------------------------------------------------
# 1. Funzioni nell'atto (Diplomatico). Ordine irrilevante: un token puo' avere piu' categorie.
#    Regex applicate al singolo "pezzo" di ruolo, in minuscolo.
# ---------------------------------------------------------------------------
CATEGORIE = {
    "Notariato e redazione": r"\bnotai|\brogante|copiator|esemplator|redattor|pubblicator|estrattor|\bscriba|cancellier|imbreviatur|autenticat|sottoscritt",
    "Testimonianza": r"testimon|\bteste\b|\bpresent[ei]\b|deponente|astante",
    "Compravendita": r"vendit|\bcomprat|compravend|acquirent|acquist|permut|\bcession|\bcedent|cessionari|alienant",
    "Credito e debito": r"credit|debit|\bmutu[oa]|mutuant|mutuatari|\bprest[ao]\b|prestator|quietanz|pagator|pagament|depositari|\bdeposit|fallimen|restituz|\bsaldo|insolvent|riscoss|esattor|cambiator|banch|coobbligat|trattari|protestat",
    "Garanzia": r"fideiuss|mallevad|garant|sicurt|pleggi|coobbligat",
    "Rappresentanza e procura": r"procurat|mandant|mandatari|costituent|costituit|\bsindac|rappresent|delegat|surrogat|nunzio speciale|\bcommess",
    "Tutela e minori": r"pupill|\btutor|\btutric|contutor|\bcurator|\bminore|curia pupilli|emancipa|mundualdo",
    "Matrimonio e dote": r"\bspos[oa]|\bdot[ae]\b|\bdotat|\bdotari|\bdotal|\bdotant|\bnozz|matrimon|antefact|corred",
    "Successione e testamento": r"\btestat|\bered[ei]|\beredit|coered|legatari|lascit|fidecommiss|fedecommess|\besecut|codicill|commissari testament",
    "Locazione e concessioni": r"condutt|\blocat|affitt|concedent|concession|livell|enfiteu|pigion|mezzadr|\bcolon[oa]\b|presa di possesso|immess|investit|\bmassar|detentor|possessor",
    "Donazione": r"donant|donatari|donazion",
    "Contenzioso e arbitrato": r"compromit|compromiss|arbitr|\blodo|\bparte\b|controparte|\battore|\battrice|convenut|\bistant|condannat|\bbandit|espropriat|sentenz|ricorrent|querel|appell|\breo\b|accusat|sequestr|confisc|ribell|contumac|denunzi",
    "Giustizia e uffici pubblici": r"giudic|\bconsol[ei]|anzian|\bmess[oi]\b|nunzio pubblic|banditore|podest|potest|capitan|vicari|autorit|ufficial|operaio|stimator|calcolator|camerlengh|camarling|camerar|castellan|gabell|doganier|ambasciat|cavaliere|\beletto|governator|amministrator|sindaco comune",
    "Enti religiosi e assistenziali": r"\bfrate\b|\bfrati\b|\bmonac[oaie]|arcivescov|vescov|badess|\babate|\bprete|presbiter|chieric|canonic|cappellan|pievan|\brettor[ei]|\bprior[ea](?! degli anziani)|spedal|ospedal|ospitalier|misericordia|convento|monaster|\bchiesa|oblat|\bconvers[oa]\b|terziari|religios|ecclesiastic|cardinal|patrono altare|\bmonast",
    "Commercio e societa'": r"\bsoci[oa]?\b|accomand|compagn|mercant|\bfattor[ei]\b|bottegai|commerci|\bnegoz|partecip|contraent|armator|patrono barca",
    "Beneficiario e consenso": r"beneficiar|consenzient|ricevent|destinatari|assenzient|approvant|ratific|accettant",
    "Lavoro, servizio e servitu'": r"lavorator|garzon|famul|\bserv[oa]\b|domestic|\bbalia|discepol|apprendist|medico|maestro artigian|costruttor|schiav|manomess|manomitt|\blibert[oa]\b|\bpadron",
}

# ---------------------------------------------------------------------------
# 2. Parentela (dimensione separata: non e' una funzione giuridica)
# ---------------------------------------------------------------------------
PARENTELA = {
    "figlio/a": r"figli",
    "padre": r"\bpadre",
    "madre": r"\bmadre",
    "fratello/sorella": r"fratell|sorell",
    "coniuge": r"\bmoglie|\bmarito|consorte",
    "vedova/o": r"vedov",
    "nipote": r"nipot",
    "zio/a": r"\bzi[oa]\b",
    "suoceri/generi/cognati": r"suocer|gener[oi]\b|nuora|cognat",
    "avo": r"\bavo\b|\bava\b|nonn",
    "parente (non specificato)": r"\bparent[ei]\b",
}

# Solo menzionato, non agente nell'atto
CITATO = r"citat|defunt|\bdel fu\b|confinant|proprietari|abitante|soggetto citato|menzionat|nominat|\bfu\b|q\.\s"

# Frammenti che non sono ruoli: date, numeri d'atto, luoghi isolati
NOTA_ATTO = r"\b\d{1,2}°\s*atto\b|\b(1[23]\d\d)\b|\b\d{1,2}\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\b|^(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\s+\d{4}$|^(lucca|firenze|pisa|siena|genova)$"

SPLIT = re.compile(r"\s*/\s*|\s*;\s*|\s*,\s*|\s*\(\s*|\s*\)\s*|\s+-\s+")


def _cats(text: str) -> set:
    low = re.sub(NOTA_ATTO, "", text.lower()).strip()
    return {cat for cat, rx in CATEGORIE.items() if re.search(rx, low)}


def classify(ruolo: str) -> dict:
    raw = "" if pd.isna(ruolo) else str(ruolo).strip()
    pezzi = [p.strip() for p in SPLIT.split(raw) if p and p.strip()]
    # Convenzione dei file Gemini: "Funzione nell'atto / Qualifica" -> la prima parte e' la funzione principale
    principale = _cats(raw.split("/")[0]) if raw else set()
    cats, kin, note = set(), set(), []
    citato = False
    for p in pezzi:
        low = p.lower()
        if re.search(NOTA_ATTO, low):
            note.append(p)
            # un pezzo puo' essere "2° atto Venditore": si continua a classificare il resto
            low = re.sub(NOTA_ATTO, "", low).strip()
            if not low:
                continue
        for cat, rx in CATEGORIE.items():
            if re.search(rx, low):
                cats.add(cat)
        for k, rx in PARENTELA.items():
            if re.search(rx, low):
                kin.add(k)
        if re.search(CITATO, low):
            citato = True
    if not cats and citato:
        cats.add("Menzione (confinante, defunto, citato)")
    if not cats and kin:
        cats.add("Solo legame familiare")
    if not principale:
        principale = set(sorted(cats)[:1])
    return {
        "categoria_principale": " | ".join(sorted(principale)),
        "categorie": " | ".join(sorted(cats)),
        "parentela": " | ".join(sorted(kin)),
        "citato": citato,
        "nota_atto": " | ".join(note),
        "stato": "auto" if cats else "non_classificato",
    }


def build_diplomatico(xlsx: Path) -> pd.DataFrame:
    att = pd.read_excel(xlsx, sheet_name="Attestazioni_Verticali_Master")
    vc = att["Ruolo_Nell_Atto"].fillna("").astype(str).str.strip().value_counts()
    rows = [{"fonte": "DIPL", "ruolo_originale": r, "n_attestazioni": n, **classify(r)} for r, n in vc.items()]
    df = pd.DataFrame(rows)
    df["categoria_manuale"] = ""  # override del ricercatore: se compilata vince su 'categorie'
    return df


def build_a145(csv: Path) -> pd.DataFrame:
    """A 145 e' gia' strutturato come 'Rapporto / Funzione': basta separare i due livelli."""
    d = pd.read_csv(csv, sep=";", encoding="utf-8-sig")
    vc = d["Ruolo_Nell_Atto"].fillna("").astype(str).str.strip().value_counts()
    rows = []
    for r, n in vc.items():
        parts = [p.strip() for p in r.split("/", 1)]
        rows.append({"fonte": "A145", "ruolo_originale": r, "n_attestazioni": n,
                     "rapporto": parts[0], "funzione": parts[1] if len(parts) > 1 else ""})
    return pd.DataFrame(rows)


def main(xlsx, a145_csv, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    dipl = build_diplomatico(Path(xlsx))
    dipl.to_csv(out / "ruoli_diplomatico.csv", index=False, encoding="utf-8-sig", sep=";")
    a145 = build_a145(Path(a145_csv))
    a145.to_csv(out / "ruoli_a145.csv", index=False, encoding="utf-8-sig", sep=";")

    tot = dipl.n_attestazioni.sum()
    ok = dipl[dipl.stato == "auto"].n_attestazioni.sum()
    print(f"Diplomatico: {len(dipl)} ruoli distinti, {tot} attestazioni")
    print(f"  classificate: {ok} ({ok / tot:.1%}) | valori distinti non classificati: {(dipl.stato != 'auto').sum()}")
    expl = dipl.assign(c=dipl.categorie.str.split(r" \| ")).explode("c")
    print("  attestazioni per categoria (multi-etichetta):")
    print(expl.groupby("c").n_attestazioni.sum().sort_values(ascending=False).to_string())
    multi = dipl[dipl.categorie.str.count(r"\|") >= 1].n_attestazioni.sum()
    print(f"  attestazioni con >1 categoria: {multi} ({multi / tot:.1%})")
    print(f"  con parentela: {dipl[dipl.parentela != ''].n_attestazioni.sum()} | citati: {dipl[dipl.citato].n_attestazioni.sum()}")
    nc = dipl[dipl.stato != "auto"].sort_values("n_attestazioni", ascending=False)
    print("  NON classificati (top 40):")
    print(nc.head(40)[["n_attestazioni", "ruolo_originale"]].to_string(index=False))
    print(f"A145: {len(a145)} ruoli -> {a145.rapporto.nunique()} rapporti, {a145.funzione.nunique()} funzioni")


if __name__ == "__main__":
    main(*sys.argv[1:4])
