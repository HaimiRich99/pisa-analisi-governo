import { Component, type ReactNode } from "react";

/** Se una pagina va in errore mostra un messaggio, senza bloccare la navigazione nel resto dell'app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty" role="alert">
        <h3>Questa pagina non si è caricata</h3>
        <p>Si è verificato un errore: {this.state.error.message}. Le altre pagine funzionano: usa il menu a sinistra.</p>
      </div>
    );
  }
}
