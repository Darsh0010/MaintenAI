import { useState } from "react";
import { NavLink, Outlet, useLocation, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  LayoutDashboard,
  Factory,
  ScanLine,
  Radio,
  TriangleAlert,
  Hourglass,
  ChartNoAxesCombined,
  FlaskConical,
  Database,
  Wrench,
  Bell,
  FileChartColumn,
  Settings,
  PanelLeftClose,
  Menu,
  LogOut,
  ChevronRight,
  ArrowUpRight,
} from "lucide-react";
import { useAuth } from "../App";
import { api, errorText } from "../services/api";
import { Button } from "../components/ui/button";
import { toast } from "sonner";
const groups = [
  {
    name: "OVERVIEW",
    items: [
      ["/dashboard", "Dashboard", LayoutDashboard],
      ["/machines", "Machines", Factory],
    ],
  },
  {
    name: "INTELLIGENCE",
    items: [
      ["/prediction", "Failure prediction", ScanLine],
      ["/monitoring", "Live monitoring", Radio],
      ["/anomalies", "Anomaly detection", TriangleAlert],
      ["/rul", "Remaining useful life", Hourglass],
      ["/explainability", "Explainable AI", ChartNoAxesCombined],
      ["/models", "Model performance", FlaskConical],
      ["/datasets", "Datasets", Database],
    ],
  },
  {
    name: "OPERATIONS",
    items: [
      ["/maintenance", "Maintenance", Wrench],
      ["/notifications", "Notifications", Bell],
      ["/reports", "Reports", FileChartColumn],
      ["/settings", "Settings", Settings],
    ],
  },
];
export function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const { user, setUser } = useAuth();
  const location = useLocation();
  const title =
    groups
      .flatMap((g) => g.items)
      .find((i) => i[0] === location.pathname)?.[1] || "Machine details";
  return (
    <div className={`app-shell ${collapsed ? "collapsed" : ""}`}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {mobile && (
        <button
          aria-label="Close navigation"
          className="mobile-backdrop"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
        <Link className="brand" to="/dashboard">
          <div className="brand-icon">
            <Activity size={23} />
          </div>
          <span>
            Mainten<span className="muted">AI</span>
            <small>INDUSTRIAL INTELLIGENCE</small>
          </span>
        </Link>
        <div className="workspace">
          <div className="workspace-avatar">M</div>
          <div>
            <strong>Engineering workspace</strong>
            <small>Portfolio demonstration</small>
          </div>
          <ChevronRight size={14} />
        </div>
        <nav aria-label="Main navigation">
          {groups.map((g) => (
            <div className="nav-group" key={g.name}>
              <div className="nav-label">{g.name}</div>
              {g.items.map(([path, label, Icon]) => (
                <NavLink
                  key={String(path)}
                  to={String(path)}
                  title={String(label)}
                  onClick={() => setMobile(false)}
                >
                  {/* typed tuple is inferred as a union */}
                  {typeof Icon !== "string" && <Icon size={17} />}
                  <span>{String(label)}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-label">
            <span className="dot" />
            Local demo environment
            <ArrowUpRight size={13} />
          </div>
          <button
            className="user-area"
            onClick={() =>
              api
                .post("/auth/logout")
                .then(() => setUser(null))
                .catch((e) => toast.error(errorText(e)))
            }
            aria-label="Log out"
          >
            <div className="avatar">{user?.name.charAt(0)}</div>
            <div>
              <strong>{user?.name}</strong>
              <small>Maintenance engineer</small>
            </div>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <header className="topbar">
        <Button
          variant="ghost"
          aria-label="Toggle sidebar"
          onClick={() => {
            if (window.innerWidth < 900) setMobile(!mobile);
            else setCollapsed(!collapsed);
          }}
        >
          <PanelLeftClose size={18} className="desktop-icon" />
          <Menu size={18} className="mobile-icon" />
        </Button>
        <div className="breadcrumb">
          Workspace <ChevronRight size={13} />
          <span>{String(title)}</span>
        </div>
        <div className="topbar-right">
          <span className="environment">
            <span className="dot" />
            Simulation environment
          </span>
          <Link to="/notifications" aria-label="Notifications">
            <Bell size={18} />
          </Link>
          <div className="avatar">{user?.name.charAt(0)}</div>
        </div>
      </header>
      <main id="main" className="main">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
        >
          <Outlet />
        </motion.div>
        <footer>
          MaintenAI{" "}
          <span>AI4I synthetic dataset · Research & portfolio use</span>
          <span>v1.0.0</span>
        </footer>
      </main>
    </div>
  );
}
