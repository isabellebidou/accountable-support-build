import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import ArticlePage from "./pages/ArticlePage";
import Dashboard from "./pages/Dashboard";
import Satisfaction from "./pages/Satisfaction";
import KnowledgeBase from "./pages/KnowledgeBase";
import TicketDetail from "./pages/TicketDetail";
import TicketList from "./pages/TicketList";

export default function App() {
  return (
    <Routes>
      {/* The customer's page has no team navigation */}
      <Route path="/satisfaction/:number" element={<Satisfaction />} />
      <Route path="*" element={<TeamApp />} />
    </Routes>
  );
}

function TeamApp() {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <div>
            <div className="brand-name">Accountable</div>
            <div className="brand-product">Support</div>
          </div>
        </div>
        <nav aria-label="Main">
          <NavLink to="/tickets" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Tickets
          </NavLink>
          <NavLink to="/knowledge-base" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Knowledge base
          </NavLink>
          <NavLink to="/dashboard" className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
            Dashboard
          </NavLink>
        </nav>
      </aside>
      <main className="content">
        <Routes>
          <Route path="/" element={<Navigate to="/tickets" replace />} />
          <Route path="/tickets" element={<TicketList />} />
          <Route path="/knowledge-base" element={<KnowledgeBase />} />
          <Route path="/knowledge-base/:id" element={<ArticlePage />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/tickets/:number" element={<TicketDetail />} />
          <Route path="*" element={<Navigate to="/tickets" replace />} />
        </Routes>
      </main>
    </div>
  );
}
