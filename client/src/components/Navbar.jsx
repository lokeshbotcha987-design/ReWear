import { Link, NavLink, useNavigate } from 'react-router-dom';
import { dashboardPathForRole, formatLabel } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import NotificationsBell from './NotificationsBell.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <nav className="navbar navbar-expand-lg rw-navbar sticky-top">
      <div className="container">
        <Link className="navbar-brand rw-brand fs-4" to="/">
          ReWear Connect
        </Link>
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#rwNav"
          aria-controls="rwNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="rwNav">
          <ul className="navbar-nav me-auto mb-2 mb-lg-0">
            <li className="nav-item">
              <NavLink className="nav-link" to="/map">
                Collection Map
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink className="nav-link" to="/rules">
                Acceptance Rules
              </NavLink>
            </li>
            {user && (
              <li className="nav-item">
                <NavLink className="nav-link fw-semibold" to={dashboardPathForRole(user.role)}>
                  Dashboard
                </NavLink>
              </li>
            )}
            {user?.role === 'donor' && (
              <li className="nav-item">
                <NavLink className="nav-link" to="/donate">
                  Donate Clothes
                </NavLink>
              </li>
            )}
          </ul>

          <div className="d-flex align-items-center gap-2">
            {user ? (
              <>
                <NotificationsBell />
                <span className="badge rw-soft-pill px-2 py-2 d-none d-sm-inline">
                  {user.name} · {formatLabel(user.role)}
                </span>
                <button type="button" className="btn btn-sm btn-outline-danger" onClick={handleLogout}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link className="btn btn-sm btn-rw-outline" to="/login">
                  Log in
                </Link>
                <Link className="btn btn-sm btn-rw" to="/register">
                  Join ReWear
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
