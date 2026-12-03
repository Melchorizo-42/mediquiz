import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  FileWarning,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useApiQuery, useDebounced } from "../../lib/useApiQuery";
import { useToast } from "../../lib/ToastContext";
import type { CatalogResponse, Medication } from "../../lib/types";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Modal,
  PageSkeleton,
  Pill,
  SectionTitle,
  Skeleton,
} from "../../components/ui";

interface EditorState {
  med: Medication | null;
}

export function AdminCatalog() {
  const [search, setSearch] = useState("");
  const q = useDebounced(search, 280);
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [deleting, setDeleting] = useState<Medication | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const toast = useToast();
  const query = useApiQuery<CatalogResponse>(`/api/medications?q=${encodeURIComponent(q)}&page=${page}&pageSize=20`);
  const data = query.data;

  useEffect(() => setPage(1), [q]);

  const remove = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.del(`/api/admin/medications/${deleting.id}`);
      toast.success("Medicamento eliminado", `${deleting.clave} · ${deleting.nombre}`);
      setDeleting(null);
      await query.refresh();
    } catch (error) {
      toast.error("No se pudo eliminar", error instanceof ApiError ? error.message : "Intenta de nuevo.");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="admin-section">
      <div className="admin-catalog-head">
        <div>
          <h2>Catálogo</h2>
          <p>{data?.total ?? 63} claves · edita, verifica y completa datos con fuente.</p>
        </div>
        <div className="admin-catalog-actions">
          <a href="/api/admin/export.csv" className="btn btn-secondary btn-sm"><Download size={16} /> Exportar CSV</a>
          <Button onClick={() => setEditor({ med: null })} icon={<Plus size={17} />}>Agregar medicamento</Button>
        </div>
      </div>

      <Card className="admin-catalog-card">
        <div className="admin-catalog-toolbar">
          <div className="catalog-search admin-search">
            <Search size={18} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por clave, nombre o concentración…" aria-label="Buscar en catálogo" />
          </div>
          <span className="admin-catalog-count">{data ? `${data.total} resultados` : "Cargando…"}</span>
        </div>

        {query.loading ? (
          <div className="admin-table-loading">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={52} />)}</div>
        ) : query.error ? (
          <ErrorState message={query.error} onRetry={query.refresh} />
        ) : !data || !data.items.length ? (
          <EmptyState icon={<BookOpen size={24} />} title="Sin resultados" message="Prueba otra búsqueda o agrega un medicamento manualmente." />
        ) : (
          <>
            <div className="admin-table-wrap">
              <div className="admin-table admin-med-table">
                <div className="admin-tr admin-th">
                  <span>Clave</span><span>Medicamento</span><span>Concentración</span><span>Presentación</span><span>Calidad</span><span>Acciones</span>
                </div>
                {data.items.map((med) => {
                  const warnings = med.warnings.filter((warning) => warning.code !== "SIN_CANTIDAD" || !med.cantidad);
                  return (
                    <div className="admin-tr" key={med.id}>
                      <span className="admin-key">{med.clave}</span>
                      <span className="admin-med-name"><strong>{med.nombre}</strong><small>{med.fuente || "Sin fuente"}</small></span>
                      <span className={med.concentracion ? "" : "admin-missing"}>{med.concentracion || "No indicada"}</span>
                      <span>{med.presentacion || <span className="admin-missing">—</span>}{med.cantidad ? ` · ${med.cantidad}` : ""}</span>
                      <span className="admin-quality">
                        {med.verificado ? <Pill tone="green"><ShieldCheck size={12} /> Verificado</Pill> : <Pill tone="slate">Sin verificar</Pill>}
                        {warnings.length ? (
                          <span className="admin-warn" title={warnings.map((w) => w.label).join("\n")}><TriangleAlert size={14} /> {warnings.length}</span>
                        ) : null}
                        {med.notaDatos ? (
                          <span className="admin-warn" title={med.notaDatos}><FileWarning size={14} /></span>
                        ) : null}
                      </span>
                      <span className="admin-row-actions">
                        <button type="button" className="icon-btn" onClick={() => setEditor({ med })} aria-label={`Editar ${med.nombre}`} title="Editar"><Pencil size={16} /></button>
                        <button type="button" className="icon-btn danger" onClick={() => setDeleting(med)} aria-label={`Eliminar ${med.nombre}`} title="Eliminar"><Trash2 size={16} /></button>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="catalog-pagination">
              <span>Página {data.page} de {data.pages} · {data.total} registros</span>
              <div>
                <Button variant="ghost" size="sm" disabled={data.page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button variant="ghost" size="sm" disabled={data.page >= data.pages} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Card className="admin-sources-card">
        <span className="admin-sources-icon"><FileText size={22} /></span>
        <div>
          <h3>Enriquecimiento con fuentes oficiales</h3>
          <p>Cuando falte un dato, búscalo en documentación oficial, edita el registro y guarda la URL de la fuente. La app no inventa ni completa datos automáticamente.</p>
          <div className="source-links">
            <a href="https://www.gob.mx/salud" target="_blank" rel="noreferrer">Secretaría de Salud <ExternalLink size={13} /></a>
            <a href="https://www.dof.gob.mx" target="_blank" rel="noreferrer">Diario Oficial de la Federación <ExternalLink size={13} /></a>
            <a href="https://www.gob.mx/buscar?q=cuadro%20basico%20medicamentos" target="_blank" rel="noreferrer">Buscar catálogo oficial <ExternalLink size={13} /></a>
          </div>
        </div>
      </Card>

      <MedicationEditor
        editor={editor}
        onClose={() => setEditor(null)}
        onSaved={async () => {
          setEditor(null);
          await query.refresh();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Eliminar medicamento"
        message={<>Se eliminará <strong>{deleting?.clave} · {deleting?.nombre}</strong> y su progreso asociado en todos los usuarios. Esta acción no se puede deshacer.</>}
        confirmLabel="Eliminar"
        danger
        loading={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}

function MedicationEditor({ editor, onClose, onSaved }: { editor: EditorState | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const med = editor?.med ?? null;
  const [clave, setClave] = useState("");
  const [nombre, setNombre] = useState("");
  const [concentracion, setConcentracion] = useState("");
  const [presentacion, setPresentacion] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [fuente, setFuente] = useState("");
  const [fuenteUrl, setFuenteUrl] = useState("");
  const [verificado, setVerificado] = useState(false);
  const [notaDatos, setNotaDatos] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const changeField = (setter: (value: string) => void) => (event: ChangeEvent<HTMLInputElement>) => {
    setter(event.target.value);
    if (verificado) setVerificado(false);
  };

  useEffect(() => {
    if (!editor) return;
    setClave(med?.clave ?? "");
    setNombre(med?.nombre ?? "");
    setConcentracion(med?.concentracion ?? "");
    setPresentacion(med?.presentacion ?? "");
    setCantidad(med?.cantidad ?? "");
    setFuente(med?.fuente ?? "Registro manual");
    setFuenteUrl(med?.fuenteUrl ?? "");
    setVerificado(Boolean(med?.verificado));
    setNotaDatos(med?.notaDatos ?? "");
    setError("");
  }, [editor, med]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!/^\d{1,8}(?:\.\d{1,3})?$/.test(clave.trim())) {
      setError("La clave debe ser numérica, por ejemplo 0104 o 4308.01. Se conservan los ceros iniciales.");
      return;
    }
    if (nombre.trim().length < 2) {
      setError("Escribe el nombre del medicamento.");
      return;
    }
    if (verificado && !fuenteUrl.trim()) {
      setError("Para marcar el registro como verificado, indica la URL de la fuente oficial.");
      return;
    }
    setSaving(true);
    try {
      const body = {
        clave: clave.trim(),
        nombre: nombre.trim(),
        concentracion: concentracion.trim(),
        presentacion: presentacion.trim(),
        cantidad: cantidad.trim(),
        presentacionOriginal: med?.presentacionOriginal,
        fuente: fuente.trim() || "Registro manual",
        fuenteUrl: fuenteUrl.trim(),
        verificado,
        notaDatos: notaDatos.trim(),
      };
      if (med) await api.patch(`/api/admin/medications/${med.id}`, body);
      else await api.post("/api/admin/medications", body);
      toast.success(med ? "Registro actualizado" : "Medicamento agregado", `${clave.trim()} · ${nombre.trim()}`);
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar el registro.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(editor)}
      onClose={onClose}
      wide
      title={<><span className="modal-eyebrow">{med ? "Editar medicamento" : "Nuevo medicamento"}</span><h2>{med ? `${med.clave} · ${med.nombre}` : "Agregar al catálogo"}</h2></>}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form="medication-form" loading={saving} icon={<ShieldCheck size={17} />}>Guardar registro</Button>
        </>
      }
    >
      <form id="medication-form" onSubmit={save} className="med-editor">
        {med ? (
          <div className="original-data">
            <span className="original-label">Dato original del documento</span>
            <p><strong>{med.presentacionOriginal || "Sin texto original registrado"}</strong></p>
            <small>El texto original se conserva para auditoría. Los cambios no se consideran verificados hasta registrar una fuente.</small>
            {med.notaDatos ? <p className="original-note"><strong>Nota de revisión:</strong> {med.notaDatos}</p> : null}
          </div>
        ) : null}
        <div className="field-grid">
          <label className="field">
            <span className="field-label">Clave</span>
            <input value={clave} onChange={changeField(setClave)} inputMode="decimal" placeholder="0104" required />
            <span className="field-hint">Se guarda como texto; no se eliminan los ceros iniciales.</span>
          </label>
          <label className="field">
            <span className="field-label">Medicamento</span>
            <input value={nombre} onChange={changeField(setNombre)} placeholder="PARACETAMOL" required />
          </label>
          <label className="field">
            <span className="field-label">Concentración</span>
            <input value={concentracion} onChange={changeField(setConcentracion)} placeholder="500 mg" />
            <span className="field-hint">Si no aparece en la fuente, déjala vacía.</span>
          </label>
          <label className="field">
            <span className="field-label">Presentación</span>
            <input value={presentacion} onChange={changeField(setPresentacion)} placeholder="Tabletas" />
          </label>
          <label className="field">
            <span className="field-label">Cantidad por envase</span>
            <input value={cantidad} onChange={changeField(setCantidad)} placeholder="10 tabletas" />
          </label>
        </div>
        <div className="field-grid">
          <label className="field">
            <span className="field-label">Fuente</span>
            <input value={fuente} onChange={(event) => setFuente(event.target.value)} placeholder="Documento ASERCA / Secretaría de Salud" />
          </label>
          <label className="field">
            <span className="field-label">URL de la fuente</span>
            <input value={fuenteUrl} onChange={(event) => setFuenteUrl(event.target.value)} placeholder="https://www.gob.mx/…" type="url" />
          </label>
        </div>
        <label className="check-field">
          <input type="checkbox" checked={verificado} onChange={(event) => setVerificado(event.target.checked)} />
          <span><strong>Dato verificado con fuente oficial</strong><small>La app mostrará el registro como verificado en administración. Requiere URL.</small></span>
        </label>
        <label className="field">
          <span className="field-label">Nota de revisión (solo administración)</span>
          <textarea value={notaDatos} onChange={(event) => setNotaDatos(event.target.value)} maxLength={600} rows={3} placeholder="Ej. La clave del documento no coincide con el compendio oficial; revisar antes de publicar." />
        </label>
        {error ? <div className="form-error">{error}</div> : null}
      </form>
    </Modal>
  );
}
