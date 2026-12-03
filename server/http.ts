import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError, type ZodTypeAny, type z } from "zod";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = "ERROR", details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function asyncRoute(handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

export function parseBody<S extends ZodTypeAny>(schema: S, req: Request): z.infer<S> {
  try {
    return schema.parse(req.body);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new ApiError(400, "Revisa los datos enviados.", "VALIDATION", error.issues);
    }
    throw error;
  }
}

export function clientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "desconocido";
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function rateLimit(name: string, max: number, windowMs: number): RequestHandler {
  return (req, res, next) => {
    const key = `${name}:${clientIp(req)}`;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count++;
    if (bucket.count > max) {
      res.status(429).json({ error: "Demasiados intentos. Espera unos minutos.", code: "RATE_LIMIT" });
      return;
    }
    next();
  };
}

export function requireJson(req: Request, res: Response, next: NextFunction): void {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== req.headers.host) {
          res.status(403).json({ error: "Origen no permitido.", code: "CSRF" });
          return;
        }
      } catch {
        res.status(403).json({ error: "Origen no válido.", code: "CSRF" });
        return;
      }
    }
  }
  next();
}

export function notFound(_req: Request, res: Response): void {
  res.status(404).json({ error: "Recurso no encontrado.", code: "NOT_FOUND" });
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: error.message, code: error.code, details: error.details });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Revisa los datos enviados.", code: "VALIDATION", details: error.issues });
    return;
  }
  const err = error as { code?: string; message?: string; name?: string; type?: string };
  if (err.name === "MulterError") {
    const message = err.code === "LIMIT_FILE_SIZE" ? "El archivo supera el límite de 12 MB." : "No se pudo recibir el archivo.";
    res.status(400).json({ error: message, code: "UPLOAD_ERROR" });
    return;
  }
  if (err.type === "entity.parse.failed" || err.type === "entity.too.large") {
    res.status(400).json({ error: "El contenido enviado no es válido o es demasiado grande.", code: "BODY_ERROR" });
    return;
  }
  if (
    err.code === "23505" ||
    err.code === "SQLITE_CONSTRAINT_UNIQUE" ||
    (err.code === "ERR_SQLITE_ERROR" && /UNIQUE constraint/i.test(err.message ?? ""))
  ) {
    res.status(409).json({ error: "El registro ya existe o entra en conflicto con otro.", code: "CONFLICT" });
    return;
  }
  if (err.code === "23503") {
    res.status(409).json({ error: "El registro está relacionado con otros datos y no se puede completar la operación.", code: "CONFLICT" });
    return;
  }
  console.error("[mediquiz] error no controlado:", error);
  res.status(500).json({ error: "Ocurrió un error inesperado. Intenta de nuevo.", code: "INTERNAL" });
}
