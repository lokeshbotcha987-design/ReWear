import test from 'node:test';
import assert from 'node:assert/strict';
import { assertTransitionAllowed, getNextAllowedStatuses } from '../src/services/workflow.js';

test('allows full drop-off lifecycle skipping collected', () => {
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'listed', toStatus: 'accepted', actorRole: 'organization', deliveryMethod: 'drop_off' })
  );
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'accepted', toStatus: 'received', actorRole: 'organization', deliveryMethod: 'drop_off' })
  );
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'received', toStatus: 'inspected', actorRole: 'organization', deliveryMethod: 'drop_off' })
  );
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'inspected', toStatus: 'sorted', actorRole: 'organization', deliveryMethod: 'drop_off' })
  );
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'sorted', toStatus: 'distributed', actorRole: 'organization', deliveryMethod: 'drop_off' })
  );
});

test('allows full pickup lifecycle via volunteer collected step', () => {
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'accepted', toStatus: 'collected', actorRole: 'volunteer', deliveryMethod: 'pickup' })
  );
  assert.doesNotThrow(() =>
    assertTransitionAllowed({ fromStatus: 'collected', toStatus: 'received', actorRole: 'organization', deliveryMethod: 'pickup' })
  );
});

test('blocks invalid transitions and wrong roles', () => {
  // Drop-off cannot move to collected
  assert.throws(() =>
    assertTransitionAllowed({ fromStatus: 'accepted', toStatus: 'collected', actorRole: 'volunteer', deliveryMethod: 'drop_off' })
  );
  // Pickup cannot skip collected
  assert.throws(() =>
    assertTransitionAllowed({ fromStatus: 'accepted', toStatus: 'received', actorRole: 'organization', deliveryMethod: 'pickup' })
  );
  // Donor cannot accept own donation
  assert.throws(() =>
    assertTransitionAllowed({ fromStatus: 'listed', toStatus: 'accepted', actorRole: 'donor', deliveryMethod: 'drop_off' })
  );
  // Cannot jump from listed straight to distributed
  assert.throws(() =>
    assertTransitionAllowed({ fromStatus: 'listed', toStatus: 'distributed', actorRole: 'organization', deliveryMethod: 'drop_off' })
  );
  // Admin does not silently accept donations
  assert.throws(() =>
    assertTransitionAllowed({ fromStatus: 'listed', toStatus: 'accepted', actorRole: 'admin', deliveryMethod: 'drop_off' })
  );
});

test('getNextAllowedStatuses reflects role and delivery method', () => {
  assert.deepEqual(getNextAllowedStatuses('accepted', 'donor', 'drop_off'), ['cancelled']);
  assert.deepEqual(getNextAllowedStatuses('accepted', 'organization', 'drop_off'), ['received']);
  assert.deepEqual(getNextAllowedStatuses('accepted', 'organization', 'pickup'), []);
  assert.deepEqual(getNextAllowedStatuses('accepted', 'volunteer', 'pickup'), ['collected']);
  assert.deepEqual(getNextAllowedStatuses('inspected', 'organization', 'drop_off'), ['sorted', 'unsuitable']);
});
