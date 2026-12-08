-- إضافة جدول تدقيق إصدار وإلغاء رموز تحديث بيانات الأسر فقط.
-- لا يحذف أو يعدّل بيانات الأسر أو سجلات المزامنة.
CREATE TABLE IF NOT EXISTS family_update_code_audit (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_family_update_code_audit_created
  ON family_update_code_audit(created_at DESC);
