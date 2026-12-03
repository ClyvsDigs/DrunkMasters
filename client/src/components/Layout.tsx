import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate("/login", { replace: true });
  }

  const closeMenu = () => setMenuOpen(false);
  const navClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? " active" : ""}`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to={user ? "/account" : "/login"} className="brand" aria-label="Walang Takas ni Clyvs home" onClick={closeMenu}>
          <img src="/logo.webp" alt="12 Herbs logo" className="brand-logo" />
          <div className="brand-text">
            <span className="brand-eyebrow">12 Herbs</span>
            <span className="brand-name">Walang Takas ni Clyvs</span>
          </div>
        </Link>

        {user ? (
          <button
            className="menu-btn"
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        ) : (
          <Link to="/login" className="btn secondary btn-sm">
            Sign in
          </Link>
        )}

        {user && (
          <nav id="main-nav" className={`nav ${menuOpen ? "nav-open" : ""}`}>
            <div className="nav-user-mobile">
              <span className="small muted">Signed in as</span>
              <div style={{ fontWeight: 600 }}>{user.displayName || user.email}</div>
              <div className="small muted">{user.email}</div>
            </div>
            <NavLink to="/account" className={navClass} onClick={closeMenu}>Account</NavLink>
            <NavLink to="/sessions" className={navClass} onClick={closeMenu}>Sessions</NavLink>
            <NavLink to="/participants" className={navClass} onClick={closeMenu}>Participants</NavLink>
            <NavLink to="/reports" className={navClass} onClick={closeMenu}>Reports</NavLink>
            <NavLink to="/settings" className={navClass} onClick={closeMenu}>Settings</NavLink>
            <span className="user-chip" title={user.email}>{user.displayName || user.email}</span>
            <button className="btn secondary btn-sm nav-logout" onClick={handleLogout}>
              Log out
            </button>
          </nav>
        )}
      </header>
      {menuOpen && user && <button className="nav-backdrop" aria-label="Close menu" onClick={closeMenu} />}
      <main className="container">
        <Outlet />
      </main>
      <footer className="footer">
        <span>© {new Date().getFullYear()} Walang Takas ni Clyvs</span>
        <span className="muted"> Management System Created by: Clyvs Digs</span>
      </footer>
    </div>
  );
}
