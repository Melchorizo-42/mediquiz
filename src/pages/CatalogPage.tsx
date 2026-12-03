import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  Filter,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useApiQuery, useDebounced } from "../lib/useApiQuery";
import { dueLabel } from "../lib/format";
import type { CatalogResponse, Medication } from "../lib/types";
import { Button, Card, EmptyState, ErrorState, KeyBadge, Modal, PageHeader, Pill, Skeleton } from "../components/ui";

const FILTERS = [
  { value: "todos", label: "Todos" },
  { value: "dominado", label: "Dominados" },
  { value: "aprendiendo", label: "Aprendiendo" },
  { value: "nuevo", label: "Sin empezar" },
] as const;

const SORTS = [
  { value: "nombre", label: "Nombre A–Z" },
  { value: "clave", label: "Clave" },
  { value: "errores", label: "Más errores" },
] as const;

function statusPill(status: Medication["progress"]["status"]) {
  if (status === "dominado") return <Pill tone="green" dot>Dominado</Pill>;
  if (status === "aprendiendo") return <Pill tone="blue" dot>Aprendiendo</Pill>;
  return <Pill tone="slate" dot>Sin empezar</Pill>;
}

export function CatalogPage() {
  const [urlParams] = useSearchParams();
  const [search, setSearch] = useState(() => urlParams.get("q") ?? "");
  const q = useDebounced(search.trim(), 280);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("todos");
  const [sort, setSort] = useState<(typeof SORTS)[number]["value"]>("nombre");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Medication | null>(null);

  useEffect(() => {
    const next = urlParams.get("q");
    if (next !== null && next !== search) setSearch(next);
  }, [urlParams]);

  useEffect(() => setPage(1), [q, filter, sort]);

  const path = useMemo(
    () =>
      `/api/medications?${new URLSearchParams({
        q,
        filter,
        sort,
        page: String(page),
        pageSize: "20",
      }).toString()}`,
    [q, filter, sort, page],
  );
  const query = useApiQuery<CatalogResponse>(path);
  const data = query.data;

  return (
    <div className="page-stack catalog-page">
      <PageHeader
        eyebrow="Consulta"
        title="Catálogo de medicamentos"
        subtitle="Busca por clave, nombre o concentración. La clave se conserva como texto, con sus ceros iniciales."
        actions={
          <Pill tone="blue"><BookOpen size={14} /> {data?.counts.todos ?? 63} claves</Pill>
        }
      />

      <Card className="catalog-toolbar">
        <div className="catalog-search">
          <Search size={19} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Ej. 0104, paracetamol, 500 mg…"
            aria-label="Buscar medicamento"
          />
          {search ? (
            <button type="button" className="input-action" onClick={() => setSearch("")} aria-label="Limpiar búsqueda">
              <X size={16} />
            </button>
          ) : null}
          <kbd>búsqueda</kbd>
        </div>
        <div className="catalog-toolbar-row">
          <div className="chip-row" role="group" aria-label="Filtrar por estado">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip ${filter === option.value ? "is-active" : ""}`}
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
              >
                {option.label}
                <span>{data?.counts[option.value] ?? 0}</span>
              </button>
            ))}
          </div>
          <label className="sort-select">
            <SlidersHorizontal size={16} />
            <span className="sr-only">Ordenar</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
              {SORTS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      {query.loading ? (
        <Card className="catalog-loading">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} height={54} />)}
        </Card>
      ) : query.error ? (
        <ErrorState message={query.error} onRetry={query.refresh} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<Filter size={24} />}
          title="No encontramos coincidencias"
          message="Prueba con otra clave, nombre o concentración; también puedes limpiar los filtros."
          action={<Button variant="secondary" onClick={() => { setSearch(""); setFilter("todos"); }}>Limpiar búsqueda</Button>}
        />
      ) : (
        <Card className="catalog-table-card">
          <div className="catalog-table" role="table" aria-label="Medicamentos">
            <div className="catalog-row catalog-head" role="row">
              <span>Clave</span>
              <span>Medicamento</span>
              <span>Concentración</span>
              <span>Presentación y cantidad</span>
              <span>Estado</span>
              <span />
            </div>
            {data.items.map((med) => (
              <button
                type="button"
                className="catalog-row"
                key={med.id}
                onClick={() => setSelected(med)}
                role="row"
                aria-label={`Ver ficha de ${med.nombre}, clave ${med.clave}`}
              >
                <span className="catalog-key" role="cell">{med.clave}</span>
                <span className="catalog-name" role="cell">
                  <strong>{med.nombre}</strong>
                  <small className="mobile-only">
                    {med.concentracion || "Concentración no indicada"} · {med.presentacion || "Sin presentación"} {med.cantidad}
                  </small>
                </span>
                <span className="catalog-conc" role="cell">
                  {med.concentracion || <span className="missing">No indicada</span>}
                </span>
                <span className="catalog-form" role="cell">
                  {med.presentacion ? `${med.presentacion}${med.cantidad ? ` · ${med.cantidad}` : ""}` : <span className="missing">Por completar</span>}
                </span>
                <span role="cell">{statusPill(med.progress.status)}</span>
                <span className="catalog-arrow" role="cell"><ChevronRight size={17} /></span>
              </button>
            ))}
          </div>
          <div className="catalog-pagination">
            <span>
              {data.total === 0 ? "0" : `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)}`} de {data.total}
            </span>
            <div>
              <Button variant="ghost" size="sm" disabled={data.page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Página anterior">
                <ChevronLeft size={16} />
              </Button>
              <span className="page-count">{data.page} / {data.pages}</span>
              <Button variant="ghost" size="sm" disabled={data.page >= data.pages} onClick={() => setPage((p) => p + 1)} aria-label="Página siguiente">
                <ChevronRight size={16} />
              </Button>
            </div>
          </div>
        </Card>
      )}

      <div className="catalog-note">
        <CircleHelp size={17} />
        <p>
          La ficha muestra clave, medicamento, concentración, presentación, cantidad, fuente, referencia y estado de verificación. Cuando el documento original no indica un dato, se muestra como
          <strong> no indicado</strong>; no se inventa información.
        </p>
      </div>

      <MedicationModal med={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

export function MedicationModal({ med, onClose }: { med: Medication | null; onClose: () => void }) {
  return (
    <Modal
      open={Boolean(med)}
      onClose={onClose}
      title={med ? <span className="modal-eyebrow">Ficha del medicamento</span> : ""}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cerrar</Button>
          <Link to="/estudiar" onClick={onClose}>
            <Button icon={<BookOpen size={16} />}>Practicar con flashcards</Button>
          </Link>
        </>
      }
    >
      {med ? (
        <div className="ficha-modal">
          <div className="ficha-head">
            <KeyBadge size="lg">{med.clave}</KeyBadge>
            <div>
              <span className="ficha-label">Medicamento</span>
              <h2>{med.nombre}</h2>
              <div className="ficha-head-meta">
                {statusPill(med.progress.status)}
                {med.progress.status !== "nuevo" ? <span className="muted-small">Repasos: {med.progress.reps} · {dueLabel(med.progress.dueAt)}</span> : null}
              </div>
            </div>
          </div>
          <div className="ficha-fields">
            <div className="ficha-field">
              <span>Concentración</span>
              <strong className={!med.concentracion ? "is-missing" : ""}>{med.concentracion || "No indicada en el documento"}</strong>
            </div>
            <div className="ficha-field">
              <span>Presentación y cantidad</span>
              <strong className={!med.presentacion ? "is-missing" : ""}>
                {med.presentacion ? `${med.presentacion}${med.cantidad ? ` · ${med.cantidad}` : ""}` : "Por completar"}
              </strong>
            </div>
          </div>
          {med.warnings.length ? (
            <div className="ficha-warning">
              <p><CircleHelp size={15} /> Este registro tiene datos pendientes de revisión. Se muestran tal como están en la fuente.</p>
              <ul>
                {med.warnings.map((warning) => <li key={`${warning.code}-${warning.label}`}>{warning.label}</li>)}
              </ul>
            </div>
          ) : null}
          <div className="ficha-source">
            <div>
              <span>Fuente</span>
              <strong>{med.fuente || "Documento de claves proporcionado"}</strong>
            </div>
            <div>
              <span>Estado de verificación</span>
              <strong>{med.verificado ? "Verificado" : "Pendiente de verificación"}</strong>
            </div>
            {med.fuenteUrl ? (
              <a href={med.fuenteUrl} target="_blank" rel="noreferrer" className="text-link">
                Consultar referencia <ExternalLink size={14} />
              </a>
            ) : null}
          </div>
          {med.notaDatos ? <p className="ficha-note"><strong>Nota de auditoría:</strong> {med.notaDatos}</p> : null}
          <p className="ficha-disclaimer">Información exclusivamente para aprendizaje y consulta. No se usa para prescribir ni sustituir tratamientos.</p>
        </div>
      ) : <span />}
    </Modal>
  );
}
