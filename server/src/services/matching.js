import { SIZE_ORDER } from '../config.js';

export const MAX_MATCH_DISTANCE_KM = 25;
export const MIN_MATCH_SCORE = 50;
export const MAX_MATCH_RESULTS = 3;

const EARTH_RADIUS_KM = 6371;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle distance between two map pins using the Haversine formula.
 */
export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Size score (max 30):
 * - 30 for exact match with any preferred size (or FREE size)
 * - 15 for one size step away in XS..XXL
 * - 0 otherwise
 */
export function computeSizeScore(offeredSize, preferredSizes = []) {
  if (!offeredSize || !Array.isArray(preferredSizes) || preferredSizes.length === 0) {
    return 0;
  }
  if (preferredSizes.includes(offeredSize) || offeredSize === 'FREE' || preferredSizes.includes('FREE')) {
    return 30;
  }
  const offeredIdx = SIZE_ORDER.indexOf(offeredSize);
  if (offeredIdx === -1) return 0;

  let best = 0;
  for (const preferred of preferredSizes) {
    const prefIdx = SIZE_ORDER.indexOf(preferred);
    if (prefIdx !== -1 && Math.abs(offeredIdx - prefIdx) === 1) {
      best = 15;
    }
  }
  return best;
}

/**
 * Score a single (offeredItem, openNeed) pair.
 * Returns null if hard filters fail.
 */
export function scoreMatch(item, need, distanceKm, daysOpen) {
  // Hard filters required by development plan
  if (need.status !== 'open') return null;
  if (need.organization_verification_status !== 'verified') return null;
  if (item.category !== need.category) return null;
  if (item.age_group !== need.age_group) return null;
  if (distanceKm > MAX_MATCH_DISTANCE_KM) return null;
  if (!Array.isArray(need.accepted_conditions) || !need.accepted_conditions.includes(item.condition)) {
    return null;
  }

  const remainingNeeded = Number(need.remaining_qty ?? need.quantity_needed);
  if (remainingNeeded <= 0) return null;

  const usableQty = Number(item.listed_qty);
  if (usableQty <= 0) return null;

  const sizeScore = computeSizeScore(item.size, need.preferred_sizes);
  const distanceScore = Math.max(0, 30 * (1 - distanceKm / MAX_MATCH_DISTANCE_KM));
  const quantityScore = Math.min(25, 25 * (usableQty / remainingNeeded));
  const waitingScore = Math.min(15, 15 * (Math.max(0, daysOpen) / 30));

  const rawScore = sizeScore + distanceScore + quantityScore + waitingScore;
  const roundedScore = Math.round(rawScore);

  return {
    score: roundedScore,
    raw_score: Number(rawScore.toFixed(2)),
    distance_km: Number(distanceKm.toFixed(2)),
    days_open: Number(daysOpen.toFixed(1)),
    breakdown: {
      size: sizeScore,
      distance: Number(distanceScore.toFixed(2)),
      quantity: Number(quantityScore.toFixed(2)),
      waiting_time: Number(waitingScore.toFixed(2)),
    },
  };
}

/**
 * Ranks top 3 open needs scoring >= 50 for a list of donation items and donor coordinates.
 * Aggregates multi-item donations by picking each need's best matching item(s).
 */
export function rankMatchesForItems({
  items,
  needs,
  donorLatitude,
  donorLongitude,
  now = new Date(),
  limit = MAX_MATCH_RESULTS,
  minScore = MIN_MATCH_SCORE,
}) {
  const bestByNeed = new Map();

  for (const need of needs) {
    if (need.latitude == null || need.longitude == null) continue;
    const distanceKm = haversineDistanceKm(
      Number(donorLatitude),
      Number(donorLongitude),
      Number(need.latitude),
      Number(need.longitude)
    );
    const createdAt = new Date(need.created_at);
    const daysOpen = Math.max(0, (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));

    for (const item of items) {
      const scored = scoreMatch(item, need, distanceKm, daysOpen);
      if (!scored || scored.score < minScore) continue;

      const existing = bestByNeed.get(need.id);
      if (!existing || scored.raw_score > existing.raw_score) {
        bestByNeed.set(need.id, {
          need_id: Number(need.id),
          need_title: need.title,
          organization_id: Number(need.organization_id),
          organization_name: need.organization_name,
          point_id: need.point_id ? Number(need.point_id) : null,
          point_name: need.point_name || null,
          point_address: need.point_address || null,
          point_hours: need.point_hours || null,
          latitude: Number(need.latitude),
          longitude: Number(need.longitude),
          category: need.category,
          age_group: need.age_group,
          preferred_sizes: need.preferred_sizes,
          accepted_conditions: need.accepted_conditions,
          remaining_qty: Number(need.remaining_qty ?? need.quantity_needed),
          matched_item_category: item.category,
          matched_item_size: item.size,
          ...scored,
        });
      }
    }
  }

  return Array.from(bestByNeed.values())
    .sort((a, b) => b.raw_score - a.raw_score || a.distance_km - b.distance_km)
    .slice(0, limit);
}
