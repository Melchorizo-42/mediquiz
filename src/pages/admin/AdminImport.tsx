import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  FileUp,
  FileWarning,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { api, ApiError } from "../../lib/api";
import { useToast } from "../../lib/ToastContext";
import type { ImportParseResponse, ImportRow } from "../../lib/types";
import { Button, Card, ConfirmDialog, EmptyState, Pill, SectionTitle } from "../../components/ui";

interface EditableRow extends ImportRow {
  selected: boolean;
}

interface CommitResult {
  created: number;
  updated: number;
  skipped: number;
  total: number;
}

function liveIssues(row: EditableRow): ImportRow["issues"] {
  const base = row.issues.filter((issue) => !["SIN_CONCENTRACION", "SIN_NOMBRE", "SIN_PRESENTACION", "SIN_CANTIDAD"].includes(issue.code));
  if (!row.nombre.trim()) base.push({ code: "SIN_NOMBRE", label: "Nombre del medicamento no detectado", severity: "error" });
  if (!row.concentracion.trim()) base.push({ code: "SIN_CONCENTRACION", label: "Concentración no indicada en el documento", severity: "warning" });
  if (!row.presentacion.trim()) base.push({ code: "SIN_PRESENTACION", label: "Forma farmacéutica no reconocida", severity: "warning" });
  if (!row.cantidad.trim()) base.push({ code: "SIN_CANTIDAD", label: "Cantidad por envase no indicada", severity: "warning" });
  if (row.clave && !/^\d{4}$/.test(row.clave)) base.push({ code: "CLAVE_NO_ESTANDAR", label: "Clave distinta de 4 dígitos; se conserva tal cual", severity: "warning" });
  return base;
}

export function AdminImport({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ImportParseResponse | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [filter, setFilter] = useState<"todos" | "avisos" | "duplicadas" | "nuevos">("todos");
  const [updateExisting, setUpdateExisting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<CommitResult | null>(null);
  const [error, setError] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  const selectedRows = rows.filter((row) => row.selected);
  const selectedKeys = selectedRows.map((row) => row.clave.trim());
  const duplicateSelected = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const key of selectedKeys) {
      if (seen.has(key)) dupes.add(key);
      seen.add(key);
    }
    return Array.from(dupes);
  }, [selectedKeys.join("|")]);

  const visibleRows = useMemo(() => {
    if (filter === "avisos") return rows.filter((row) => liveIssues(row).length > 0);
    if (filter === "duplicadas") return rows.filter((row) => row.duplicateInFile || row.existing);
    if (filter === "nuevos") return rows.filter((row) => !row.existing);
    return rows;
  }, [rows, filter]);

  const parse = async (target: File) => {
    setError("");
    setResult(null);
    setParsing(true);
    setFile(target);
    try {
      const form = new FormData();
      form.append("file", target);
      const data = await api.upload<ImportParseResponse>("/api/admin/import/parse", form);
      setParsed(data);
      const seen = new Set<string>();
      const editable: EditableRow[] = data.rows.map((row) => {
        const key = row.clave.trim();
        const isFirstDuplicate = !seen.has(key);
        seen.add(key);
        const valid = Boolean(key && row.nombre.trim());
        return { ...row, selected: valid && !row.existing && isFirstDuplicate };
      });
      setRows(editable);
      if (!data.rows.length) toast.info("No se detectaron filas", "Revisa la vista previa del texto y el formato del documento.");
      else toast.success("Documento analizado", `${data.rows.length} filas detectadas. Revísalas antes de confirmar.`);
    } catch (err) {
      setParsed(null);
      setRows([]);
      toast.error("No se pudo analizar el archivo", err instanceof ApiError ? err.message : "Verifica el formato e intenta de nuevo.");
    } finally {
      setParsing(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) void parse(dropped);
  };

  const updateField = (rowId: string, field: "clave" | "nombre" | "concentracion" | "presentacion" | "cantidad", value: string) => {
    setRows((old) => old.map((row) => (row.rowId === rowId ? { ...row, [field]: value } : row)));
  };

  const toggleAll = (value: boolean) => {
    setRows((old) => old.map((row) => (visibleRows.some((visible) => visible.rowId === row.rowId) ? { ...row, selected: value } : row)));
  };

  const commit = async () => {
    setConfirmOpen(false);
    setCommitting(true);
    setError("");
    try {
      const payload = selectedRows.map((row) => ({
        clave: row.clave.trim(),
        nombre: row.nombre.trim(),
        concentracion: row.concentracion.trim(),
        presentacion: row.presentacion.trim(),
        cantidad: row.cantidad.trim(),
        presentacionOriginal: row.presentacionOriginal,
      }));
      const data = await api.post<CommitResult>("/api/admin/import/commit", {
        filename: parsed?.filename ?? file?.name ?? "importacion",
        updateExisting,
        rows: payload,
      });
      setResult(data);
      toast.success("Importación confirmada", `${data.created} nuevos · ${data.updated} actualizados · ${data.skipped} omitidos.`);
      setRows([]);
      setParsed(null);
      setFile(null);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo confirmar la importación.";
      setError(message);
      toast.error("Importación no realizada", message);
    } finally {
      setCommitting(false);
    }
  };

  const reset = () => {
    setFile(null);
    setParsed(null);
    setRows([]);
    setResult(null);
    setError("");
    setConfirmOpen(false);
    setFilter("todos");
    setUpdateExisting(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  if (result) {
    return (
      <Card className="import-result">
        <span className="import-result-icon"><CheckCircle2 size={34} /></span>
        <span className="eyebrow">Importación completada</span>
        <h2>El catálogo se actualizó</h2>
        <p>Se revisó cada fila seleccionada y se guardó con su fuente. Ya está disponible para estudiar.</p>
        <div className="import-result-stats">
          <div><strong>{result.created}</strong><span>nuevos</span></div>
          <div><strong>{result.updated}</strong><span>actualizados</span></div>
          <div><strong>{result.skipped}</strong><span>omitidos</span></div>
          <div><strong>{result.total}</strong><span>revisados</span></div>
        </div>
        <div className="import-result-actions">
          <Button onClick={() => onNavigate("catalogo")} icon={<ShieldCheck size={17} />}>Ver catálogo</Button>
          <Button variant="secondary" onClick={reset} icon={<RotateCcw size={16} />}>Importar otro documento</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="admin-section import-page">
      <div className="import-head">
        <div>
          <h2>Importar claves</h2>
          <p>Sube un documento, revisa cada fila y confirma. Nada se guarda automáticamente.</p>
        </div>
        <Pill tone="blue"><ShieldCheck size={13} /> Vista previa obligatoria</Pill>
      </div>

      {!parsed ? (
        <div className="import-start-grid">
          <div
            className={`card dropzone ${dragging ? "is-dragging" : ""} ${parsing ? "is-loading" : ""}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <span className="dropzone-icon"><UploadCloud size={34} /></span>
            <h3>{parsing ? "Analizando documento…" : "Arrastra tu archivo aquí"}</h3>
            <p>o selecciónalo desde tu computadora</p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.xls,.csv,.txt"
              className="sr-only"
              onChange={(event) => {
                const next = event.target.files?.[0];
                if (next) void parse(next);
              }}
            />
            <Button loading={parsing} onClick={() => inputRef.current?.click()} icon={<FileUp size={17} />}>Seleccionar archivo</Button>
            <small>PDF, Word (.docx), Excel (.xlsx/.xls), CSV o TXT · máx. 12 MB</small>
          </div>

          <Card className="import-guide">
            <SectionTitle title="Cómo funciona" subtitle="Tres pasos, sin sorpresas." />
            <ol>
              <li><span>01</span><div><strong>Extraemos el texto</strong><p>El servidor lee el documento y busca claves de 4 dígitos.</p></div></li>
              <li><span>02</span><div><strong>Revisas y editas</strong><p>Ves duplicados, datos faltantes y cada campo editable.</p></div></li>
              <li><span>03</span><div><strong>Confirmas la importación</strong><p>Solo entonces se escribe en el catálogo, con la fuente del archivo.</p></div></li>
            </ol>
            <div className="import-warning">
              <FileWarning size={17} />
              <p>Si el PDF es una imagen escaneada, no se podrá extraer texto. En ese caso usa la versión digital o un TXT.</p>
            </div>
          </Card>
        </div>
      ) : (
        <>
          <Card className="import-summary-card">
            <div className="import-file-info">
              <span className="stat-icon tone-blue"><FileUp size={20} /></span>
              <div>
                <strong>{parsed.filename}</strong>
                <small>{parsed.kind.toUpperCase()}{parsed.sheet ? ` · hoja “${parsed.sheet}”` : ""} · {parsed.rows.length} filas detectadas</small>
              </div>
              <Button variant="ghost" size="sm" onClick={reset} icon={<RotateCcw size={15} />}>Cambiar archivo</Button>
            </div>
            <div className="import-summary-chips">
              <span><strong>{parsed.rows.length}</strong> filas</span>
              <span><strong>{parsed.stats.ready}</strong> listas</span>
              <span className={parsed.stats.withWarnings ? "warn" : ""}><strong>{parsed.stats.withWarnings}</strong> con avisos</span>
              <span className={parsed.stats.duplicateInFile ? "warn" : ""}><strong>{parsed.stats.duplicateInFile}</strong> duplicadas</span>
              <span><strong>{parsed.stats.existingRecords}</strong> ya existen</span>
              <span className="selected-chip"><strong>{selectedRows.length}</strong> seleccionadas</span>
            </div>
            <div className="import-warnings">
              {parsed.warnings.map((warning) => (
                <p key={warning}><AlertTriangle size={14} /> {warning}</p>
              ))}
            </div>
          </Card>

          <Card className="import-review-card">
            <div className="import-toolbar">
              <div className="import-toolbar-left">
                <div className="chip-row">
                  {[
                    { value: "todos", label: "Todas" },
                    { value: "avisos", label: "Con avisos" },
                    { value: "duplicadas", label: "Duplicadas / existentes" },
                    { value: "nuevos", label: "Nuevas" },
                  ].map((option) => (
                    <button key={option.value} type="button" className={`chip ${filter === option.value ? "is-active" : ""}`} onClick={() => setFilter(option.value as typeof filter)}>
                      {option.label}
                    </button>
                  ))}
                </div>
                <div className="import-select-actions">
                  <button type="button" onClick={() => toggleAll(true)}>Seleccionar visibles</button>
                  <button type="button" onClick={() => toggleAll(false)}>Ninguna</button>
                </div>
              </div>
              <label className="check-field inline">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setUpdateExisting(checked);
                    setRows((old) =>
                      old.map((row) => (row.existing ? { ...row, selected: checked && Boolean(row.clave.trim() && row.nombre.trim()) } : row)),
                    );
                  }}
                />
                <span><strong>Actualizar registros existentes</strong><small>Si está apagado, las claves ya presentes se omiten.</small></span>
              </label>
            </div>

            {parsed.stats.existingRecords > 0 && selectedRows.length === 0 ? (
              <div className="import-inline-note">
                <AlertTriangle size={15} />
                <span>Las {parsed.stats.existingRecords} claves de este documento ya están en el catálogo y están desmarcadas para evitar duplicados. Activa «Actualizar registros existentes» o selecciona manualmente las filas que quieras reemplazar.</span>
              </div>
            ) : null}

            {duplicateSelected.length ? (
              <div className="import-inline-error">
                <AlertTriangle size={16} /> Hay claves repetidas seleccionadas: {duplicateSelected.slice(0, 6).join(", ")}. Deja solo una por clave.
              </div>
            ) : null}

            <div className="admin-table-wrap">
              <div className="admin-table import-table">
                <div className="admin-tr admin-th">
                  <span className="import-check"><input type="checkbox" checked={visibleRows.length > 0 && visibleRows.every((row) => row.selected)} onChange={(event) => toggleAll(event.target.checked)} aria-label="Seleccionar visibles" /></span>
                  <span>#</span><span>Clave</span><span>Medicamento</span><span>Concentración</span><span>Presentación</span><span>Cantidad</span><span>Avisos</span>
                </div>
                {visibleRows.map((row) => {
                  const issues = liveIssues(row);
                  const hasError = issues.some((issue) => issue.severity === "error");
                  return (
                    <div className={`admin-tr import-row ${row.selected ? "is-selected" : ""} ${hasError ? "has-error" : ""}`} key={row.rowId}>
                      <span className="import-check"><input type="checkbox" checked={row.selected} onChange={(event) => setRows((old) => old.map((item) => item.rowId === row.rowId ? { ...item, selected: event.target.checked } : item))} aria-label={`Seleccionar fila ${row.line}`} /></span>
                      <span className="import-line">{row.line}</span>
                      <span><input className={`inline-input key-input ${!row.clave ? "is-invalid" : ""}`} value={row.clave} onChange={(event) => updateField(row.rowId, "clave", event.target.value)} aria-label={`Clave fila ${row.line}`} inputMode="decimal" /></span>
                      <span><input className="inline-input" value={row.nombre} onChange={(event) => updateField(row.rowId, "nombre", event.target.value)} aria-label={`Nombre fila ${row.line}`} /></span>
                      <span><input className="inline-input" value={row.concentracion} onChange={(event) => updateField(row.rowId, "concentracion", event.target.value)} aria-label={`Concentración fila ${row.line}`} placeholder="—" /></span>
                      <span><input className="inline-input" value={row.presentacion} onChange={(event) => updateField(row.rowId, "presentacion", event.target.value)} aria-label={`Presentación fila ${row.line}`} placeholder="—" /></span>
                      <span><input className="inline-input" value={row.cantidad} onChange={(event) => updateField(row.rowId, "cantidad", event.target.value)} aria-label={`Cantidad fila ${row.line}`} placeholder="—" /></span>
                      <span className="import-status">
                        {row.existing ? <Pill tone="slate">Ya existe</Pill> : null}
                        {row.duplicateInFile ? <Pill tone="amber">Duplicada</Pill> : null}
                        {issues.map((issue) => (
                          <span key={issue.code} className={`issue-dot ${issue.severity}`} title={issue.label}>{issue.code === "SIN_CONCENTRACION" ? "Conc." : issue.code === "SIN_CANTIDAD" ? "Cant." : "Revisar"}</span>
                        ))}
                      </span>
                    </div>
                  );
                })}
                {!visibleRows.length ? <div className="admin-no-results">No hay filas con este filtro.</div> : null}
              </div>
            </div>

            <div className="import-footer">
              <div>
                <strong>{selectedRows.length} filas seleccionadas</strong>
                <span>{selectedRows.filter((row) => row.existing).length} ya existen · se actualizarán solo si lo autorizas</span>
              </div>
              <div className="import-footer-actions">
                <button type="button" className="text-link" onClick={() => setShowPreview((value) => !value)}>
                  {showPreview ? "Ocultar texto original" : "Ver texto original"} <ChevronDown size={15} className={showPreview ? "rotate" : ""} />
                </button>
                <Button size="lg" loading={committing} disabled={!selectedRows.length || Boolean(duplicateSelected.length)} onClick={() => setConfirmOpen(true)} icon={<ShieldCheck size={18} />}>
                  Confirmar importación
                </Button>
              </div>
            </div>

            {error ? <div className="import-inline-error">{error}</div> : null}

            {showPreview ? (
              <div className="import-preview">
                <span className="eyebrow">Texto extraído</span>
                <pre>{parsed.preview || "Sin texto de vista previa."}</pre>
              </div>
            ) : null}
          </Card>

          <ConfirmDialog
            open={confirmOpen}
            title="Confirmar importación"
            message={
              <>
                Se enviarán <strong>{selectedRows.length}</strong> filas revisadas. Se crearán hasta <strong>{selectedRows.filter((row) => !row.existing).length}</strong> nuevos
                {updateExisting ? <> y se actualizarán <strong>{selectedRows.filter((row) => row.existing).length}</strong> existentes</> : " y se omitirán los existentes"}.
                <br /><br />Las claves se guardan como texto. Esta acción quedará registrada en el historial de importaciones.
              </>
            }
            confirmLabel="Importar ahora"
            cancelLabel="Seguir revisando"
            loading={committing}
            onCancel={() => setConfirmOpen(false)}
            onConfirm={() => void commit()}
          />
        </>
      )}
    </div>
  );
}
