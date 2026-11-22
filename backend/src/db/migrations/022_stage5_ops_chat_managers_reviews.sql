-- 022_stage5_ops_chat_managers_reviews.sql
-- Stage 5: Maintenance media/cost_approval, Chat threads/participants/attachments/reports,
-- Support tickets/internal notes, Manager activity, Reviews & weighted Scores.

-- 1. Extend maintenance_requests & maintenance_comments; create maintenance_media (§4.7)
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS tenancy_id UUID REFERENCES tenancies(id) ON DELETE SET NULL;
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS landlord_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS cost_kobo BIGINT NOT NULL DEFAULT 0;
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS cost_approval VARCHAR(30) NOT NULL DEFAULT 'none';
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_maint_landlord_status ON maintenance_requests(landlord_id, status);
CREATE INDEX IF NOT EXISTS idx_maint_tenancy ON maintenance_requests(tenancy_id);

ALTER TABLE maintenance_comments ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'tenant';

CREATE TABLE IF NOT EXISTS maintenance_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  file_id UUID NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_maint_media_req ON maintenance_media(request_id);

-- 2. Chat threads, participants, attachments, reports (§4.8)
CREATE TABLE IF NOT EXISTS chat_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type VARCHAR(30) NOT NULL DEFAULT 'direct' CHECK (type IN ('direct', 'application', 'tenancy', 'support')),
  context_type VARCHAR(40),
  context_id UUID,
  property_id UUID REFERENCES properties(id) ON DELETE SET NULL,
  landlord_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_manager_tenant BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_threads_context ON chat_threads(context_type, context_id);

CREATE TABLE IF NOT EXISTS chat_participants (
  thread_id UUID NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted BOOLEAN NOT NULL DEFAULT FALSE,
  last_read_at TIMESTAMPTZ,
  added_by UUID REFERENCES users(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (thread_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_chat_participants_user ON chat_participants(user_id);

ALTER TABLE chat_messages ALTER COLUMN receiver_id DROP NOT NULL;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS thread_id UUID REFERENCES chat_threads(id) ON DELETE CASCADE;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(thread_id, created_at ASC) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS chat_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  file_id UUID NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID REFERENCES chat_threads(id) ON DELETE SET NULL,
  message_id UUID REFERENCES chat_messages(id) ON DELETE SET NULL,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Support tickets & internal notes (§4.8)
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS category VARCHAR(60) NOT NULL DEFAULT 'general';
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS urgent BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status, priority);

ALTER TABLE support_messages ALTER COLUMN thread_id DROP NOT NULL;
ALTER TABLE support_messages ALTER COLUMN author_id DROP NOT NULL;
ALTER TABLE support_messages ALTER COLUMN from_support DROP NOT NULL;
ALTER TABLE support_messages ALTER COLUMN from_support SET DEFAULT FALSE;
ALTER TABLE support_messages ALTER COLUMN body DROP NOT NULL;
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS ticket_id UUID REFERENCES support_tickets(id) ON DELETE CASCADE;
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS internal BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_id, created_at ASC);

-- 4. Manager activity (actions only, NEVER message text) (§4.9)
CREATE TABLE IF NOT EXISTS manager_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES manager_access(id) ON DELETE CASCADE,
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  manager_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(60),
  target_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_manager_activity_landlord_mgr ON manager_activity(landlord_id, manager_id, created_at DESC);

-- Normalize approval_requests.status to VARCHAR(30) & make legacy NOT NULLs nullable so canonical POST /approval-requests works cleanly
DO $$
DECLARE
  idx RECORD;
BEGIN
  FOR idx IN
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'approval_requests'
      AND indexdef ~* 'ApprovalRequestStatus'
  LOOP
    EXECUTE 'DROP INDEX IF EXISTS public.' || quote_ident(idx.indexname);
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='approval_requests' AND column_name='status' AND data_type='USER-DEFINED'
  ) THEN
    ALTER TABLE approval_requests ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE approval_requests ALTER COLUMN status TYPE VARCHAR(30) USING LOWER(status::text);
    ALTER TABLE approval_requests ALTER COLUMN status SET DEFAULT 'pending';
  END IF;
END $$;
ALTER TABLE approval_requests ALTER COLUMN action DROP NOT NULL;
ALTER TABLE approval_requests ALTER COLUMN action SET DEFAULT '';
ALTER TABLE approval_requests ALTER COLUMN target_id DROP NOT NULL;
ALTER TABLE approval_requests ALTER COLUMN expires_at DROP NOT NULL;
ALTER TABLE approval_requests ALTER COLUMN expires_at SET DEFAULT (NOW() + INTERVAL '7 days');
ALTER TABLE approval_requests ADD COLUMN IF NOT EXISTS consumed_at TIMESTAMPTZ;

-- 5. Reviews & weighted Scores (§4.10)
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS tenancy_id UUID REFERENCES tenancies(id) ON DELETE SET NULL;
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS ratings_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS would_rent_again BOOLEAN;
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'pending_both';
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_ratings_ratee_status ON ratings(ratee_id, status) WHERE is_hidden = FALSE;

CREATE TABLE IF NOT EXISTS scores (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('tenant', 'landlord')),
  stars NUMERIC(3,1),
  display_label VARCHAR(80) NOT NULL DEFAULT 'New · ID Verified',
  summary TEXT,
  components JSONB NOT NULL DEFAULT '{}'::jsonb,
  review_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role)
);
