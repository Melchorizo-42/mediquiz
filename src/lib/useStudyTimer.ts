import { useEffect } from "react";
import { api } from "./api";

/** Envía tiempo de estudio activo en latidos de 20 s mientras la pestaña está visible. */
export function useStudyTimer(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let sent = 0;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      sent++;
      api.post("/api/activity/time", { seconds: 20 }).catch(() => {
        // Si falla un latido, el siguiente lo reintenta; no interrumpimos el estudio.
      });
    };
    const timer = window.setInterval(tick, 20_000);
    return () => {
      window.clearInterval(timer);
      if (sent > 0) {
        // No enviamos un cierre parcial para no inflar el tiempo.
      }
    };
  }, [active]);
}
