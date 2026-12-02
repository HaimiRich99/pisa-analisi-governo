import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { DataProvider } from "./data/store";
import { Analisi } from "./pages/Analisi";
import { Archivio } from "./pages/Archivio";
import { Confronta } from "./pages/Confronta";
import { Crediti } from "./pages/Crediti";
import { Documento } from "./pages/Documento";
import { Esporta } from "./pages/Esporta";
import { Famiglia } from "./pages/Famiglia";
import { Guida } from "./pages/Guida";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { Persona } from "./pages/Persona";
import { Persone } from "./pages/Persone";
import { Qualita } from "./pages/Qualita";
import { Rete } from "./pages/Rete";

export function App() {
  return (
    <DataProvider>
        <HashRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/persone" element={<Persone />} />
              <Route path="/persona/:id" element={<Persona />} />
              <Route path="/confronta" element={<Confronta />} />
              <Route path="/famiglia/:k" element={<Famiglia />} />
              <Route path="/archivio" element={<Archivio />} />
              <Route path="/documento/:id" element={<Documento />} />
              <Route path="/analisi" element={<Analisi />} />
              <Route path="/analisi/:cap" element={<Analisi />} />
              <Route path="/rete" element={<Rete />} />
              <Route path="/qualita" element={<Qualita />} />
              <Route path="/esporta" element={<Esporta />} />
              <Route path="/guida" element={<Guida />} />
              <Route path="/crediti" element={<Crediti />} />
              {/* indirizzi della versione precedente */}
              <Route path="/famiglie" element={<Navigate to="/persone?vista=famiglie" replace />} />
              <Route path="/anzianato" element={<Navigate to="/analisi/famiglie" replace />} />
              <Route path="/savi" element={<Navigate to="/analisi/cerchi" replace />} />
              <Route path="/reti" element={<Navigate to="/rete" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Layout>
        </HashRouter>
    </DataProvider>
  );
}
