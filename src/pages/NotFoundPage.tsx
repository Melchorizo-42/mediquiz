import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "../components/ui";
import { LogoMark } from "../components/Logo";

export function NotFoundPage() {
  return (
    <div className="not-found">
      <LogoMark size={52} />
      <span className="eyebrow">Error 404</span>
      <h1>Esta página no está en el catálogo</h1>
      <p>Puede que el enlace haya cambiado. Vuelve al inicio y sigue practicando.</p>
      <Link to="/">
        <Button icon={<Compass size={17} />}>Ir al inicio</Button>
      </Link>
    </div>
  );
}
