-- Waiting-list offers are short lived. Do not send a queued/retried alert after
-- its offer expires or its request is fulfilled/withdrawn. Preserve all existing
-- non-waitlist alert eligibility, preference, suppression and retry rules.
CREATE FUNCTION beauty.waitlist_notice_current(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT CASE WHEN i.kind<>'waitlist_available' THEN true ELSE EXISTS(
  SELECT 1 FROM beauty.waitlist_offers f JOIN beauty.waitlist_requests w ON w.id=f.request_id
  JOIN LATERAL beauty.waitlist_public_service(w.service_id) s ON true
  WHERE i.event_key='waitlist:'||f.id AND i.user_id=w.customer_id
  AND w.status='waiting' AND f.expires_at>now()
  AND EXISTS(SELECT 1 FROM beauty.business_suite_rollout r WHERE r.enabled OR w.professional_id=ANY(r.test_professionals))
  AND NOT EXISTS(SELECT 1 FROM beauty.professional_client_blocks b
   WHERE b.professional_id=w.professional_id AND b.customer_id=w.customer_id AND b.blocked)
 ) END FROM beauty.in_app_notifications i WHERE i.id=target
$$;
GRANT CREATE ON SCHEMA beauty TO beauty_notification_ops;
ALTER FUNCTION beauty.waitlist_notice_current(uuid) OWNER TO beauty_notification_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_notification_ops;
REVOKE ALL ON FUNCTION beauty.waitlist_notice_current(uuid) FROM PUBLIC,anon,authenticated,beauty_app;

CREATE OR REPLACE FUNCTION beauty.claim_professional_alert_emails()
RETURNS TABLE(id uuid,email text,title text,body text,href text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$ BEGIN
 UPDATE beauty.notification_outbox n SET delivery_status='suppressed',last_error='WAITLIST_OFFER_NO_LONGER_CURRENT',claimed_until=NULL
 FROM beauty.in_app_notifications i WHERE i.id=n.notification_id AND i.kind='waitlist_available'
 AND n.kind='professional_alert' AND n.sent_at IS NULL AND n.delivery_status IS DISTINCT FROM 'suppressed'
 AND (n.claimed_until IS NULL OR n.claimed_until<now()) AND NOT beauty.waitlist_notice_current(i.id);

 UPDATE beauty.notification_outbox n SET delivery_status='failed',last_error='RETRY_WINDOW_EXPIRED',attempts=greatest(attempts,5)
 WHERE n.kind='professional_alert' AND n.sent_at IS NULL AND n.delivery_status IS DISTINCT FROM 'suppressed'
 AND (n.attempts>=5 OR n.due_at<now()-interval '24 hours' OR n.first_attempt_at<=now()-interval '23 hours') AND (n.claimed_until IS NULL OR n.claimed_until<now());

 RETURN QUERY WITH eligible AS(
 SELECT n.id FROM beauty.notification_outbox n JOIN beauty.in_app_notifications i ON i.id=n.notification_id JOIN beauty.users u ON u.id=n.recipient_user_id
 WHERE n.kind='professional_alert' AND n.delivery_status IS DISTINCT FROM 'suppressed' AND n.sent_at IS NULL AND n.due_at<=now() AND (n.claimed_until IS NULL OR n.claimed_until<now()) AND n.attempts<5 AND (n.first_attempt_at IS NULL OR n.first_attempt_at>now()-interval '23 hours')
 AND beauty.arrival_notice_current(i.id) AND beauty.waitlist_notice_current(i.id)
 AND u.status='active' AND u.deleted_at IS NULL AND beauty.notification_allowed(u.id,beauty.notification_category(i.kind),'email')
 AND NOT EXISTS(SELECT 1 FROM beauty.email_suppressions s WHERE s.email=lower(u.email)) ORDER BY n.due_at LIMIT 20 FOR UPDATE OF n SKIP LOCKED
 ),claimed AS(UPDATE beauty.notification_outbox n SET attempts=n.attempts+1,first_attempt_at=coalesce(n.first_attempt_at,now()),claimed_until=now()+interval '5 minutes' FROM eligible e WHERE n.id=e.id RETURNING n.*)
 SELECT n.id,u.email,i.title,i.body,i.href FROM claimed n JOIN beauty.users u ON u.id=n.recipient_user_id JOIN beauty.in_app_notifications i ON i.id=n.notification_id;
END $$;
