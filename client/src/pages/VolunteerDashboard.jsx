import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

export default function VolunteerDashboard() {
  const [profile, setProfile] = useState(null);
  const [available, setAvailable] = useState([]);
  const [mine, setMine] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const pRes = await apiRequest('/api/pickups/profile');
      setProfile(pRes.profile);
      if (pRes.profile?.approval_status === 'approved') {
        const [aRes, mRes] = await Promise.all([
          apiRequest('/api/pickups/available'),
          apiRequest('/api/pickups/mine'),
        ]);
        setAvailable(aRes.pickups || []);
        setMine(mRes.pickups || []);
      }
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function assignPickup(donationId) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/pickups/${donationId}/assign`, { method: 'POST', body: {} });
      setNotice('Pickup assigned! The donor pickup address is now visible below.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function markCollected(donationId) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/pickups/${donationId}/collect`, {
        method: 'POST',
        body: { note: 'Collected from donor.' },
      });
      setNotice('Marked collected! Please deliver to the collection point.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  const isApproved = profile?.approval_status === 'approved';

  return (
    <div className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h1 className="h2 mb-1">Volunteer Dashboard</h1>
          <p className="text-muted small mb-0">
            Pickup addresses remain hidden until you accept a pickup assignment.
          </p>
        </div>
        {profile && <StatusBadge status={profile.approval_status} />}
      </div>

      {!isApproved && profile && (
        <div className="alert alert-warning mb-4">
          <strong>Awaiting approval.</strong> An admin approves volunteers manually for donor safety before pickups are visible.
        </div>
      )}

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}

      {isApproved && (
        <div className="row g-4">
          <div className="col-lg-6">
            <div className="rw-card p-3 h-100">
              <h2 className="h5 mb-3">Available pickups ({available.length})</h2>
              {available.length === 0 ? (
                <p className="text-muted small mb-0">No pickup requests waiting right now.</p>
              ) : (
                <div className="d-grid gap-3">
                  {available.map((p) => (
                    <div className="border rounded-3 p-3" key={p.id}>
                      <div className="fw-semibold">{p.title}</div>
                      <div className="small text-muted">
                        Deliver to: {p.organization_name} ({p.point_name})
                      </div>
                      <div className="small text-muted mb-2">{p.total_items} items · Address hidden until assigned</div>
                      <button type="button" className="btn btn-sm btn-rw" onClick={() => assignPickup(p.id)}>
                        Accept pickup
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-6">
            <div className="rw-card p-3 h-100">
              <h2 className="h5 mb-3">My assigned pickups ({mine.length})</h2>
              {mine.length === 0 ? (
                <p className="text-muted small mb-0">You have no assigned pickups yet.</p>
              ) : (
                <div className="d-grid gap-3">
                  {mine.map((p) => (
                    <div className="border rounded-3 p-3" key={p.id}>
                      <div className="d-flex justify-content-between align-items-start">
                        <div className="fw-semibold">{p.title}</div>
                        <StatusBadge status={p.status} />
                      </div>
                      <div className="small mt-2">
                        <strong>Pickup address:</strong> {p.pickup_address}
                      </div>
                      <div className="small text-muted">
                        Donor: {p.donor_name} {p.donor_phone ? `· ${p.donor_phone}` : ''}
                      </div>
                      <div className="small text-muted mb-2">
                        Drop off at: {p.organization_name} — {p.dropoff_address}
                      </div>
                      <div className="d-flex gap-2">
                        {p.status === 'accepted' && (
                          <button type="button" className="btn btn-sm btn-rw" onClick={() => markCollected(p.id)}>
                            Mark collected
                          </button>
                        )}
                        <Link className="btn btn-sm btn-rw-outline" to={`/donations/${p.id}`}>
                          Details
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
