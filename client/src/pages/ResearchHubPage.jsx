import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AGE_GROUP_OPTIONS, apiRequest, CATEGORY_OPTIONS, CONDITION_OPTIONS, formatLabel } from '../api.js';
import {
  buildHashChain,
  classifyReuseRecommendation,
  computeBlindToken,
  estimateCircularImpact,
  inspectPhotoQuality,
  rankCandidatesTopsis,
  verifyHashChain,
} from '../utils/researchAlgorithms.js';

const DEMO_HISTORY = [
  {
    donation_id: 101,
    from_status: null,
    to_status: 'listed',
    changed_by_role: 'donor',
    changed_at: '2026-12-28T09:15:00Z',
    note: 'Offered 12 clean cotton shirts & kids tees',
  },
  {
    donation_id: 101,
    from_status: 'listed',
    to_status: 'accepted',
    changed_by_role: 'organization',
    changed_at: '2026-12-28T11:30:00Z',
    note: 'Accepted for orphanage weekend sorting',
  },
  {
    donation_id: 101,
    from_status: 'accepted',
    to_status: 'received',
    changed_by_role: 'organization',
    changed_at: '2026-12-29T10:05:00Z',
    note: 'Dropped off at verified collection point',
  },
  {
    donation_id: 101,
    from_status: 'received',
    to_status: 'distributed',
    changed_by_role: 'organization',
    changed_at: '2026-12-29T16:40:00Z',
    note: '12 garments distributed (counts only, no PII)',
  },
];

function daysSince(dateStr) {
  if (!dateStr) return 5;
  const diff = (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.min(30, Math.round(diff * 10) / 10));
}

export default function ResearchHubPage() {
  const [impact, setImpact] = useState(null);
  const [needs, setNeeds] = useState([]);

  // Paper 1 & 2 state: Hash chain + blind token
  const [chain, setChain] = useState([]);
  const [tampered, setTampered] = useState(false);
  const [verification, setVerification] = useState({ valid: true, brokenAt: -1 });
  const [blindToken, setBlindToken] = useState(null);
  const [tokenQuery, setTokenQuery] = useState('');

  // Paper 3 state: TOPSIS weights
  const [weights, setWeights] = useState({ size: 30, distance: 30, quantity: 25, waiting_time: 15 });

  // Paper 4 state: Reuse/Recycle advisor + canvas photo check
  const [advisor, setAdvisor] = useState({
    category: 'kids_wear',
    condition: 'good',
    damage: 'none',
    isClean: true,
    ageGroup: 'kids',
  });
  const [photoReport, setPhotoReport] = useState(null);

  useEffect(() => {
    apiRequest('/api/organizations/public/impact')
      .then((d) => setImpact(d.impact))
      .catch(() => {});
    apiRequest('/api/needs?status=open')
      .then((d) => setNeeds(d.needs || []))
      .catch(() => {});
  }, []);

  async function initLedger(shouldTamper = false) {
    const built = await buildHashChain(DEMO_HISTORY, 101);
    const working = shouldTamper
      ? built.map((b, i) => (i === 1 ? { ...b, note: 'ALTERED: 2 shirts silently removed' } : b))
      : built;
    setChain(working);
    setTampered(shouldTamper);
    const check = await verifyHashChain(working);
    setVerification(check);
    const tok = await computeBlindToken({
      donationId: 101,
      organizationName: "Little Stars Children's Orphanage",
      createdAt: '2026-12-28T09:15:00Z',
    });
    setBlindToken(tok);
  }

  useEffect(() => {
    initLedger(false);
  }, []);

  const circular = useMemo(
    () => estimateCircularImpact(impact?.items_distributed || impact?.items_accepted || impact?.items_listed || 0),
    [impact]
  );

  // Build deterministic TOPSIS decision matrix from live open needs
  const topsisRows = useMemo(() => {
    const source = needs.length > 0 ? needs.slice(0, 6) : [];
    const candidates = source.map((n, idx) => {
      const distProxy = Math.max(2, 24 - idx * 3.2);
      const days = daysSince(n.created_at);
      return {
        id: n.id,
        title: n.title,
        org: n.organization_name,
        category: n.category,
        remaining: n.remaining_qty ?? n.quantity_needed ?? 10,
        size: n.preferred_sizes?.includes('M') || n.preferred_sizes?.includes('FREE') ? 30 : 15,
        distance: Number(Math.max(0, 30 * (1 - distProxy / 25)).toFixed(1)),
        quantity: Number(Math.min(25, 25 * Math.min(1, 10 / Math.max(1, n.remaining_qty || 10))).toFixed(1)),
        waiting_time: Number(Math.min(15, 15 * (days / 30)).toFixed(1)),
      };
    });
    return rankCandidatesTopsis(candidates, weights);
  }, [needs, weights]);

  const recommendation = useMemo(() => classifyReuseRecommendation(advisor), [advisor]);

  async function handlePhotoCheck(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await inspectPhotoQuality(file);
    setPhotoReport(res);
  }

  const tokenMatches =
    blindToken &&
    tokenQuery.trim().length > 0 &&
    (blindToken.shortToken.toLowerCase().includes(tokenQuery.trim().toLowerCase()) ||
      blindToken.blindHash.toLowerCase().startsWith(tokenQuery.trim().toLowerCase()));

  return (
    <div className="container py-4">
      <div className="rw-cloth-banner mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <span className="badge bg-white text-dark rounded-pill px-3 py-1 mb-2 fw-semibold">
            Research-Enhanced Version
          </span>
          <h1 className="h2 mb-1 text-white">Research Features Lab</h1>
          <p className="mb-0 small" style={{ opacity: 0.92 }}>
            Live, working implementations inspired by your 5 IEEE &amp; Sustainability research papers — honestly labeled with no fake blockchain or fake AI claims.
          </p>
        </div>
        <Link className="btn btn-light btn-sm fw-semibold text-dark" to="/">
          ← Back to Home
        </Link>
      </div>

      {/* Paper 5: Circular Impact */}
      <section className="rw-card p-4 mb-4" aria-labelledby="paper5-heading">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <span className="badge rw-soft-pill px-2 py-1 mb-1">Xie et al., Sustainability 2021</span>
            <h2 id="paper5-heading" className="h4 mb-0">Circular Reuse &amp; Sustainability Impact</h2>
          </div>
          <span className="small text-muted">Conservative midpoint estimates (0.35 kg/garment)</span>
        </div>
        <div className="row g-3">
          <div className="col-6 col-md-3">
            <div className="border rounded-3 p-3 h-100 bg-light">
              <div className="rw-stat-value fs-3">{circular.garments}</div>
              <div className="small text-muted">Garments tracked</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="border rounded-3 p-3 h-100 bg-light">
              <div className="rw-stat-value fs-3">{circular.landfillKg} kg</div>
              <div className="small text-muted">Landfill waste avoided</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="border rounded-3 p-3 h-100 bg-light">
              <div className="rw-stat-value fs-3">{circular.co2SavedKg} kg</div>
              <div className="small text-muted">Est. CO₂e saved</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="border rounded-3 p-3 h-100 bg-light">
              <div className="rw-stat-value fs-3">{circular.waterSavedLiters.toLocaleString()} L</div>
              <div className="small text-muted">Est. water footprint saved</div>
            </div>
          </div>
        </div>
      </section>

      {/* Paper 1 & 2: SHA-256 Tamper-Evident Audit Ledger & Blinded Token */}
      <section className="rw-card p-4 mb-4" aria-labelledby="paper1-heading">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <div className="d-flex flex-wrap gap-1 mb-1">
              <span className="badge rw-soft-pill px-2 py-1">Wu &amp; Zhu, IEEE Access 2020</span>
              <span className="badge rw-pill-old-age px-2 py-1">He et al., IEEE TCE 2024</span>
            </div>
            <h2 id="paper1-heading" className="h4 mb-0">Tamper-Evident SHA-256 Audit Ledger &amp; Blinded Receipt Token</h2>
            <p className="small text-muted mb-0">
              Blockchain-inspired hash chaining in Web Crypto (SHA-256) + privacy-preserving blinded search token (zero PII stored in receipt hashes).
            </p>
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => initLedger(true)}
            >
              Simulate Tamper
            </button>
            <button
              type="button"
              className="btn btn-sm btn-rw"
              onClick={() => initLedger(false)}
            >
              Reset &amp; Verify Chain
            </button>
          </div>
        </div>

        <div className={`alert py-2 small mb-3 ${verification.valid ? 'rw-ledger-ok' : 'rw-ledger-bad'}`} role="status">
          {verification.valid ? (
            <><strong>✓ CHAIN VERIFIED:</strong> All {chain.length} SHA-256 linked audit blocks match with zero alteration.</>
          ) : (
            <><strong>✕ TAMPER DETECTED at Block #{verification.brokenAt}:</strong> {verification.reason}</>
          )}
        </div>

        <div className="table-responsive mb-3">
          <table className="table table-sm align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>#</th>
                <th>Status</th>
                <th>Role</th>
                <th>Note</th>
                <th>Prev Hash</th>
                <th>SHA-256 Block Hash</th>
              </tr>
            </thead>
            <tbody>
              {chain.map((b) => {
                const isBroken = !verification.valid && b.index === verification.brokenAt;
                return (
                  <tr key={b.index} className={isBroken ? 'table-danger' : ''}>
                    <td className="fw-semibold">{b.index}</td>
                    <td>{formatLabel(b.to_status)}</td>
                    <td className="small">{formatLabel(b.changed_by_role)}</td>
                    <td className="small">{b.note}</td>
                    <td><code className="rw-hash-code">{b.prev_hash.slice(0, 10)}…</code></td>
                    <td><code className="rw-hash-code">{b.hash.slice(0, 14)}…</code></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {blindToken && (
          <div className="border rounded-3 p-3 bg-light">
            <div className="row g-2 align-items-center">
              <div className="col-md-6">
                <div className="small fw-semibold">Blinded Receipt Token (No PII exposed)</div>
                <div className="mt-1">
                  <span className="badge text-bg-dark me-2">{blindToken.shortToken}</span>
                  <code className="rw-hash-code">{blindToken.blindHash.slice(0, 24)}…</code>
                </div>
              </div>
              <div className="col-md-6">
                <label htmlFor="blind-search" className="small fw-semibold mb-1">Test privacy-safe token lookup</label>
                <div className="d-flex gap-2">
                  <input
                    id="blind-search"
                    className="form-control form-control-sm"
                    placeholder={`Paste ${blindToken.shortToken}`}
                    value={tokenQuery}
                    onChange={(e) => setTokenQuery(e.target.value)}
                  />
                  {tokenQuery && (
                    <span className={`badge align-self-center ${tokenMatches ? 'text-bg-success' : 'text-bg-secondary'}`}>
                      {tokenMatches ? 'Match ✓' : 'No match'}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {tampered && (
              <div className="small text-danger mt-2">
                Tamper simulation is active — click <strong>Reset &amp; Verify Chain</strong> to restore valid block #1.
              </div>
            )}
          </div>
        )}
      </section>

      {/* Paper 3: Mathematical TOPSIS Multi-Criteria Ranking */}
      <section className="rw-card p-4 mb-4" aria-labelledby="paper3-heading">
        <span className="badge rw-pill-orphanage px-2 py-1 mb-1">Thinakaran et al., IEEE Access 2022</span>
        <h2 id="paper3-heading" className="h4 mb-1">Live TOPSIS Multi-Criteria Need Ranking</h2>
        <p className="small text-muted mb-3">
          Adjust the importance weights below to recompute normalized vectors, ideal best/worst distances (S⁺ / S⁻), and closeness coefficient C* against live open needs from the database.
        </p>

        <div className="row g-3 mb-3">
          {[
            { key: 'size', label: 'Size fit' },
            { key: 'distance', label: 'Proximity' },
            { key: 'quantity', label: 'Quantity fit' },
            { key: 'waiting_time', label: 'Wait urgency' },
          ].map((c) => (
            <div className="col-6 col-md-3" key={c.key}>
              <label htmlFor={`w-${c.key}`} className="small fw-semibold d-flex justify-content-between">
                <span>{c.label}</span>
                <span>{weights[c.key]}</span>
              </label>
              <input
                id={`w-${c.key}`}
                type="range"
                min={0}
                max={50}
                step={5}
                className="form-range"
                value={weights[c.key]}
                onChange={(e) => setWeights({ ...weights, [c.key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>

        {topsisRows.length === 0 ? (
          <p className="small text-muted mb-0">Loading live open needs…</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Rank</th>
                  <th>Need &amp; Organization</th>
                  <th>S⁺ (dist ideal)</th>
                  <th>S⁻ (dist worst)</th>
                  <th>C* Closeness</th>
                </tr>
              </thead>
              <tbody>
                {topsisRows.map((row, idx) => (
                  <tr key={row.id}>
                    <td className="fw-bold">#{idx + 1}</td>
                    <td>
                      <div className="fw-semibold">{row.title}</div>
                      <div className="small text-muted">{row.org} · {formatLabel(row.category)} ({row.remaining} needed)</div>
                    </td>
                    <td className="small">{row.topsis.sPlus}</td>
                    <td className="small">{row.topsis.sMinus}</td>
                    <td style={{ minWidth: 160 }}>
                      <div className="d-flex align-items-center gap-2">
                        <div className="rw-topsis-bar flex-grow-1">
                          <div className="rw-topsis-fill" style={{ width: `${row.topsis.percent}%` }} />
                        </div>
                        <span className="small fw-bold">{row.topsis.closeness.toFixed(3)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Paper 4: Reuse / Recycling Advisor + Photo Quality Pre-Check */}
      <section className="rw-card p-4 mb-4" aria-labelledby="paper4-heading">
        <span className="badge rw-soft-pill px-2 py-1 mb-1">Pandey et al., IEEE Access 2022</span>
        <h2 id="paper4-heading" className="h4 mb-1">Clothing Reuse / Recycling Advisor &amp; Photo Pre-Check</h2>
        <p className="small text-muted mb-3">
          Deterministic garment routing advisor + HTML5 Canvas photo resolution/brightness check. Architecture keeps <code>ML_SERVICE_URL</code> ready for a future CNN classifier.
        </p>

        <div className="row g-3 align-items-start">
          <div className="col-lg-7 d-grid gap-3">
            <div className="row g-2">
              <div className="col-sm-4">
                <label className="small fw-semibold">Category</label>
                <select className="form-select form-select-sm" value={advisor.category} onChange={(e) => setAdvisor({ ...advisor, category: e.target.value })}>
                  {CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="col-sm-4">
                <label className="small fw-semibold">Age group</label>
                <select className="form-select form-select-sm" value={advisor.ageGroup} onChange={(e) => setAdvisor({ ...advisor, ageGroup: e.target.value })}>
                  {AGE_GROUP_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="col-sm-4">
                <label className="small fw-semibold">Condition</label>
                <select className="form-select form-select-sm" value={advisor.condition} onChange={(e) => setAdvisor({ ...advisor, condition: e.target.value })}>
                  {CONDITION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            </div>

            <div className="row g-2 align-items-center">
              <div className="col-sm-6">
                <label className="small fw-semibold">Wear / damage check</label>
                <select className="form-select form-select-sm" value={advisor.damage} onChange={(e) => setAdvisor({ ...advisor, damage: e.target.value })}>
                  <option value="none">No visible damage</option>
                  <option value="minor_stitch">Minor loose stitch / button</option>
                  <option value="stained">Major stain / discoloration</option>
                  <option value="torn_heavy">Heavily torn / unusable</option>
                </select>
              </div>
              <div className="col-sm-6 pt-sm-3">
                <label className="form-check-label small d-flex align-items-center gap-2">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={advisor.isClean}
                    onChange={(e) => setAdvisor({ ...advisor, isClean: e.target.checked })}
                  />
                  Freshly washed &amp; dry
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="advisor-photo" className="small fw-semibold mb-1">Optional photo quality pre-check (runs locally in browser)</label>
              <input id="advisor-photo" type="file" accept="image/jpeg,image/png,image/webp" className="form-control form-control-sm" onChange={handlePhotoCheck} />
              {photoReport && (
                <div className={`small mt-2 p-2 rounded ${photoReport.ok ? 'bg-success-subtle text-success-emphasis' : 'bg-warning-subtle text-warning-emphasis'}`}>
                  <strong>{photoReport.name}</strong> ({photoReport.width}×{photoReport.height}, brightness {photoReport.brightness}/255): {photoReport.message}
                </div>
              )}
            </div>
          </div>

          <div className="col-lg-5">
            <div className="border rounded-3 p-3 bg-light h-100">
              <div className="small text-muted mb-1">Recommended pathway</div>
              <span className={`badge rounded-pill px-3 py-2 mb-2 ${recommendation.badgeClass}`}>
                {recommendation.label}
              </span>
              <div className="small mb-1">
                <strong>Destination:</strong> {recommendation.destination}
              </div>
              <div className="small text-muted mb-2">{recommendation.reason}</div>
              <div className="small text-muted fst-italic">
                Engine: {recommendation.confidence} (CNN hook ready via ML_SERVICE_URL)
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
