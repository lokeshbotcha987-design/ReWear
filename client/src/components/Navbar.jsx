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
    <nav className="navbar navbar-expand-lg rw-navbar sticky-top" aria-label="Main navigation">
      <div className="container">
        <Link className="navbar-brand rw-brand fs-4" to="/">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="8" fill="#1F5A45" />
            <path
              d="M9.5 9.5L14 7L18.5 9.5L21 12L18.5 14L17 13V20.5H11V13L9.5 14L7 12L9.5 9.5Z"
              stroke="#FFFFFF"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
          <span>ReWear Connect</span>
        </Link>
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#rwNav"
          aria-controls="rwNav"
          aria-expanded="false"
          aria-label="Toggle navigation menu"
        >
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="rwNav">
          <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-1 ms-lg-3">
            <li className="nav-item">
              <NavLink className="nav-link rw-nav-link" to="/rules">
                Acceptance Rules
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink className="nav-link rw-nav-link" to="/research">
                Research Lab
              </NavLink>
            </li>
            {user && (
              <li className="nav-item">
                <NavLink className="nav-link rw-nav-link" to={dashboardPathForRole(user.role)}>
                  {user.role === 'admin' ? 'Admin Approvals' : 'Dashboard'}
                </NavLink>
              </li>
            )}
            {user?.role === 'donor' && (
              <li className="nav-item">
                <NavLink className="nav-link rw-nav-link" to="/donate">
                  Donate Clothes
                </NavLink>
              </li>
            )}
          </ul>

          <div className="d-flex align-items-center gap-2">
            {user ? (
              <>
                <NotificationsBell />
                <span className="badge rw-soft-pill px-3 py-2 d-none d-md-inline-flex">
                  {user.name} · {formatLabel(user.role)}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger rw-touch-btn px-3"
                  onClick={handleLogout}
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link className="btn btn-sm btn-rw-outline rw-touch-btn d-inline-flex align-items-center px-3" to="/login">
                  Log in
                </Link>
                <Link className="btn btn-sm btn-rw rw-touch-btn d-inline-flex align-items-center px-3" to="/register">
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
