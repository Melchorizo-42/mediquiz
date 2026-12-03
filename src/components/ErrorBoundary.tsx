import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { LogoMark } from "./Logo";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[mediquiz] error de interfaz", error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="app-error">
        <LogoMark size={56} />
        <span className="eyebrow">Algo salió mal</span>
        <h1>No pudimos mostrar esta pantalla</h1>
        <p>Tu progreso está seguro. Recarga la aplicación para continuar; si el problema persiste, revisa el almacenamiento local del navegador.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          <RefreshCw size={17} /> Recargar MEDIQUIZ
        </button>
        <span className="app-error-note"><ShieldAlert size={14} /> Los datos guardados no se modificaron.</span>
      </div>
    );
  }
}
