import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Brain, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Repeat2, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { ApiError } from "../lib/api";
import { Button } from "../components/ui";
import { Logo } from "../components/Logo";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const invite = params.get("invite") ?? "";
  const nextParam = params.get("next") ?? "/";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos iniciar sesión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-brand">
        <div className="auth-brand-top">
          <Logo light />
        </div>
        <div className="auth-brand-copy">
          <span className="auth-kicker">
            <span className="live-dot" /> Plataforma de memorización clínica
          </span>
          <h1>
            Las claves que necesitas,
            <br />
            <em>siempre a mano.</em>
          </h1>
          <p>Entrena la memoria de claves, medicamentos y presentaciones con repasos inteligentes y retos cortos.</p>
          <ul className="auth-features">
            <li>
              <span className="feature-icon"><Brain size={18} /></span>
              <span><strong>Recuerda más rápido</strong><small>Flashcards con repetición espaciada.</small></span>
            </li>
            <li>
              <span className="feature-icon"><Repeat2 size={18} /></span>
              <span><strong>Practica sin repetir lo que ya dominas</strong><small>El repaso se adapta a tus errores.</small></span>
            </li>
            <li>
              <span className="feature-icon"><Trophy size={18} /></span>
              <span><strong>Avanza en equipo</strong><small>Retos diarios y clasificación amistosa.</small></span>
            </li>
          </ul>
        </div>
        <div className="auth-preview" aria-hidden="true">
          <div className="auth-preview-card">
            <span className="preview-label">CLAVE</span>
            <span className="preview-key">0104</span>
            <span className="preview-rule" />
            <span className="preview-name">PARACETAMOL</span>
            <span className="preview-detail">500 mg · Tabletas · 10 tabletas</span>
            <span className="preview-chip"><ShieldCheck size={13} /> Ficha de estudio</span>
          </div>
          <div className="auth-float auth-float-one"><Sparkles size={16} /> +10 XP</div>
          <div className="auth-float auth-float-two"><Brain size={16} /> 7 días de racha</div>
        </div>
        <p className="auth-legal">Acceso privado por invitación. Material exclusivamente educativo.</p>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-logo"><Logo compact /></div>
          <span className="eyebrow">Bienvenido de nuevo</span>
          <h2>Inicia sesión</h2>
          <p className="auth-sub">Continúa tu repaso donde lo dejaste.</p>

          {invite ? (
            <div className="auth-banner">
              <KeyRound size={17} />
              <span>Tienes una invitación. <Link to={`/registro?invite=${encodeURIComponent(invite)}`}>Crea tu cuenta aquí</Link>.</span>
            </div>
          ) : null}

          <form onSubmit={submit} className="auth-form">
            <label className="field">
              <span className="field-label">Correo electrónico</span>
              <span className="input-wrap">
                <Mail size={17} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.mx"
                  autoComplete="email"
                  required
                />
              </span>
            </label>
            <label className="field">
              <span className="field-label">Contraseña</span>
              <span className="input-wrap">
                <LockKeyhole size={17} />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tu contraseña"
                  autoComplete="current-password"
                  required
                />
                <button type="button" className="input-action" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <Button type="submit" size="lg" full loading={loading} icon={<ArrowRight size={18} />}>
              Entrar a MEDIQUIZ
            </Button>
          </form>

          <p className="auth-switch">
            ¿Aún no tienes cuenta? <Link to={`/registro${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`}>Usa una invitación</Link>
          </p>
          <div className="auth-help">
            <ShieldCheck size={15} />
            <span>Tu progreso es privado. Cada persona tiene su propio avance.</span>
          </div>
        </div>
      </section>
    </div>
  );
}
