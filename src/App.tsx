import { Route, Routes } from "react-router-dom";
import { AppLayout, MorePage } from "./components/Layout";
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
import { ExpertPage } from "./pages/ExpertPage";
import { SettingsPage } from "./pages/SettingsPage";
import { NotFoundPage } from "./pages/NotFoundPage";

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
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
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="mas" element={<MorePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
