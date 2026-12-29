-- ReWear Connect: 001_schema.sql
-- PostgreSQL schema designed for Supabase (also runs cleanly on standard PostgreSQL 15+)
--
-- Conventions applied:
-- - bigint generated always as identity primary keys
-- - text with CHECK constraints instead of arbitrary varchar limits
-- - timestamptz for all timestamps
-- - explicit indexes on all foreign keys and hot query columns
-- - RLS enabled on every table (Express API connects with DB owner / session pooler
--   and enforces RBAC per request; Supabase Data API is disabled and anon/authenticated
--   have no permissive policies so direct external reads/writes are blocked by default)

CREATE TABLE IF NOT EXISTS users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('donor', 'organization', 'volunteer', 'admin')),
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS organizations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  registration_number text NOT NULL,
  contact_email text NOT NULL,
  contact_phone text,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_at timestamptz,
  verified_by bigint REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason text,
  accepted_conditions text[] NOT NULL DEFAULT ARRAY['new', 'like_new', 'good'],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS organizations_status_idx ON organizations (verification_status);
CREATE INDEX IF NOT EXISTS organizations_verified_by_idx ON organizations (verified_by);

CREATE TABLE IF NOT EXISTS organization_members (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_role text NOT NULL DEFAULT 'owner' CHECK (member_role IN ('owner', 'staff')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT org_members_unique UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS org_members_org_id_idx ON organization_members (organization_id);
CREATE INDEX IF NOT EXISTS org_members_user_id_idx ON organization_members (user_id);

CREATE TABLE IF NOT EXISTS organization_documents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('registration_cert', 'ngo_darpan', 'address_proof', 'other')),
  file_name text NOT NULL,
  storage_path text NOT NULL,
  uploaded_by bigint REFERENCES users(id) ON DELETE SET NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS org_documents_org_id_idx ON organization_documents (organization_id);
CREATE INDEX IF NOT EXISTS org_documents_uploaded_by_idx ON organization_documents (uploaded_by);

CREATE TABLE IF NOT EXISTS collection_points (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text NOT NULL,
  hours text NOT NULL DEFAULT 'Mon–Sat, 9:00 AM – 6:00 PM',
  latitude numeric(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS collection_points_org_id_idx ON collection_points (organization_id);
CREATE INDEX IF NOT EXISTS collection_points_active_idx ON collection_points (is_active) WHERE is_active = true;

CREATE TABLE IF NOT EXISTS volunteer_profiles (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  service_area text NOT NULL DEFAULT '',
  vehicle_type text NOT NULL DEFAULT 'two_wheeler'
    CHECK (vehicle_type IN ('foot', 'bicycle', 'two_wheeler', 'car', 'van')),
  availability_note text NOT NULL DEFAULT '',
  approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by bigint REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS volunteer_profiles_status_idx ON volunteer_profiles (approval_status);
CREATE INDEX IF NOT EXISTS volunteer_profiles_approved_by_idx ON volunteer_profiles (approved_by);

CREATE TABLE IF NOT EXISTS needs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  point_id bigint REFERENCES collection_points(id) ON DELETE SET NULL,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN (
    'shirt', 't_shirt', 'trousers', 'saree', 'churidar', 'dress', 'jacket', 'kids_wear', 'uniform', 'other'
  )),
  age_group text NOT NULL CHECK (age_group IN ('infant', 'kids', 'teen', 'adult', 'senior')),
  gender text NOT NULL DEFAULT 'unisex' CHECK (gender IN ('male', 'female', 'unisex')),
  season text NOT NULL DEFAULT 'all' CHECK (season IN ('summer', 'monsoon', 'winter', 'all')),
  preferred_sizes text[] NOT NULL CHECK (array_length(preferred_sizes, 1) >= 1),
  accepted_conditions text[] NOT NULL DEFAULT ARRAY['new', 'like_new', 'good']
    CHECK (array_length(accepted_conditions, 1) >= 1),
  quantity_needed integer NOT NULL CHECK (quantity_needed > 0),
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fulfilled', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS needs_org_id_idx ON needs (organization_id);
CREATE INDEX IF NOT EXISTS needs_point_id_idx ON needs (point_id);
CREATE INDEX IF NOT EXISTS needs_open_match_idx ON needs (category, age_group, status) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS donations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  donor_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id bigint REFERENCES organizations(id) ON DELETE SET NULL,
  need_id bigint REFERENCES needs(id) ON DELETE SET NULL,
  point_id bigint REFERENCES collection_points(id) ON DELETE SET NULL,
  volunteer_id bigint REFERENCES users(id) ON DELETE SET NULL,
  title text NOT NULL,
  notes text NOT NULL DEFAULT '',
  delivery_method text NOT NULL DEFAULT 'drop_off' CHECK (delivery_method IN ('drop_off', 'pickup')),
  pickup_address text,
  donor_latitude numeric(9,6) CHECK (donor_latitude BETWEEN -90 AND 90),
  donor_longitude numeric(9,6) CHECK (donor_longitude BETWEEN -180 AND 180),
  status text NOT NULL DEFAULT 'listed' CHECK (status IN (
    'listed', 'accepted', 'collected', 'received', 'inspected', 'sorted', 'distributed',
    'declined', 'cancelled', 'unsuitable'
  )),
  is_reported boolean NOT NULL DEFAULT false,
  report_reason text,
  reported_by bigint REFERENCES users(id) ON DELETE SET NULL,
  reported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT donations_pickup_address_check CHECK (
    delivery_method = 'drop_off' OR (pickup_address IS NOT NULL AND length(trim(pickup_address)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS donations_donor_id_idx ON donations (donor_id);
CREATE INDEX IF NOT EXISTS donations_org_id_idx ON donations (organization_id);
CREATE INDEX IF NOT EXISTS donations_need_id_idx ON donations (need_id);
CREATE INDEX IF NOT EXISTS donations_point_id_idx ON donations (point_id);
CREATE INDEX IF NOT EXISTS donations_volunteer_id_idx ON donations (volunteer_id);
CREATE INDEX IF NOT EXISTS donations_reported_by_idx ON donations (reported_by);
CREATE INDEX IF NOT EXISTS donations_status_idx ON donations (status);
CREATE INDEX IF NOT EXISTS donations_reported_idx ON donations (is_reported) WHERE is_reported = true;

CREATE TABLE IF NOT EXISTS donation_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  donation_id bigint NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN (
    'shirt', 't_shirt', 'trousers', 'saree', 'churidar', 'dress', 'jacket', 'kids_wear', 'uniform', 'other'
  )),
  size text NOT NULL CHECK (size IN ('XS', 'S', 'M', 'L', 'XL', 'XXL', 'FREE')),
  age_group text NOT NULL CHECK (age_group IN ('infant', 'kids', 'teen', 'adult', 'senior')),
  gender text NOT NULL DEFAULT 'unisex' CHECK (gender IN ('male', 'female', 'unisex')),
  season text NOT NULL DEFAULT 'all' CHECK (season IN ('summer', 'monsoon', 'winter', 'all')),
  condition text NOT NULL CHECK (condition IN ('new', 'like_new', 'good', 'gently_used')),
  listed_qty integer NOT NULL CHECK (listed_qty > 0),
  accepted_qty integer NOT NULL DEFAULT 0 CHECK (accepted_qty >= 0),
  rejected_qty integer NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
  distributed_qty integer NOT NULL DEFAULT 0 CHECK (distributed_qty >= 0),
  suggested_category text,
  confirmed_category text,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT donation_items_inspection_bound CHECK (accepted_qty + rejected_qty <= listed_qty),
  CONSTRAINT donation_items_distribution_bound CHECK (distributed_qty <= accepted_qty)
);

CREATE INDEX IF NOT EXISTS donation_items_donation_id_idx ON donation_items (donation_id);
CREATE INDEX IF NOT EXISTS donation_items_category_idx ON donation_items (category, age_group);

CREATE TABLE IF NOT EXISTS donation_photos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  donation_id bigint NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  storage_backend text NOT NULL DEFAULT 'local' CHECK (storage_backend IN ('local', 'supabase')),
  storage_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS donation_photos_donation_id_idx ON donation_photos (donation_id);

CREATE TABLE IF NOT EXISTS donation_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  donation_id bigint NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL CHECK (to_status IN (
    'listed', 'accepted', 'collected', 'received', 'inspected', 'sorted', 'distributed',
    'declined', 'cancelled', 'unsuitable'
  )),
  changed_by bigint REFERENCES users(id) ON DELETE SET NULL,
  changed_by_role text NOT NULL CHECK (changed_by_role IN ('donor', 'organization', 'volunteer', 'admin', 'system')),
  note text NOT NULL DEFAULT '',
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS status_history_donation_id_idx ON donation_status_history (donation_id, changed_at);
CREATE INDEX IF NOT EXISTS status_history_changed_by_idx ON donation_status_history (changed_by);

-- Distribution records store NO recipient names or photos — only counts, date, and program.
CREATE TABLE IF NOT EXISTS distributions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id bigint NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  program_name text NOT NULL,
  distribution_date date NOT NULL DEFAULT current_date,
  notes text NOT NULL DEFAULT '',
  recorded_by bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS distributions_org_id_idx ON distributions (organization_id);
CREATE INDEX IF NOT EXISTS distributions_recorded_by_idx ON distributions (recorded_by);
CREATE INDEX IF NOT EXISTS distributions_date_idx ON distributions (distribution_date DESC);

CREATE TABLE IF NOT EXISTS distribution_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  distribution_id bigint NOT NULL REFERENCES distributions(id) ON DELETE CASCADE,
  donation_item_id bigint NOT NULL REFERENCES donation_items(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS distribution_items_dist_id_idx ON distribution_items (distribution_id);
CREATE INDEX IF NOT EXISTS distribution_items_item_id_idx ON distribution_items (donation_item_id);

CREATE TABLE IF NOT EXISTS notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  link_path text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications (user_id, is_read, created_at DESC);

-- Enable Row Level Security on every table (default-deny for direct Supabase Data API access)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE volunteer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE needs ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE donation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE donation_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE donation_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE distributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE distribution_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
