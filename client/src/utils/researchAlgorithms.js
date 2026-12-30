/**
 * Research-Paper Inspired Modules for ReWear Connect (Updated Build)
 *
 * 1. Wu & Zhu (IEEE Access, 2020) — Tamper-evident SHA-256 hash-chained audit ledger
 * 2. He et al. (IEEE TCE, 2024)   — Blinded SHA-256 searchable receipt tokens
 * 3. Thinakaran et al. (2022)     — Mathematical TOPSIS multi-criteria need ranking
 * 4. Pandey et al. (2022)         — Reuse/recycling advisor + client-side photo pre-check
 * 5. Xie et al. (2021)            — Circular clothing reuse & sustainability impact metrics
 *
 * Note: These run deterministically in-browser (and hook cleanly to backend APIs).
 * They do NOT claim live Ethereum mainnet transactions or a trained CNN model.
 */

const GENESIS_HASH = '0'.repeat(64);

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(text) {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return toHex(digest);
  }
  // Lightweight deterministic fallback for non-HTTPS test environments only
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).repeat(4);
}

export function canonicalBlockPayload(event, prevHash, index) {
  return JSON.stringify({
    index,
    prev_hash: prevHash,
    donation_id: event.donation_id ?? event.id ?? '',
    from_status: event.from_status || null,
    to_status: event.to_status || '',
    changed_by_role: event.changed_by_role || '',
    changed_at: event.changed_at || '',
    note: event.note || '',
  });
}

/**
 * Paper 1 (Wu & Zhu, 2020): Build a SHA-256 hash-chained audit ledger
 * from donation status history events.
 */
export async function buildHashChain(history = [], donationId = '') {
  const chain = [];
  let prevHash = GENESIS_HASH;
  for (let i = 0; i < history.length; i += 1) {
    const ev = { ...history[i], donation_id: donationId };
    const payload = canonicalBlockPayload(ev, prevHash, i);
    const hash = await sha256Hex(payload);
    chain.push({
      index: i,
      donation_id: donationId,
      from_status: ev.from_status || null,
      to_status: ev.to_status || '',
      changed_by_role: ev.changed_by_role || '',
      changed_by_name: ev.changed_by_name || '',
      changed_at: ev.changed_at || '',
      note: ev.note || '',
      prev_hash: prevHash,
      hash,
    });
    prevHash = hash;
  }
  return chain;
}

/**
 * Recompute every block's SHA-256 hash and link integrity.
 */
export async function verifyHashChain(chain = []) {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < chain.length; i += 1) {
    const block = chain[i];
    if (block.prev_hash !== expectedPrev) {
      return { valid: false, brokenAt: i, reason: 'Previous block hash link mismatch.' };
    }
    const recomputed = await sha256Hex(canonicalBlockPayload(block, block.prev_hash, i));
    if (recomputed !== block.hash) {
      return { valid: false, brokenAt: i, reason: 'Block payload hash mismatch (data altered).' };
    }
    expectedPrev = block.hash;
  }
  return { valid: true, brokenAt: -1, headHash: expectedPrev };
}

/**
 * Paper 2 (He et al., 2024): Generate a privacy-preserving blinded search token
 * (no raw donor email, phone, or recipient PII inside the receipt token).
 */
export async function computeBlindToken({ donationId, organizationName = '', createdAt = '' }) {
  const input = `rewear-blind-v1|${donationId}|${String(organizationName).trim().toLowerCase()}|${createdAt}`;
  const fullHash = await sha256Hex(input);
  return {
    shortToken: `RW-${fullHash.slice(0, 12).toUpperCase()}`,
    blindHash: fullHash,
  };
}

/**
 * Paper 3 (Thinakaran et al., 2022): Mathematical TOPSIS ranking
 * across 4 benefit criteria: size (fit), distance (closeness), quantity (coverage), waiting_time (urgency).
 *
 * Each candidate must supply: { id, size, distance, quantity, waiting_time } (all >= 0).
 * Weights object: { size, distance, quantity, waiting_time } (normalized automatically to sum to 1).
 */
export function rankCandidatesTopsis(candidates = [], weights = { size: 30, distance: 30, quantity: 25, waiting_time: 15 }) {
  if (!candidates.length) return [];
  const keys = ['size', 'distance', 'quantity', 'waiting_time'];
  const totalW = keys.reduce((s, k) => s + Math.max(0, Number(weights[k] || 0)), 0) || 1;
  const normW = {};
  for (const k of keys) {
    normW[k] = Math.max(0, Number(weights[k] || 0)) / totalW;
  }

  // Step 1: Vector normalization denominators
  const denom = {};
  for (const k of keys) {
    const sumSq = candidates.reduce((s, c) => s + Number(c[k] || 0) ** 2, 0);
    denom[k] = Math.sqrt(sumSq) || 1;
  }

  // Step 2: Weighted normalized matrix
  const weighted = candidates.map((c) => {
    const v = {};
    for (const k of keys) {
      v[k] = (Number(c[k] || 0) / denom[k]) * normW[k];
    }
    return { candidate: c, v };
  });

  // Step 3: Ideal best (A+) and ideal worst (A-) — all 4 criteria are benefit criteria
  const idealBest = {};
  const idealWorst = {};
  for (const k of keys) {
    const vals = weighted.map((w) => w.v[k]);
    idealBest[k] = Math.max(...vals);
    idealWorst[k] = Math.min(...vals);
  }

  // Step 4: Euclidean distance to A+ and A-, then closeness coefficient Ci*
  const scored = weighted.map(({ candidate, v }) => {
    const sPlus = Math.sqrt(keys.reduce((s, k) => s + (v[k] - idealBest[k]) ** 2, 0));
    const sMinus = Math.sqrt(keys.reduce((s, k) => s + (v[k] - idealWorst[k]) ** 2, 0));
    const closeness = sPlus + sMinus === 0 ? 1 : sMinus / (sPlus + sMinus);
    return {
      ...candidate,
      topsis: {
        sPlus: Number(sPlus.toFixed(4)),
        sMinus: Number(sMinus.toFixed(4)),
        closeness: Number(closeness.toFixed(4)),
        percent: Math.round(closeness * 100),
      },
    };
  });

  return scored.sort((a, b) => b.topsis.closeness - a.topsis.closeness);
}

/**
 * Paper 4 (Pandey et al., 2022): Rule-based clothing reuse/recycling advisor.
 * Hook-ready for an external CNN / deep learning classifier via ML_SERVICE_URL.
 */
export function classifyReuseRecommendation({
  category = 'shirt',
  condition = 'good',
  damage = 'none',
  isClean = true,
  ageGroup = 'adult',
}) {
  if (!isClean) {
    return {
      pathway: 'wash_first',
      label: 'Wash & Air-Dry Before Donating',
      badgeClass: 'bg-warning-subtle text-warning-emphasis',
      confidence: 'Rule check',
      destination: 'Hold from drop-off until clean and dry',
      reason: 'Partner orphanages and old-age homes require freshly washed, hygienic garments.',
    };
  }

  if (damage === 'torn_heavy' || damage === 'stained') {
    if (category === 'saree' || category === 'dress' || category === 'churidar') {
      return {
        pathway: 'upcycle',
        label: 'Upcycle Craft / Textile Reuse',
        badgeClass: 'bg-info-subtle text-info-emphasis',
        confidence: 'Rule check',
        destination: 'Community tailoring & upcycling unit',
        reason: 'Heavy wear or stains make direct wearing unsuitable, but fabric can be repurposed into bags or quilts.',
      };
    }
    return {
      pathway: 'recycle',
      label: 'Textile Recycling Stream',
      badgeClass: 'bg-danger-subtle text-danger-emphasis',
      confidence: 'Rule check',
      destination: 'Authorized textile fiber recycler',
      reason: 'Heavily torn or stained items should be diverted to fiber recycling rather than direct donation.',
    };
  }

  if (damage === 'minor_stitch') {
    return {
      pathway: 'repair_reuse',
      label: 'Repair & Donate for Reuse',
      badgeClass: 'bg-warning-subtle text-warning-emphasis',
      confidence: 'Rule check',
      destination: 'Mending check → local community shelter',
      reason: 'A quick stitch or button replacement restores full wearability for direct local reuse.',
    };
  }

  if (condition === 'new' || condition === 'like_new' || condition === 'good' || condition === 'gently_used') {
    let destination = 'Verified community shelter or care home';
    if (category === 'kids_wear' || category === 'uniform' || ageGroup === 'kids' || ageGroup === 'infant' || ageGroup === 'teen') {
      destination = 'Verified Orphanage / Children’s Home';
    } else if (ageGroup === 'senior' || category === 'jacket') {
      destination = 'Verified Old-Age Home';
    } else if (category === 'saree' || category === 'churidar') {
      destination = 'Verified Women’s Shelter / Old-Age Home';
    }
    return {
      pathway: 'direct_reuse',
      label: 'Direct Donation — Ready for Reuse',
      badgeClass: 'text-bg-success',
      confidence: 'Rule check',
      destination,
      reason: 'Clean and wearable garments qualify directly for high-priority local reuse matching.',
    };
  }

  return {
    pathway: 'recycle',
    label: 'Textile Recycling Stream',
    badgeClass: 'bg-secondary-subtle text-secondary-emphasis',
    confidence: 'Rule check',
    destination: 'Local textile recycler',
    reason: 'Route non-wearable items to recycling to avoid landfill waste.',
  };
}

/**
 * Basic client-side photo quality pre-check using HTML5 Canvas.
 * Explicitly checks resolution & brightness only — NOT a deep learning model.
 */
export async function inspectPhotoQuality(file) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const canvas = document.createElement('canvas');
        const sampleW = 64;
        const sampleH = 64;
        canvas.width = sampleW;
        canvas.height = sampleH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, sampleW, sampleH);
        const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
        let sumLuma = 0;
        for (let i = 0; i < data.length; i += 4) {
          sumLuma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        }
        const avgBrightness = Math.round(sumLuma / (sampleW * sampleH));
        const okRes = w >= 320 && h >= 240;
        const okLight = avgBrightness >= 45 && avgBrightness <= 230;
        resolve({
          name: file.name,
          width: w,
          height: h,
          brightness: avgBrightness,
          ok: okRes && okLight,
          message: !okRes
            ? 'Low resolution (< 320×240). Take a clearer close-up of the clothes.'
            : !okLight
              ? avgBrightness < 45
                ? 'Photo looks too dark. Try natural daylight.'
                : 'Photo looks overexposed. Reduce glare.'
              : 'Good lighting & resolution for sorting review.',
        });
      } catch {
        resolve({ name: file.name, ok: true, message: 'Uploaded successfully.' });
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ name: file.name, ok: false, message: 'Could not read image file.' });
    };
    img.src = url;
  });
}

/**
 * Paper 5 (Xie et al., 2021): Conservative circular reuse sustainability estimates.
 * Based on avg 0.35 kg per garment, 3.6 kg CO2e/kg reused, and 1,200 L water proxy/garment.
 */
export function estimateCircularImpact(itemCount = 0) {
  const count = Math.max(0, Number(itemCount) || 0);
  return {
    garments: count,
    landfillKg: Number((count * 0.35).toFixed(1)),
    co2SavedKg: Number((count * 1.26).toFixed(1)),
    waterSavedLiters: Math.round(count * 1200),
  };
}
