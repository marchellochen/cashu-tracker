import { NavLink, Outlet } from "react-router-dom";

import { useAuth } from "../auth";

export default function Layout() {
  const { email, logout } = useAuth();

  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <h1 className="brand">Expense Tracker</h1>

          <nav className="nav" aria-label="Main">
            <NavLink to="/" end>
              Dashboard
            </NavLink>

            <NavLink to="/expenses">Expenses</NavLink>

            <NavLink to="/categories">Categories</NavLink>
          </nav>

          <div className="user">
            <span className="hint user-email">{email}</span>

            <button type="button" className="link-button" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
