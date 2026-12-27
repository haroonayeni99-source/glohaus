-- Owner-issued, account-bound invitations. No bearer credential in links.
CREATE TABLE beauty.admin_invitations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text NOT NULL CHECK(email=lower(trim(email)) AND length(email)<=254),
 permissions text[] NOT NULL DEFAULT '{}' CHECK(permissions <@ ARRAY['applications.view','professionals.approve','trainers.approve','documents.review','professionals.suspend','courses.manage','certificates.review','enquiries.manage','complaints.manage','refunds.authorise','content.moderate']::text[]),
 invited_by uuid NOT NULL REFERENCES beauty.users(id),created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',accepted_by uuid REFERENCES beauty.users(id),accepted_at timestamptz,revoked_at timestamptz
);
CREATE UNIQUE INDEX admin_invitation_pending_email ON beauty.admin_invitations(email) WHERE accepted_at IS NULL AND revoked_at IS NULL;
ALTER TABLE beauty.admin_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.admin_invitations FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.admin_invitations FROM PUBLIC,anon,authenticated,beauty_app;
GRANT SELECT,INSERT,UPDATE ON beauty.admin_invitations TO beauty_admin_ops;
CREATE POLICY admin_invitation_ops ON beauty.admin_invitations TO beauty_admin_ops USING(true) WITH CHECK(true);
GRANT INSERT(user_id,role) ON beauty.user_roles TO beauty_admin_ops;
CREATE POLICY delegated_admin_role_insert ON beauty.user_roles FOR INSERT TO beauty_admin_ops WITH CHECK(role='admin');
CREATE FUNCTION beauty.owner_invite_admin(recipient text,capabilities text[]) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();target uuid;normalized text:=lower(trim(recipient));
BEGIN
 IF normalized IS NULL OR normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR EXISTS(SELECT FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id WHERE lower(u.email)=normalized AND r.role='owner') THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-invite:'||normalized,0));
 UPDATE beauty.admin_invitations SET revoked_at=now() WHERE email=normalized AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at<=now();
 INSERT INTO beauty.admin_invitations(email,permissions,invited_by) VALUES(normalized,capabilities,actor) RETURNING id INTO target;
 INSERT INTO beauty.delegated_admin_audit(actor_id,action,target_id,current_value) VALUES(actor,'admin_invited',target,jsonb_build_object('email',normalized,'permissions',capabilities));RETURN target;
END $$;
CREATE FUNCTION beauty.owner_revoke_admin_invitation(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=beauty.require_owner();old_value jsonb;
BEGIN
 SELECT to_jsonb(i) INTO old_value FROM beauty.admin_invitations i WHERE id=target AND accepted_at IS NULL AND revoked_at IS NULL FOR UPDATE;
 IF old_value IS NULL THEN RAISE EXCEPTION 'INVALID_TRANSITION' USING ERRCODE='22023';END IF;
 UPDATE beauty.admin_invitations SET revoked_at=now() WHERE id=target;
 INSERT INTO beauty.delegated_admin_audit(actor_id,action,target_id,previous,current_value) VALUES(actor,'admin_invitation_revoked',target,old_value,jsonb_build_object('revoked',true));
END $$;
CREATE FUNCTION beauty.accept_my_admin_invitation(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor beauty.users;invitation beauty.admin_invitations;
BEGIN
 SELECT * INTO actor FROM beauty.users WHERE auth_id=beauty.auth_id() AND status='active' AND deleted_at IS NULL AND (restricted_until IS NULL OR restricted_until<=now());
 IF actor.id IS NULL OR current_setting('app.admin_verified',true) IS DISTINCT FROM 'true' OR EXISTS(SELECT FROM beauty.user_roles WHERE user_id=actor.id AND role='owner') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-access:'||actor.id,0));
 SELECT * INTO invitation FROM beauty.admin_invitations WHERE id=target AND email=lower(actor.email) AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 INSERT INTO beauty.user_roles(user_id,role) VALUES(actor.id,'admin') ON CONFLICT DO NOTHING;
 INSERT INTO beauty.delegated_admin_access(user_id,enabled,permissions) VALUES(actor.id,true,invitation.permissions) ON CONFLICT(user_id) DO UPDATE SET enabled=true,permissions=excluded.permissions,revision=delegated_admin_access.revision+1;
 UPDATE beauty.admin_invitations SET accepted_at=now(),accepted_by=actor.id WHERE id=target;
 INSERT INTO beauty.delegated_admin_audit(actor_id,action,target_id,current_value) VALUES(actor.id,'admin_invitation_accepted',target,jsonb_build_object('permissions',invitation.permissions));
END $$;
CREATE FUNCTION beauty.owner_admin_management() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN PERFORM beauty.require_owner();RETURN jsonb_build_object('admins',coalesce((SELECT jsonb_agg(jsonb_build_object('user_id',u.id,'name',u.display_name,'email',u.email,'enabled',coalesce(a.enabled,false),'permissions',coalesce(a.permissions,'{}'::text[]),'revision',coalesce(a.revision,0))) FROM beauty.users u JOIN beauty.user_roles r ON r.user_id=u.id AND r.role='admin' LEFT JOIN beauty.delegated_admin_access a ON a.user_id=u.id WHERE NOT EXISTS(SELECT FROM beauty.user_roles o WHERE o.user_id=u.id AND o.role='owner')),'[]'::jsonb),'invitations',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY created_at DESC) FROM beauty.admin_invitations i),'[]'::jsonb));END $$;
-- Disabling access also cancels unaccepted invitations, so a stale invitation
-- cannot be used to regain access after the Owner removes it.
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) RENAME TO owner_set_admin_access_invitation_base;
REVOKE ALL ON FUNCTION beauty.owner_set_admin_access_invitation_base(uuid,boolean,text[],integer) FROM PUBLIC,anon,authenticated,beauty_app;
CREATE FUNCTION beauty.owner_set_admin_access(target uuid,enabled boolean,permissions text[],expected_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result integer;
BEGIN result:=beauty.owner_set_admin_access_invitation_base(target,enabled,permissions,expected_revision);
 IF NOT enabled THEN UPDATE beauty.admin_invitations SET revoked_at=now() WHERE email=(SELECT lower(email) FROM beauty.users WHERE id=target) AND accepted_at IS NULL AND revoked_at IS NULL;END IF;
 RETURN result;END $$;
GRANT CREATE ON SCHEMA beauty TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_invite_admin(text,text[]) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_revoke_admin_invitation(uuid) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.accept_my_admin_invitation(uuid) OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_admin_management() OWNER TO beauty_admin_ops;
ALTER FUNCTION beauty.owner_set_admin_access(uuid,boolean,text[],integer) OWNER TO beauty_admin_ops;
REVOKE CREATE ON SCHEMA beauty FROM beauty_admin_ops;
REVOKE ALL ON FUNCTION beauty.owner_invite_admin(text,text[]),beauty.owner_revoke_admin_invitation(uuid),beauty.accept_my_admin_invitation(uuid),beauty.owner_admin_management(),beauty.owner_set_admin_access(uuid,boolean,text[],integer) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION beauty.owner_invite_admin(text,text[]),beauty.owner_revoke_admin_invitation(uuid),beauty.accept_my_admin_invitation(uuid),beauty.owner_admin_management(),beauty.owner_set_admin_access(uuid,boolean,text[],integer) TO beauty_app;
