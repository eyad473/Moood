-- Moood: family self-service update requests
-- Additive only. Does not alter or delete existing sync_records/sync_changes data.
CREATE TABLE IF NOT EXISTS family_update_codes (
  family_id TEXT PRIMARY KEY,
  code_salt TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS family_update_failures (
  family_id TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  blocked_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS family_update_sessions (
  token_hash TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_update_sessions_expiry
  ON family_update_sessions(expires_at);
CREATE TABLE IF NOT EXISTS family_update_requests (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  snapshot_json TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  reviewed_by TEXT NOT NULL DEFAULT '',
  reviewed_name TEXT NOT NULL DEFAULT '',
  reviewed_at INTEGER,
  rejection_reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_family_update_requests_status
  ON family_update_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_family_update_requests_family
  ON family_update_requests(family_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_family_update_one_pending
  ON family_update_requests(family_id)
  WHERE status IN ('new','reviewing');
CREATE TABLE IF NOT EXISTS family_update_audit (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  family_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('إنشاء طلب تحديث','بدء مراجعة الطلب','رفض الطلب','اعتماد الطلب')),
  summary TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_update_audit_request
  ON family_update_audit(request_id,created_at);
