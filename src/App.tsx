import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./lib/AuthContext";
import { AppLayout, MorePage } from "./components/Layout";
import { LogoMark } from "./components/Logo";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FlashcardsPage } from "./pages/FlashcardsPage";
import { QuizPage } from "./pages/QuizPage";
import { CatalogPage } from "./pages/CatalogPage";
import { GamesPage } from "./pages/GamesPage";
import { TimeAttackPage } from "./pages/TimeAttackPage";
import { MemoramaPage } from "./pages/games/MemoramaPage";
import { ParejasPage } from "./pages/games/ParejasPage";
import { DetectaErrorPage } from "./pages/games/DetectaErrorPage";
import { MisteriosoPage } from "./pages/games/MisteriosoPage";
import { SurvivalPage } from "./pages/games/SurvivalPage";
import { StatsPage } from "./pages/StatsPage";
import { CommunityPage } from "./pages/CommunityPage";
import { ExpertPage } from "./pages/ExpertPage";
import { ProfilePage } from "./pages/ProfilePage";
import { AdminPage } from "./pages/admin/AdminPage";
import { NotFoundPage } from "./pages/NotFoundPage";

function Splash() {
  return (
    <div className="splash">
      <LogoMark size={58} />
      <span className="splash-name">MEDIQUIZ</span>
      <span className="splash-line" />
      <small>Aprende. Practica. Memoriza. Domina.</small>
    </div>
  );
}

function Protected() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <AppLayout />;
}

function AdminOnly() {
  const { user } = useAuth();
  if (user?.role !== "admin") return <Navigate to="/" replace />;
  return <AdminPage />;
}

function AuthPage({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <AuthPage>
            <LoginPage />
          </AuthPage>
        }
      />
      <Route
        path="/registro"
        element={
          <AuthPage>
            <RegisterPage />
          </AuthPage>
        }
      />
      <Route element={<Protected />}>
        <Route index element={<DashboardPage />} />
        <Route path="estudiar" element={<FlashcardsPage />} />
        <Route path="quiz" element={<QuizPage />} />
        <Route path="experto" element={<ExpertPage />} />
        <Route path="catalogo" element={<CatalogPage />} />
        <Route path="juegos" element={<GamesPage />} />
        <Route path="juegos/contrarreloj" element={<TimeAttackPage />} />
        <Route path="juegos/supervivencia" element={<SurvivalPage />} />
        <Route path="juegos/memorama" element={<MemoramaPage />} />
        <Route path="juegos/parejas" element={<ParejasPage />} />
        <Route path="juegos/detecta" element={<DetectaErrorPage />} />
        <Route path="juegos/misterioso" element={<MisteriosoPage />} />
        <Route path="estadisticas" element={<StatsPage />} />
        <Route path="comunidad" element={<CommunityPage />} />
        <Route path="perfil" element={<ProfilePage />} />
        <Route path="mas" element={<MorePage />} />
        <Route path="admin" element={<AdminOnly />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
