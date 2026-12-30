import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, dashboardPathForRole, formatLabel } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import StatusTimeline from '../components/StatusTimeline.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { buildHashChain, computeBlindToken, verifyHashChain } from '../utils/researchAlgorithms.js';

export default function DonationDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [note, setNote] = useState('');
  const [inspectCounts, setInspectCounts] = useState({});
  const [programName, setProgramName] = useState('');
  const [distDate, setDistDate] = useState(new Date().toISOString().slice(0, 10));
  const [distCounts, setDistCounts] = useState({});
  const [reportReason, setReportReason] = useState('');
  const [ledgerInfo, setLedgerInfo] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest(`/api/donations/${id}`);
      setData(res);
      if (Array.isArray(res.history) && res.history.length > 0) {
        const chain = await buildHashChain(res.history, res.donation?.id || id);
        const check = await verifyHashChain(chain);
        const tok = await computeBlindToken({
          donationId: res.donation?.id || id,
          organizationName: res.donation?.organization_name || '',
          createdAt: res.donation?.created_at || '',
        });
        setLedgerInfo({ chain, check, tok });
      } else {
        setLedgerInfo(null);
      }
      const nextInspect = {};
      const nextDist = {};
      for (const it of res.items || []) {
        nextInspect[it.id] = {
          acceptedQty: it.accepted_qty || it.listed_qty,
          rejectedQty: it.rejected_qty || 0,
        };
        nextDist[it.id] = Math.max(0, (it.accepted_qty || 0) - (it.distributed_qty || 0));
      }
      setInspectCounts(nextInspect);
      setDistCounts(nextDist);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function runAction(path, body = {}) {
    setError('');
    setActionMsg('');
    try {
      await apiRequest(path, { method: 'POST', body });
      setNote('');
      setActionMsg('Status updated.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleInspect(e) {
    e.preventDefault();
    const items = (data.items || []).map((it) => ({
      itemId: it.id,
      acceptedQty: Number(inspectCounts[it.id]?.acceptedQty || 0),
      rejectedQty: Number(inspectCounts[it.id]?.rejectedQty || 0),
    }));
    await runAction(`/api/donations/${id}/inspect`, { note, items });
  }

  async function handleDistribute(e) {
    e.preventDefault();
    const items = (data.items || [])
      .map((it) => ({
        itemId: it.id,
        quantity: Number(distCounts[it.id] || 0),
      }))
      .filter((entry) => entry.quantity > 0);
    await runAction(`/api/donations/${id}/distribute`, {
      programName,
      distributionDate: distDate,
      notes: note,
      items,
    });
    setProgramName('');
  }

  if (loading) {
    return <div className="container py-5 text-center text-muted">Loading donation…</div>;
  }

  if (!data) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger">{error || 'Donation not found.'}</div>
        <Link className="btn btn-rw-outline" to={dashboardPathForRole(user?.role)}>
          Back to dashboard
        </Link>
      </div>
    );
  }

  const { donation, items, photos, history, allowedNextStatuses } = data;

  return (
    <div className="container py-4">
      <div className="mb-3">
        <Link className="small text-decoration-none text-muted" to={dashboardPathForRole(user?.role)}>
          ← Back to dashboard
        </Link>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-4">
        <div>
          <h1 className="h2 mb-1">{donation.title}</h1>
          <div className="text-muted small">
            Donation #{donation.id} · {formatLabel(donation.delivery_method)} · Linked to{' '}
            <strong>{donation.organization_name}</strong>
          </div>
        </div>
        <StatusBadge status={donation.status} />
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {actionMsg && <div className="alert alert-success py-2 small">{actionMsg}</div>}

      <div className="row g-4">
        <div className="col-lg-8 d-grid gap-4">
          <div className="rw-card p-4">
            <h2 className="h5 mb-3">Items in this bundle</h2>
            <div className="table-responsive">
              <table className="table align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Category</th>
                    <th>Size / Age</th>
                    <th>Condition</th>
                    <th>Listed</th>
                    <th>Accepted</th>
                    <th>Rejected</th>
                    <th>Distributed</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id}>
                      <td className="fw-semibold">{formatLabel(it.category)}</td>
                      <td className="small">
                        {it.size} · {formatLabel(it.age_group)}
                      </td>
                      <td className="small">{formatLabel(it.condition)}</td>
                      <td>{it.listed_qty}</td>
                      <td className="text-success fw-semibold">{it.accepted_qty}</td>
                      <td className="text-danger">{it.rejected_qty}</td>
                      <td className="fw-semibold">{it.distributed_qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {photos.length > 0 && (
            <div className="rw-card p-4">
              <h2 className="h5 mb-3">Uploaded photos</h2>
              <div className="row g-2">
                {photos.map((p) => (
                  <div className="col-6 col-md-4" key={p.id}>
                    <img
                      src={p.url}
                      alt={p.file_name}
                      className="img-fluid rounded border"
                      style={{ width: '100%', height: 160, objectFit: 'cover' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Role-based Workflow Action Panels */}
          {user?.role === 'organization' && allowedNextStatuses.length > 0 && (
            <div className="rw-card p-4">
              <h2 className="h5 mb-3">Organization actions</h2>

              {allowedNextStatuses.includes('accepted') && (
                <div className="d-grid gap-2 mb-3">
                  <input
                    className="form-control"
                    placeholder="Optional note for donor (e.g., drop-off timing)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-rw"
                      onClick={() => runAction(`/api/donations/${id}/accept`, { note })}
                    >
                      Accept donation
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-danger"
                      onClick={() => runAction(`/api/donations/${id}/decline`, { note })}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {allowedNextStatuses.includes('received') && (
                <div className="d-grid gap-2">
                  <input
                    className="form-control"
                    placeholder="Optional receipt note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-rw"
                    onClick={() => runAction(`/api/donations/${id}/receive`, { note })}
                  >
                    Mark received at collection point
                  </button>
                </div>
              )}

              {allowedNextStatuses.includes('inspected') && (
                <form onSubmit={handleInspect} className="d-grid gap-3">
                  <p className="small text-muted mb-0">
                    Record accepted and rejected counts per item (accepted + rejected must not exceed listed).
                  </p>
                  {items.map((it) => (
                    <div className="row g-2 align-items-center" key={it.id}>
                      <div className="col-md-5 small fw-semibold">
                        {formatLabel(it.category)} ({it.size}) — Listed: {it.listed_qty}
                      </div>
                      <div className="col-6 col-md-3">
                        <label className="small text-muted">Accepted</label>
                        <input
                          type="number"
                          min={0}
                          max={it.listed_qty}
                          className="form-control form-control-sm"
                          value={inspectCounts[it.id]?.acceptedQty ?? 0}
                          onChange={(e) =>
                            setInspectCounts((prev) => ({
                              ...prev,
                              [it.id]: { ...prev[it.id], acceptedQty: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="col-6 col-md-3">
                        <label className="small text-muted">Rejected</label>
                        <input
                          type="number"
                          min={0}
                          max={it.listed_qty}
                          className="form-control form-control-sm"
                          value={inspectCounts[it.id]?.rejectedQty ?? 0}
                          onChange={(e) =>
                            setInspectCounts((prev) => ({
                              ...prev,
                              [it.id]: { ...prev[it.id], rejectedQty: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <input
                    className="form-control"
                    placeholder="Inspection note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <button type="submit" className="btn btn-rw">
                    Save inspection
                  </button>
                </form>
              )}

              {allowedNextStatuses.includes('sorted') && (
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-rw"
                    onClick={() => runAction(`/api/donations/${id}/sort`, { note })}
                  >
                    Sort into inventory
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-danger"
                    onClick={() => runAction(`/api/donations/${id}/unsuitable`, { note })}
                  >
                    Mark unsuitable items
                  </button>
                </div>
              )}

              {allowedNextStatuses.includes('distributed') && (
                <form onSubmit={handleDistribute} className="d-grid gap-3">
                  <p className="small text-muted mb-0">
                    Record counts, date, and program only — never enter recipient names or photos.
                  </p>
                  <div className="row g-2">
                    <div className="col-md-7">
                      <label className="form-label small fw-semibold">Distribution program</label>
                      <input
                        className="form-control"
                        required
                        placeholder="e.g., Monsoon Relief Drive"
                        value={programName}
                        onChange={(e) => setProgramName(e.target.value)}
                      />
                    </div>
                    <div className="col-md-5">
                      <label className="form-label small fw-semibold">Date</label>
                      <input
                        type="date"
                        className="form-control"
                        required
                        value={distDate}
                        onChange={(e) => setDistDate(e.target.value)}
                      />
                    </div>
                  </div>
                  {items.map((it) => {
                    const remaining = Math.max(0, it.accepted_qty - it.distributed_qty);
                    if (remaining === 0) return null;
                    return (
                      <div className="row g-2 align-items-center" key={it.id}>
                        <div className="col-8 small fw-semibold">
                          {formatLabel(it.category)} ({it.size}) — Available: {remaining}
                        </div>
                        <div className="col-4">
                          <input
                            type="number"
                            min={0}
                            max={remaining}
                            className="form-control form-control-sm"
                            value={distCounts[it.id] ?? 0}
                            onChange={(e) =>
                              setDistCounts((prev) => ({ ...prev, [it.id]: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                  <button type="submit" className="btn btn-rw">
                    Record distribution
                  </button>
                </form>
              )}
            </div>
          )}

          {user?.role === 'donor' && allowedNextStatuses.includes('cancelled') && (
            <div className="rw-card p-4">
              <h2 className="h6 mb-2">Need to cancel?</h2>
              <button
                type="button"
                className="btn btn-outline-danger btn-sm"
                onClick={() => runAction(`/api/donations/${id}/cancel`, { note: 'Cancelled by donor.' })}
              >
                Cancel this donation
              </button>
            </div>
          )}

        </div>

        <div className="col-lg-4 d-grid gap-4 align-content-start">
          <div className="rw-card p-4">
            <h2 className="h5 mb-3">Logistics</h2>
            <div className="small d-grid gap-2">
              <div>
                <div className="text-muted">Need</div>
                <div className="fw-semibold">{donation.need_title || '—'}</div>
              </div>
              <div>
                <div className="text-muted">Collection point</div>
                <div className="fw-semibold">{donation.point_name || '—'}</div>
                <div>{donation.point_address}</div>
                <div className="text-muted">{donation.point_hours}</div>
              </div>
              {donation.pickup_address && (
                <div>
                  <div className="text-muted">Pickup address</div>
                  <div className="fw-semibold">{donation.pickup_address}</div>
                  {donation.donor_phone && <div className="text-muted">Phone: {donation.donor_phone}</div>}
                </div>
              )}
              {donation.notes && (
                <div>
                  <div className="text-muted">Notes</div>
                  <div>{donation.notes}</div>
                </div>
              )}
            </div>
          </div>

          <div className="rw-card p-4">
            <h2 className="h5 mb-2">Status timeline</h2>
            <StatusTimeline history={history} />
          </div>

          {ledgerInfo && (
            <div className="rw-card p-3">
              <div className="small fw-semibold mb-1">Tamper-Evident Audit Ledger</div>
              <div className={`small px-2 py-1 rounded mb-2 ${ledgerInfo.check.valid ? 'rw-ledger-ok' : 'rw-ledger-bad'}`}>
                {ledgerInfo.check.valid
                  ? `✓ ${ledgerInfo.chain.length} SHA-256 blocks verified`
                  : `✕ Broken at block #${ledgerInfo.check.brokenAt}`}
              </div>
              <div className="small text-muted mb-1">Blinded receipt token (no PII):</div>
              <div className="mb-1">
                <span className="badge text-bg-dark">{ledgerInfo.tok.shortToken}</span>
              </div>
              <code className="rw-hash-code d-inline-block">
                Head: {ledgerInfo.check.headHash?.slice(0, 16)}…
              </code>
            </div>
          )}

          {!donation.is_reported && (
            <div className="rw-card p-3">
              <div className="small fw-semibold mb-2">Report an issue</div>
              <input
                className="form-control form-control-sm mb-2"
                placeholder="Reason for admin review"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary w-100"
                disabled={reportReason.trim().length < 5}
                onClick={() => runAction(`/api/donations/${id}/report`, { reason: reportReason })}
              >
                Report listing
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
