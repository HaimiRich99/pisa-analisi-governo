import { Link } from "react-router-dom";
import { Empty } from "../components/ui";

export function NotFound({ what }: { what?: string }) {
  return (
    <Empty title={what ? `Non trovo ${what}` : "Pagina inesistente"}>
      Il collegamento potrebbe riferirsi a un ID cambiato in un aggiornamento dei dati. <Link to="/">Torna alla ricerca</Link> e cerca per nome.
    </Empty>
  );
}
