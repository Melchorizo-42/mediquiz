import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Info, Sparkles, X } from "lucide-react";
import type { Badge } from "./types";

type ToastKind = "success" | "error" | "info" | "badge";

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

interface ToastContextValue {
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  badges: (badges: Badge[]) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, title: string, message?: string) => {
      const id = nextId++;
      setItems((current) => [...current.slice(-3), { id, kind, title, message }]);
      window.setTimeout(() => remove(id), kind === "badge" ? 6500 : 4200);
    },
    [remove],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (title, message) => push("success", title, message),
      error: (title, message) => push("error", title, message),
      info: (title, message) => push("info", title, message),
      badges: (badges) => {
        for (const badge of badges.slice(0, 3)) {
          push("badge", `Insignia: ${badge.title}`, badge.description);
        }
      },
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`toast toast-${item.kind}`}>
            <span className="toast-icon">
              {item.kind === "success" ? (
                <CheckCircle2 size={19} />
              ) : item.kind === "error" ? (
                <CircleAlert size={19} />
              ) : item.kind === "badge" ? (
                <Sparkles size={19} />
              ) : (
                <Info size={19} />
              )}
            </span>
            <span className="toast-copy">
              <strong>{item.title}</strong>
              {item.message ? <span>{item.message}</span> : null}
            </span>
            <button type="button" onClick={() => remove(item.id)} aria-label="Cerrar aviso">
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast debe usarse dentro de ToastProvider");
  return context;
}
