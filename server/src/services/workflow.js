import { HttpError } from '../middleware/errorHandler.js';

/**
 * Exact workflow transitions from the ReWear Connect development plan:
 *   listed    -> accepted    (organization)
 *   listed    -> declined    (organization)
 *   accepted  -> collected   (volunteer, pickup only)
 *   accepted  -> received    (organization, drop-off skips collected)
 *   accepted  -> cancelled   (donor)
 *   collected -> received    (organization)
 *   received  -> inspected   (organization, count per item)
 *   inspected -> sorted      (organization, into inventory)
 *   inspected -> unsuitable  (organization, when no items are usable)
 *   sorted    -> distributed (organization, distribution record saved)
 */
export const ALLOWED_TRANSITIONS = Object.freeze({
  listed: {
    accepted: { roles: ['organization'] },
    declined: { roles: ['organization'] },
  },
  accepted: {
    collected: { roles: ['volunteer'], deliveryMethod: 'pickup' },
    received: { roles: ['organization'], deliveryMethod: 'drop_off' },
    cancelled: { roles: ['donor'] },
  },
  collected: {
    received: { roles: ['organization'] },
  },
  received: {
    inspected: { roles: ['organization'] },
  },
  inspected: {
    sorted: { roles: ['organization'] },
    unsuitable: { roles: ['organization'] },
  },
  sorted: {
    distributed: { roles: ['organization'] },
  },
  distributed: {},
  declined: {},
  cancelled: {},
  unsuitable: {},
});

export function assertTransitionAllowed({ fromStatus, toStatus, actorRole, deliveryMethod }) {
  const fromRules = ALLOWED_TRANSITIONS[fromStatus];
  if (!fromRules) {
    throw new HttpError(400, `Unknown current status: ${fromStatus}`);
  }
  const edge = fromRules[toStatus];
  if (!edge) {
    throw new HttpError(409, `Cannot change donation status from "${fromStatus}" to "${toStatus}".`);
  }
  if (!edge.roles.includes(actorRole)) {
    throw new HttpError(
      403,
      `Role "${actorRole}" is not allowed to move a donation from "${fromStatus}" to "${toStatus}".`
    );
  }
  if (edge.deliveryMethod && edge.deliveryMethod !== deliveryMethod) {
    throw new HttpError(
      409,
      `Transition "${fromStatus}" → "${toStatus}" is only allowed for "${edge.deliveryMethod}" donations.`
    );
  }
}

export function getNextAllowedStatuses(status, role, deliveryMethod) {
  const edges = ALLOWED_TRANSITIONS[status] || {};
  return Object.entries(edges)
    .filter(([, rule]) => {
      if (!rule.roles.includes(role)) return false;
      if (rule.deliveryMethod && rule.deliveryMethod !== deliveryMethod) return false;
      return true;
    })
    .map(([toStatus]) => toStatus);
}
