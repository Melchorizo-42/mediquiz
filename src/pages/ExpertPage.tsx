import { Link } from "react-router-dom";
import { ArrowRight, Brain, FlaskConical, Layers, Sparkles, Target, Zap } from "lucide-react";
import { useApiQuery } from "../lib/useApiQuery";
import type { CatalogResponse } from "../lib/types";
import { Button, Card, PageHeader, Pill, ProgressBar } from "../components/ui";

export function ExpertPage() {
  const query = useApiQuery<CatalogResponse>("/api/medications?pageSize=100");
  const meds = query.data?.items ?? [];
  const withConcentration = meds.filter((med) => med.concentracion && !med.concentracion.toLowerCase().startsWith("no aplica")).length;
  const total = query.data?.total ?? meds.length;
  const coverage = total ? Math.round((withConcentration / total) * 100) : 0;

  return (
    <div className="page-stack expert-page">
      <PageHeader
        eyebrow="Nivel avanzado"
        title="Modo experto"
        subtitle="El estándar pregunta clave ↔ producto con presentación y cantidad. Aquí la pregunta se enfoca solo en el detalle: presentación, cantidad o concentración."
        actions={<Pill tone="violet"><FlaskConical size={14} /> Para dominar el detalle</Pill>}
      />

      <section className="expert-hero">
        <div className="expert-hero-copy">
          <span className="hero-kicker"><span className="live-dot" /> Después de dominar el estándar</span>
          <h2>La clave ya no te dice el producto. Te dice el detalle.</h2>
          <p>En el modo experto ves solo la clave y debes reconocer la presentación, la cantidad o la concentración. No reemplaza el modo estándar: lo complementa cuando ya asocias producto y clave con seguridad.</p>
          <div className="expert-compare">
            <div><span>Estándar</span><strong>Clave ↔ producto con presentación y cantidad</strong></div>
            <div><span>Experto</span><strong>Clave → presentación / concentración</strong></div>
          </div>
        </div>
        <div className="expert-hero-art" aria-hidden="true">
          <div className="expert-flask"><FlaskConical size={58} /></div>
          <span className="expert-chip expert-chip-one"><Target size={15} /> Sin mencionar el producto</span>
          <span className="expert-chip expert-chip-two"><Brain size={15} /> Más difícil, más precisión</span>
        </div>
      </section>

      <div className="expert-actions-grid">
        <Card className="expert-action-card">
          <span className="expert-action-icon tone-violet"><Zap size={24} /></span>
          <span className="eyebrow">10 preguntas</span>
          <h2>Quiz experto</h2>
          <p>Preguntas de presentación/cantidad y concentración a partir de la clave. Explicación completa al responder.</p>
          <ul>
            <li><Target size={14} /> Clave → presentación y cantidad</li>
            <li><Target size={14} /> Clave → concentración</li>
          </ul>
          <Link to="/quiz?nivel=experto"><Button full icon={<ArrowRight size={17} />}>Comenzar quiz experto</Button></Link>
        </Card>
        <Card className="expert-action-card">
          <span className="expert-action-icon tone-blue"><Layers size={24} /></span>
          <span className="eyebrow">Sesión de repaso</span>
          <h2>Flashcards expertas</h2>
          <p>Tarjetas de clave a presentación o concentración. La respuesta muestra la ficha completa para consolidar.</p>
          <ul>
            <li><Target size={14} /> Repetición espaciada incluida</li>
            <li><Target size={14} /> Puedes mezclar ambos subtipos</li>
          </ul>
          <Link to="/estudiar?nivel=experto"><Button full variant="secondary" icon={<ArrowRight size={17} />}>Abrir flashcards expertas</Button></Link>
        </Card>
      </div>

      <Card className="expert-coverage">
        <div className="expert-coverage-head">
          <div>
            <span className="eyebrow">Cobertura del catálogo</span>
            <h2>{withConcentration} de {total} registros con concentración</h2>
            <p>Las preguntas de concentración solo usan registros que tienen ese dato. Los que están pendientes de fuente oficial no generan preguntas ambiguas.</p>
          </div>
          <Pill tone={coverage >= 90 ? "green" : "amber"}>{coverage}%</Pill>
        </div>
        <ProgressBar value={coverage} tone={coverage >= 90 ? "green" : "amber"} height={9} />
        <div className="expert-coverage-foot">
          <span><Sparkles size={15} /> 63 claves · {withConcentration} con concentración válida para preguntas</span>
          <Link to="/catalogo" className="text-link">Revisar catálogo <ArrowRight size={15} /></Link>
        </div>
      </Card>

      <div className="expert-note-card">
        <FlaskConical size={18} />
        <p>El modo experto se apoya en los mismos datos y la misma repetición espaciada. Si una presentación o concentración no está indicada, no se inventa: simplemente no se usa para esa pregunta.</p>
      </div>
    </div>
  );
}
