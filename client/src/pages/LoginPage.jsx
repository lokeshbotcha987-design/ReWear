import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { dashboardPathForRole } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(email, password);
      navigate(dashboardPathForRole(user.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container py-5" style={{ maxWidth: 460 }}>
      <div className="rw-card p-4">
        <h1 className="h3 mb-1">Welcome back</h1>
        <p className="text-muted small mb-4">Sign in to your ReWear Connect account.</p>

        {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}

        <form onSubmit={handleSubmit} className="d-grid gap-3">
          <div>
            <label htmlFor="login-email" className="form-label small fw-semibold">Email address</label>
            <input
              id="login-email"
              type="email"
              className="form-control"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="form-label small fw-semibold">Password</label>
            <input
              id="login-password"
              type="password"
              className="form-control"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-rw rw-touch-btn" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <hr className="my-4" />
        <p className="small text-muted mb-2 text-center">
          New here? <Link to="/register">Create an account</Link>
        </p>
        <p className="small text-muted mb-0 text-center">
          Admin? Sign in above to open the <Link to="/admin">Organization Approval Page</Link>.
        </p>
      </div>
    </div>
  );
}
