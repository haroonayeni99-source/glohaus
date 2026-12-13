-- The runtime only has SELECT; all writes use narrow owner-checking procedures.
-- Combine equivalent read predicates to avoid evaluating two permissive SELECT
-- policies for every row. No customer or professional gains new access.
DROP POLICY waitlist_customer ON beauty.waitlist_requests;
DROP POLICY waitlist_professional_read ON beauty.waitlist_requests;
CREATE POLICY waitlist_participant_read ON beauty.waitlist_requests FOR SELECT TO beauty_app
 USING(EXISTS(SELECT 1 FROM beauty.users u WHERE u.id=customer_id AND u.auth_id=beauty.auth_id() AND u.status='active')
 OR EXISTS(SELECT 1 FROM beauty.professional_profiles p WHERE p.id=professional_id));
CREATE INDEX waitlist_customer_history ON beauty.waitlist_requests(customer_id,created_at DESC);
CREATE INDEX waitlist_professional_active ON beauty.waitlist_requests(professional_id,created_at) WHERE status='waiting';
