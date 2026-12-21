-- Preserve existing LIVE availability when controls are first adopted. Do not
-- override an Owner decision or any previously audited setting.
UPDATE beauty.feature_release_settings SET mode='public'
WHERE feature='live' AND revision=1 AND mode='hidden'
AND NOT EXISTS(SELECT FROM beauty.feature_release_audit WHERE feature='live');
