-- ReWear Connect: 004_organization_type.sql
-- Distinguishes orphanages, old-age homes, and community shelters on the map and dashboards.

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS organization_type text NOT NULL DEFAULT 'community_shelter'
  CHECK (organization_type IN ('orphanage', 'old_age_home', 'community_shelter'));

CREATE INDEX IF NOT EXISTS organizations_type_idx ON organizations (organization_type);
