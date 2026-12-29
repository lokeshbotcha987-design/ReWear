-- ReWear Connect: 002_views_and_triggers.sql
-- Computed views keep need progress, inventory counts, and impact stats in sync with item counts.

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON organizations;
CREATE TRIGGER trg_organizations_updated_at BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_collection_points_updated_at ON collection_points;
CREATE TRIGGER trg_collection_points_updated_at BEFORE UPDATE ON collection_points
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_volunteer_profiles_updated_at ON volunteer_profiles;
CREATE TRIGGER trg_volunteer_profiles_updated_at BEFORE UPDATE ON volunteer_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_needs_updated_at ON needs;
CREATE TRIGGER trg_needs_updated_at BEFORE UPDATE ON needs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_donations_updated_at ON donations;
CREATE TRIGGER trg_donations_updated_at BEFORE UPDATE ON donations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_donation_items_updated_at ON donation_items;
CREATE TRIGGER trg_donation_items_updated_at BEFORE UPDATE ON donation_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Calculated totals per need (committed + received/accepted + remaining)
CREATE OR REPLACE VIEW v_need_totals
WITH (security_invoker = true) AS
SELECT
  n.id AS need_id,
  n.organization_id,
  n.quantity_needed,
  COALESCE(SUM(di.listed_qty) FILTER (
    WHERE d.status IN ('listed', 'accepted', 'collected', 'received')
  ), 0)::integer AS pledged_qty,
  COALESCE(SUM(di.accepted_qty) FILTER (
    WHERE d.status IN ('inspected', 'sorted', 'distributed')
  ), 0)::integer AS accepted_qty,
  COALESCE(SUM(di.distributed_qty) FILTER (
    WHERE d.status IN ('sorted', 'distributed')
  ), 0)::integer AS distributed_qty,
  GREATEST(
    0,
    n.quantity_needed - COALESCE(SUM(
      CASE
        WHEN d.status IN ('listed', 'accepted', 'collected', 'received') THEN di.listed_qty
        WHEN d.status IN ('inspected', 'sorted', 'distributed') THEN di.accepted_qty
        ELSE 0
      END
    ), 0)
  )::integer AS remaining_qty
FROM needs n
LEFT JOIN donations d ON d.need_id = n.id
LEFT JOIN donation_items di
  ON di.donation_id = d.id
 AND di.category = n.category
 AND di.age_group = n.age_group
GROUP BY n.id, n.organization_id, n.quantity_needed;

-- Calculated sorted inventory available per organization and clothing attributes
CREATE OR REPLACE VIEW v_inventory_by_org
WITH (security_invoker = true) AS
SELECT
  d.organization_id,
  di.category,
  di.size,
  di.age_group,
  di.gender,
  di.season,
  di.condition,
  SUM(di.accepted_qty)::integer AS total_accepted_qty,
  SUM(di.distributed_qty)::integer AS total_distributed_qty,
  SUM(di.accepted_qty - di.distributed_qty)::integer AS available_qty
FROM donation_items di
JOIN donations d ON d.id = di.donation_id
WHERE d.status IN ('sorted', 'distributed')
  AND d.organization_id IS NOT NULL
  AND di.accepted_qty > 0
GROUP BY
  d.organization_id,
  di.category,
  di.size,
  di.age_group,
  di.gender,
  di.season,
  di.condition;

-- Platform-wide impact summary derived purely from item counts
CREATE OR REPLACE VIEW v_impact_summary
WITH (security_invoker = true) AS
SELECT
  (SELECT COUNT(*)::integer FROM organizations WHERE verification_status = 'verified') AS verified_organizations,
  (SELECT COUNT(*)::integer FROM volunteer_profiles WHERE approval_status = 'approved') AS approved_volunteers,
  (SELECT COUNT(*)::integer FROM donations WHERE status NOT IN ('cancelled', 'declined')) AS active_or_completed_donations,
  (SELECT COALESCE(SUM(listed_qty), 0)::integer FROM donation_items) AS items_listed,
  (SELECT COALESCE(SUM(accepted_qty), 0)::integer FROM donation_items) AS items_accepted,
  (SELECT COALESCE(SUM(rejected_qty), 0)::integer FROM donation_items) AS items_rejected,
  (SELECT COALESCE(SUM(distributed_qty), 0)::integer FROM donation_items) AS items_distributed,
  (SELECT COUNT(*)::integer FROM distributions) AS distribution_events;
