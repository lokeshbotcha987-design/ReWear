import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CONDITION_OPTIONS, dashboardPathForRole } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('donor');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState('orphanage');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [description, setDescription] = useState('');
  const [acceptedConditions, setAcceptedConditions] = useState(['new', 'like_new', 'good']);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function toggleCondition(value) {
    setAcceptedConditions((prev) =>
      prev.includes(value) ? prev.filter((c) => c !== value) : [...prev, value]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        role,
        name,
        email,
        phone,
        password,
        ...(role === 'organization'
          ? {
              organizationName,
              organizationType,
              registrationNumber,
              description,
              acceptedConditions: acceptedConditions.length > 0 ? acceptedConditions : ['good'],
            }
          : {}),
      };
      const user = await register(payload);
      navigate(dashboardPathForRole(user.role));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container py-4 py-md-5" style={{ maxWidth: 560 }}>
      <div className="rw-card p-4">
        <h1 className="h3 mb-1">Create an account</h1>
        <p className="text-muted small mb-4">Join as a donor or organization.</p>

        {error && <div className="alert alert-danger py-2 small">{error}</div>}

        <form onSubmit={handleSubmit} className="d-grid gap-3">
          <div>
            <label className="form-label small fw-semibold">I am joining as</label>
            <div className="btn-group w-100" role="group">
              {[
                { id: 'donor', label: 'Donor' },
                { id: 'organization', label: 'Organization' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`btn ${role === opt.id ? 'btn-rw' : 'btn-outline-secondary'}`}
                  onClick={() => setRole(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="row g-2">
            <div className="col-sm-6">
              <label className="form-label small fw-semibold">Full name</label>
              <input className="form-control" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="col-sm-6">
              <label className="form-label small fw-semibold">Phone (optional)</label>
              <input className="form-control" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="form-label small fw-semibold">Email address</label>
            <input type="email" className="form-control" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>

          <div>
            <label className="form-label small fw-semibold">Password (min 8 chars)</label>
            <input
              type="password"
              className="form-control"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {role === 'organization' && (
            <div className="border rounded-3 p-3 bg-light d-grid gap-2">
              <div className="small fw-semibold text-success">
                Organization verification details (reviewed by admin)
              </div>
              <input
                className="form-control"
                required
                placeholder="Organization / Home name"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
              />
              <select
                className="form-select"
                aria-label="Organization type"
                value={organizationType}
                onChange={(e) => setOrganizationType(e.target.value)}
              >
                <option value="orphanage">Orphanage</option>
                <option value="old_age_home">Old-Age Home</option>
                <option value="community_shelter">Community Shelter / NGO</option>
              </select>
              <input
                className="form-control"
                required
                placeholder="Registration number (e.g., TN/NGO/2026/123)"
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
              />
              <textarea
                className="form-control"
                rows={2}
                placeholder="Short description of who you serve"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div>
                <div className="small fw-semibold mb-1">Accepted conditions</div>
                <div className="d-flex flex-wrap gap-2">
                  {CONDITION_OPTIONS.map((c) => (
                    <label key={c.value} className="form-check-label small d-flex align-items-center gap-1">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={acceptedConditions.includes(c.value)}
                        onChange={() => toggleCondition(c.value)}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-rw rw-touch-btn" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <hr className="my-4" />
        <p className="small text-muted mb-0 text-center">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}
