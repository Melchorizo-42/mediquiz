import { useRef, useState, useSyncExternalStore } from "react";
import { Download, HardDrive, ShieldCheck, Sparkles, Trash2, Upload } from "lucide-react";
import { Button, Card, ConfirmDialog, PageHeader, Pill, SectionTitle, StatCard } from "../components/ui";
import { useSound } from "../lib/SoundContext";
import { useToast } from "../lib/ToastContext";
import { clearProgress, exportProgress, getState, getStats, importProgress, subscribe } from "../lib/progress";

export function SettingsPage() {
  const state = useSyncExternalStore(subscribe, getState, getState);
  const stats = getStats(state);
  const { enabled, toggle } = useSound();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importing, setImporting] = useState(false);

  const download = () => {
    const blob = new Blob([exportProgress()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mediquiz-progreso-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Progreso exportado", "Guarda el archivo para respaldarlo o moverlo a otro navegador.");
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      importProgress(text);
      toast.success("Progreso importado", "La aplicación se recargará para mostrar los datos.");
      window.setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      toast.error("Archivo no válido", error instanceof Error ? error.message : "No se pudo leer el archivo.");
    } finally {
      setImporting(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="page-stack settings-page">
      <PageHeader
        eyebrow="Ajustes"
        title="Tu progreso, en tu navegador"
        subtitle="MEDIQUIZ no usa cuentas ni servidores. Todo se guarda localmente y puedes respaldarlo cuando quieras."
        actions={<Pill tone="green"><ShieldCheck size={14} /> Sin registro</Pill>}
      />

      <section className="stats-grid">
        <StatCard icon={<Sparkles size={21} />} label="XP total" value={stats.metrics.xpTotal} hint={`Nivel ${stats.level.number} · ${stats.level.name}`} tone="blue" />
        <StatCard icon={<HardDrive size={21} />} label="Claves estudiadas" value={stats.metrics.started} hint={`de ${stats.metrics.totalMeds} del catálogo`} tone="green" />
        <StatCard icon={<Download size={21} />} label="Respuestas" value={stats.metrics.totalAttempts} hint={`${stats.metrics.accuracy}% de precisión`} tone="amber" />
      </section>

      <Card className="settings-card">
        <SectionTitle title="Respaldo del progreso" subtitle="Exporta un JSON con XP, tarjetas, insignias, rachas y récords." />
        <div className="settings-actions">
          <Button icon={<Download size={17} />} onClick={download}>Exportar progreso</Button>
          <Button variant="secondary" icon={<Upload size={17} />} loading={importing} onClick={() => inputRef.current?.click()}>
            Importar progreso
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => void importFile(event.target.files?.[0])}
          />
        </div>
        <p className="settings-hint">
          El archivo se valida antes de importarse. Si el JSON está dañado o pertenece a otra versión, no se reemplaza tu progreso.
        </p>
      </Card>

      <Card className="settings-card">
        <SectionTitle title="Preferencias" subtitle="Sonido y comportamiento de esta instalación." />
        <div className="settings-row">
          <div>
            <strong>Efectos de sonido</strong>
            <p>Respuestas, aciertos, errores y celebración de insignias.</p>
          </div>
          <Button variant={enabled ? "secondary" : "ghost"} onClick={toggle}>
            {enabled ? "Sonido activo" : "Sonido apagado"}
          </Button>
        </div>
      </Card>

      <Card className="settings-card settings-danger">
        <SectionTitle title="Borrar datos locales" subtitle="Esta acción elimina todo el progreso guardado en este navegador." />
        <Button variant="danger" icon={<Trash2 size={17} />} onClick={() => setConfirmClear(true)}>Borrar progreso local</Button>
        <p className="settings-hint">No se puede deshacer. Exporta un respaldo antes si quieres conservar tus datos.</p>
      </Card>

      <div className="settings-note">
        <ShieldCheck size={18} />
        <div>
          <strong>Sin cuentas, sin sincronización</strong>
          <p>
            Cada navegador guarda su propio progreso. Si borras los datos del navegador o cambias de dispositivo,
            necesitarás importar un respaldo para continuar.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="¿Borrar todo tu progreso?"
        message="Se eliminarán XP, tarjetas, insignias, rachas, estadísticas y récords de este navegador. Esta acción no se puede deshacer."
        confirmLabel="Sí, borrar todo"
        danger
        onConfirm={() => {
          clearProgress();
          setConfirmClear(false);
          toast.success("Progreso borrado", "La aplicación se recargará con un estado limpio.");
          window.setTimeout(() => window.location.reload(), 400);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
