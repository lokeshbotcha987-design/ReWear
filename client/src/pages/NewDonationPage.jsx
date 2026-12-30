import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AGE_GROUP_OPTIONS,
  apiRequest,
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  formatLabel,
  GENDER_OPTIONS,
  SEASON_OPTIONS,
  SIZE_OPTIONS,
} from '../api.js';
import LocationPicker from '../components/LocationPicker.jsx';
import {
  classifyReuseRecommendation,
  inspectPhotoQuality,
  rankCandidatesTopsis,
} from '../utils/researchAlgorithms.js';

const emptyItem = () => ({
  category: 'shirt',
  size: 'M',
  ageGroup: 'adult',
  gender: 'unisex',
  season: 'all',
  condition: 'good',
  listedQty: 5,
  notes: '',
});

export default function NewDonationPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([emptyItem()]);
  const [photos, setPhotos] = useState([]);
  const [coords, setCoords] = useState({ latitude: 13.0927, longitude: 80.2707 });
  const [matches, setMatches] = useState([]);
  const [allOpenNeeds, setAllOpenNeeds] = useState([]);
  const [selectedNeedId, setSelectedNeedId] = useState('');
  const deliveryMethod = 'drop_off';
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [hasSearchedMatches, setHasSearchedMatches] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [error, setError] = useState('');
  const [rankMode, setRankMode] = useState('weighted');
  const [photoChecks, setPhotoChecks] = useState([]);

  const displayedMatches = useMemo(() => {
    if (rankMode !== 'topsis' || matches.length === 0) return matches;
    const candidates = matches.map((m) => ({
      ...m,
      size: m.breakdown.size,
      distance: m.breakdown.distance,
      quantity: m.breakdown.quantity,
      waiting_time: m.breakdown.waiting_time,
    }));
    return rankCandidatesTopsis(candidates);
  }, [matches, rankMode]);

  useEffect(() => {
    apiRequest('/api/needs?status=open')
      .then((d) => setAllOpenNeeds(d.needs || []))
      .catch(() => {});
  }, []);

  function updateItem(index, field, value) {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)));
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()]);
  }

  function removeItem(index) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }

  async function findMatches() {
    setError('');
    setMatchingBusy(true);
    setHasSearchedMatches(true);
    try {
      const data = await apiRequest('/api/donations/match', {
        method: 'POST',
        body: {
          latitude: coords.latitude,
          longitude: coords.longitude,
          items: items.map((it) => ({ ...it, listedQty: Number(it.listedQty) })),
        },
      });
      setMatches(data.matches || []);
      if (data.matches?.length > 0) {
        setSelectedNeedId(String(data.matches[0].need_id));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setMatchingBusy(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!selectedNeedId) {
      setError('Please run Find Matches and select an organization need.');
      return;
    }

    setSubmitBusy(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('notes', notes);
      formData.append('needId', selectedNeedId);
      formData.append('deliveryMethod', deliveryMethod);
      formData.append('donorLatitude', String(coords.latitude));
      formData.append('donorLongitude', String(coords.longitude));
      formData.append(
        'items',
        JSON.stringify(items.map((it) => ({ ...it, listedQty: Number(it.listedQty) })))
      );
      for (const file of photos) {
        formData.append('photos', file);
      }

      const data = await apiRequest('/api/donations', {
        method: 'POST',
        body: formData,
      });
      navigate(`/donations/${data.donation.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitBusy(false);
    }
  }

  return (
    <div className="container py-4" style={{ maxWidth: 920 }}>
      <h1 className="h2 mb-1">Offer a Clothing Donation</h1>
      <p className="text-muted small mb-3">
        List one or more clothing types, find the top-scoring nearby needs, and drop off at the verified collection point.
      </p>

      <div className="alert alert-success border-0 bg-success-subtle text-dark small mb-4">
        <strong>Acceptance rules:</strong> Donate clean, freshly washed, wearable clothes with working zippers and buttons. Please photograph <strong>clothes only</strong> — do not include people in uploaded photos.{' '}
        <Link to="/rules" className="fw-semibold text-success-emphasis">
          Read full rules
        </Link>
      </div>

      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <form onSubmit={handleSubmit} className="d-grid gap-4">
        <div className="rw-card p-4">
          <h2 className="h5 mb-3">1. Bundle details</h2>
          <div className="row g-3">
            <div className="col-md-6">
              <label htmlFor="donation-title" className="form-label small fw-semibold">Donation title</label>
              <input
                id="donation-title"
                className="form-control"
                required
                placeholder="e.g., Clean adult cotton shirts & sarees"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="col-md-6">
              <label htmlFor="donation-photos" className="form-label small fw-semibold">Photos of clothes only (optional, max 5, JPEG/PNG/WebP ≤ 5 MB)</label>
              <input
                id="donation-photos"
                type="file"
                className="form-control"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []).slice(0, 5);
                  setPhotos(files);
                  const reports = await Promise.all(files.map(inspectPhotoQuality));
                  setPhotoChecks(reports);
                }}
              />
              {photoChecks.length > 0 && (
                <div className="d-grid gap-1 mt-1">
                  {photoChecks.map((pc, i) => (
                    <div
                      key={`${pc.name}-${i}`}
                      className={`small ${pc.ok ? 'text-success' : 'text-warning-emphasis'}`}
                    >
                      {pc.ok ? '✓' : '⚠'} {pc.name}: {pc.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="col-12">
              <label htmlFor="donation-notes" className="form-label small fw-semibold">Notes (optional)</label>
              <textarea
                id="donation-notes"
                className="form-control"
                rows={2}
                placeholder="Any packing or timing notes for the organization"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="rw-card p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h2 className="h5 mb-0">2. Clothing items ({items.length})</h2>
            <button type="button" className="btn btn-sm btn-rw-outline" onClick={addItem}>
              + Add another item type
            </button>
          </div>

          <div className="d-grid gap-3">
            {items.map((item, idx) => (
              <div className="border rounded-3 p-3 bg-light" key={idx}>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="small fw-semibold">Item group #{idx + 1}</span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-danger p-0 text-decoration-none"
                      onClick={() => removeItem(idx)}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="row g-2">
                  <div className="col-6 col-md-3">
                    <label className="form-label small mb-1">Category</label>
                    <select className="form-select form-select-sm" value={item.category} onChange={(e) => updateItem(idx, 'category', e.target.value)}>
                      {CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="col-6 col-md-2">
                    <label className="form-label small mb-1">Size</label>
                    <select className="form-select form-select-sm" value={item.size} onChange={(e) => updateItem(idx, 'size', e.target.value)}>
                      {SIZE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="col-6 col-md-2">
                    <label className="form-label small mb-1">Age group</label>
                    <select className="form-select form-select-sm" value={item.ageGroup} onChange={(e) => updateItem(idx, 'ageGroup', e.target.value)}>
                      {AGE_GROUP_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="col-6 col-md-2">
                    <label className="form-label small mb-1">Condition</label>
                    <select className="form-select form-select-sm" value={item.condition} onChange={(e) => updateItem(idx, 'condition', e.target.value)}>
                      {CONDITION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="col-4 col-md-1">
                    <label className="form-label small mb-1">Qty</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      className="form-control form-control-sm"
                      value={item.listedQty}
                      onChange={(e) => updateItem(idx, 'listedQty', e.target.value)}
                    />
                  </div>
                  <div className="col-4 col-md-1">
                    <label className="form-label small mb-1">Gender</label>
                    <select className="form-select form-select-sm" value={item.gender} onChange={(e) => updateItem(idx, 'gender', e.target.value)}>
                      {GENDER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="col-4 col-md-1">
                    <label className="form-label small mb-1">Season</label>
                    <select className="form-select form-select-sm" value={item.season} onChange={(e) => updateItem(idx, 'season', e.target.value)}>
                      {SEASON_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
                {(() => {
                  const rec = classifyReuseRecommendation({
                    category: item.category,
                    condition: item.condition,
                    ageGroup: item.ageGroup,
                    isClean: true,
                    damage: 'none',
                  });
                  return (
                    <div className="small mt-2 d-flex flex-wrap align-items-center gap-2">
                      <span className={`badge rounded-pill px-2 py-1 ${rec.badgeClass}`}>{rec.label}</span>
                      <span className="text-muted">Suggested: {rec.destination}</span>
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>
        </div>

        <div className="rw-card p-4">
          <h2 className="h5 mb-2">3. Your approximate pin &amp; ranked matches</h2>
          <p className="text-muted small mb-3">
            Drop a pin to score verified needs within 25 km (Size 30 · Distance 30 · Quantity 25 · Waiting time 15).
          </p>
          <LocationPicker latitude={coords.latitude} longitude={coords.longitude} onChange={setCoords} />

          <div className="mt-3 d-flex flex-wrap align-items-center gap-2">
            <button type="button" className="btn btn-rw-outline rw-touch-btn" onClick={findMatches} disabled={matchingBusy}>
              {matchingBusy ? 'Scoring needs…' : 'Find best matches'}
            </button>
            <div className="btn-group btn-group-sm" role="group" aria-label="Ranking algorithm">
              <button
                type="button"
                className={`btn ${rankMode === 'weighted' ? 'btn-rw' : 'btn-outline-secondary'}`}
                onClick={() => setRankMode('weighted')}
              >
                100-pt Weighted
              </button>
              <button
                type="button"
                className={`btn ${rankMode === 'topsis' ? 'btn-rw' : 'btn-outline-secondary'}`}
                onClick={() => setRankMode('topsis')}
              >
                TOPSIS (C*)
              </button>
            </div>
          </div>

          <div aria-live="polite" className="visually-hidden">
            {hasSearchedMatches && !matchingBusy
              ? `${matches.length} matching organization need${matches.length === 1 ? '' : 's'} found.`
              : ''}
          </div>

          {hasSearchedMatches && (
            <div className="mt-3">
              {matches.length === 0 ? (
                <div className="alert alert-warning small">
                  No verified needs scored ≥ 50 within 25 km for these items. You can still pick an open need below.
                </div>
              ) : (
                <div className="row g-3">
                  {displayedMatches.map((m) => {
                    const active = String(m.need_id) === String(selectedNeedId);
                    return (
                      <div className="col-md-4" key={m.need_id}>
                        <button
                          type="button"
                          aria-pressed={active}
                          className={`rw-match-card h-100 ${active ? 'rw-match-card-active' : ''}`}
                          onClick={() => setSelectedNeedId(String(m.need_id))}
                        >
                          <div className="d-flex justify-content-between align-items-center mb-1">
                            <span className="badge text-bg-success fs-6">
                              {rankMode === 'topsis' && m.topsis
                                ? `C* ${m.topsis.closeness.toFixed(3)}`
                                : `${m.score}/100`}
                            </span>
                            <span className="small text-muted">{m.distance_km} km</span>
                          </div>
                          <div className="fw-semibold">{m.organization_name}</div>
                          <div className="small text-muted mb-2">{m.need_title}</div>
                          <div className="small text-muted">
                            Size {m.breakdown.size} · Dist {m.breakdown.distance} · Qty {m.breakdown.quantity} · Wait {m.breakdown.waiting_time}
                          </div>
                          <div className="small mt-2 fw-semibold text-success">
                            {active ? 'Selected match' : 'Select this match'}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="mt-3">
            <label className="form-label small fw-semibold">Selected organization need</label>
            <select
              className="form-select"
              required
              value={selectedNeedId}
              onChange={(e) => setSelectedNeedId(e.target.value)}
            >
              <option value="">Choose a verified organization need…</option>
              {allOpenNeeds.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.organization_name} — {n.title} ({formatLabel(n.category)}, {n.remaining_qty} left)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rw-card p-4">
          <h2 className="h5 mb-2">4. Delivery method</h2>
          <p className="small text-muted mb-0">
            <strong>Drop off at the verified collection point</strong> once the organization accepts your donation.
          </p>
        </div>

        <div className="d-flex justify-content-end gap-2">
          <Link className="btn btn-outline-secondary" to="/donor">
            Cancel
          </Link>
          <button type="submit" className="btn btn-rw btn-lg" disabled={submitBusy}>
            {submitBusy ? 'Submitting…' : 'Submit donation'}
          </button>
        </div>
      </form>
    </div>
  );
}
