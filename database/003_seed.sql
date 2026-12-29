-- ReWear Connect: 003_seed.sql
-- Static schema check / notes for sample data.
-- To seed realistic demo accounts (donor, organization, volunteer, admin) with valid bcrypt
-- password hashes, sample collection points, needs, and a donation workflow example, run:
--
--   cd server && npm run seed
--
-- That script is idempotent and inserts clearly labelled "[SAMPLE]" records safely.
SELECT 'Use server/src/scripts/seed.js (npm run seed) to populate sample accounts and data.' AS info;
