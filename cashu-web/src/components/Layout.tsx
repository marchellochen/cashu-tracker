import { useCallback, useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../auth";

/* Icons: 20px, 1.75 stroke, currentColor, so they inherit the sidebar colours */

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="nav-icon"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const icons = {
  dashboard: (
    <Icon>
      <rect x="3" y="3" width="7.5" height="9" rx="1.5" />
      <rect x="13.5" y="3" width="7.5" height="5.5" rx="1.5" />
      <rect x="13.5" y="12" width="7.5" height="9" rx="1.5" />
      <rect x="3" y="15.5" width="7.5" height="5.5" rx="1.5" />
    </Icon>
  ),
  expenses: (
    <Icon>
      <path d="M5 3.5h14v17l-2.33-1.5L14.33 20.5 12 19l-2.33 1.5L7.33 19 5 20.5z" />
      <path d="M8.5 8.5h7M8.5 12h7" />
    </Icon>
  ),
  split: (
    <Icon>
      <path d="M12 3v6" />
      <path d="M12 9c0 3-6 3-6 7v1.5" />
      <path d="M12 9c0 3 6 3 6 7v1.5" />
      <path d="M3.5 15l2.5 2.5L8.5 15" />
      <path d="M15.5 15l2.5 2.5 2.5-2.5" />
    </Icon>
  ),
  categories: (
    <Icon>
      <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.6 7.6a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.6-7.6a1 1 0 0 1-.3-.7z" />
      <circle cx="8" cy="8" r="1.25" />
    </Icon>
  ),
  panel: (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9.5 4v16" />
    </Icon>
  ),
  menu: (
    <Icon>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  ),
  logout: (
    <Icon>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <path d="M16 8l4 4-4 4" />
      <path d="M20 12H9" />
    </Icon>
  ),
};

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: icons.dashboard, end: true },
  { to: "/expenses", label: "Expenses", icon: icons.expenses, end: false },
  { to: "/split", label: "Split bill", icon: icons.split, end: false },
  { to: "/categories", label: "Categories", icon: icons.categories, end: false },
];

const STORAGE_KEY = "cashu.sidebar.collapsed";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export default function Layout() {
  const { email, logout } = useAuth();
  const location = useLocation();

  // Desktop: the sidebar is either full width or a slim icon rail
  const [collapsed, setCollapsed] = useState(readCollapsed);

  // Mobile: the sidebar is a drawer that slides over the page
  const [drawerOpen, setDrawerOpen] = useState(false);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;

      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Storage can be unavailable (private mode); the toggle still works for this session
      }

      return next;
    });
  }, []);

  // Close the drawer after navigating
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // Escape closes the drawer
  useEffect(() => {
    if (!drawerOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const initial = (email ?? "?").charAt(0).toUpperCase();

  return (
    <div className={`app${collapsed ? " is-collapsed" : ""}`}>
      <header className="topbar">
        <button
          type="button"
          className="icon-button"
          aria-label="Open navigation"
          aria-expanded={drawerOpen}
          aria-controls="sidebar"
          onClick={() => setDrawerOpen(true)}
        >
          {icons.menu}
        </button>

        <span className="brand">
          <img
            src="/primary-brand.svg"
            alt="Cashu"
            className="sidebar-logo"
          />
        </span>
      </header>

      <div
        className={`scrim${drawerOpen ? " is-open" : ""}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      <aside id="sidebar" className={`sidebar${drawerOpen ? " is-open" : ""}`}>
        <div className="sidebar-head">
          <span className="brand">
            <img
              src="/primary-brand.svg"
              alt="Cashu"
              className="sidebar-logo"
            />
          </span>

          {/* Desktop: collapse to rail / expand */}
          <button
            type="button"
            className="icon-button sidebar-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleCollapsed}
          >
            {icons.panel}
          </button>
        </div>

        <nav className="nav" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed ? item.label : undefined}
            >
              {item.icon}
              <span className="nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="user" title={collapsed ? (email ?? undefined) : undefined}>
            <span className="avatar" aria-hidden="true">
              {initial}
            </span>

            <span className="user-email">{email}</span>
          </div>

          <button
            type="button"
            className="sidebar-logout"
            onClick={logout}
            title={collapsed ? "Log out" : undefined}
          >
            {icons.logout}
            <span className="nav-label">Log out</span>
          </button>
        </div>
      </aside>

      <div className="content">
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}