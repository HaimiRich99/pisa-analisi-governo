"""
Importa nel repo le fonti necessarie al build (da eseguire quando arriva una nuova consegna).

- Copia i file "Gemini" (con ID) cosi' come sono.
- Estrae dai file storici solo cio' che serve (fogli/colonne), per non portarsi dietro Excel pesanti.

Uso (dalla cartella app-react):
    python pipeline/import_sources.py --gemini "../Id comune pisano" --legacy "../app streamlit"
"""
import argparse
import ast
import json
import shutil
import warnings
from pathlib import Path

import pandas as pd

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "data" / "sources"

GEMINI_FILES = {
    "anziani/Id Anziani.xlsx": "Database Finale/Costruzione del Database/Id Anziani.xlsx",
    "savi/Anagrafica_Savi_Master_CON_A148.csv": "Database Finale/Costruzione del Database/Anagrafica_Savi_Master_CON_A148.csv",
    "savi/Attestazioni_Verticali_Savi_CON_A148.csv": "Altro/Attestazioni_Verticali_Savi_CON_A148.csv",
    "comune_a39/Attestazioni_Verticali_Comune_A_39_ID.csv": "Altro/Attestazioni_Verticali_Comune_A_39_ID.csv",
    "comune_a145/Attestazioni_Verticali_Comune_A_145_ID.csv": "Altro/Attestazioni_Verticali_Comune_A_145_ID.csv",
    "comune_a145/Comune A 145_COMPILATO.xlsx": "Altro/Comune A 145_COMPILATO.xlsx",
    "diplomatico/Diplomatico_Master_Unificato_COMPILATO_CORRETTO.xlsx": "Database Finale/Diplomatico_Master_Unificato_COMPILATO_CORRETTO.xlsx",
}


def copy_gemini(gemini: Path):
    for dest, src in GEMINI_FILES.items():
        s = gemini / src
        if not s.exists():
            raise SystemExit(f"File mancante nella consegna: {s}")
        d = DEST / dest
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(s, d)
        print(f"  copiato {dest}")


def extract_legacy(legacy: Path):
    data = legacy / "data"
    # 1. Schede di Comune A 39 (regesti), dal foglio della "Bozza"
    bozza = data / "schedature" / "Schedatura%20Registri%20del%20Comune%20Bozza.xlsx"
    a39 = pd.read_excel(bozza, sheet_name="Comune A 39")
    out = DEST / "comune_a39" / "Comune_A_39_schede.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    a39.to_csv(out, index=False, sep=";", encoding="utf-8-sig")
    print(f"  estratto {out.relative_to(DEST)} ({len(a39)} schede)")

    # 2. Schedature di cancelleria senza ID (Comune A 66/67/68/70)
    rows = []
    for f in sorted((data / "schedature").glob("Comune A *.xlsx")):
        for sheet, df in pd.read_excel(f, sheet_name=None).items():
            df.columns = [" ".join(str(c).split()) for c in df.columns]
            df = df.rename(columns={"Data IN STILE PISANO": "Data"})
            df.insert(0, "Registro", f.stem)
            rows.append(df)
    canc = pd.concat(rows, ignore_index=True)
    keep = ["Registro", "Pagina", "Note Pagina / Documento", "Data", "Regesto", "Trascrizione", "Traduzione", "Attori", "Riflessioni"]
    canc = canc[[c for c in keep if c in canc.columns]].dropna(how="all", subset=["Regesto", "Trascrizione"])
    out = DEST / "cancelleria" / "schedature_cancelleria.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    canc.to_csv(out, index=False, sep=";", encoding="utf-8-sig")
    print(f"  estratto {out.relative_to(DEST)} ({len(canc)} schede)")

    # 3. Fogli di contesto del vecchio Excel Anziani (mai usati dal codice precedente)
    old = data / "Anziani del Comune di Pisa 1344-1392.xlsx"
    sheets = {"Lavori": "mestieri_glossario.csv", "Foglio2": "famiglie_profili.csv", "Famiglie e Individui": "famiglie_sintesi.csv"}
    (DEST / "legacy").mkdir(parents=True, exist_ok=True)
    for sh, name in sheets.items():
        df = pd.read_excel(old, sheet_name=sh).dropna(how="all").dropna(axis=1, how="all")
        df.to_csv(DEST / "legacy" / name, index=False, sep=";", encoding="utf-8-sig")
        print(f"  estratto legacy/{name} ({len(df)} righe)")

    # 4. Dizionari di varianti dei nomi dal vecchio motore di ricerca
    tree = ast.parse((legacy / "cross_searcher.py").read_text(encoding="utf-8"))
    found = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name) and node.targets[0].id in ("FAMILY_MAP", "FIRSTNAME_VARIANTS"):
            found[node.targets[0].id] = ast.literal_eval(node.value)
    (DEST / "mappings").mkdir(parents=True, exist_ok=True)
    (DEST / "mappings" / "varianti_nomi.json").write_text(
        json.dumps({"famiglie": found["FAMILY_MAP"], "nomi": found["FIRSTNAME_VARIANTS"]}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("  estratto mappings/varianti_nomi.json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gemini", required=True, help="cartella della consegna (es. '../Id comune pisano')")
    ap.add_argument("--legacy", help="cartella dell'app Streamlit (solo la prima volta)")
    a = ap.parse_args()
    print("Consegna Gemini:")
    copy_gemini(Path(a.gemini))
    if a.legacy:
        print("Fonti storiche:")
        extract_legacy(Path(a.legacy))
    print("Fatto. Ora: python pipeline/build.py")


if __name__ == "__main__":
    main()
