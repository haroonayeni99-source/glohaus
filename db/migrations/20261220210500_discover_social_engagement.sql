-- Imported content reactions belong to the viewer's GLOHAUS account.
CREATE TABLE beauty.social_post_engagement (
  user_id uuid NOT NULL REFERENCES beauty.users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES beauty.social_portfolio(id) ON DELETE CASCADE,
  liked boolean NOT NULL DEFAULT false,
  saved boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
ALTER TABLE beauty.social_post_engagement ENABLE ROW LEVEL SECURITY;
ALTER TABLE beauty.social_post_engagement FORCE ROW LEVEL SECURITY;
REVOKE ALL ON beauty.social_post_engagement FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON beauty.social_post_engagement TO beauty_app;
GRANT INSERT(user_id, post_id, liked, saved), UPDATE(liked, saved, updated_at)
  ON beauty.social_post_engagement TO beauty_app;
CREATE POLICY social_engagement_owner ON beauty.social_post_engagement FOR ALL TO beauty_app
  USING (EXISTS (
    SELECT 1 FROM beauty.users u
    WHERE u.id = user_id AND u.auth_id = beauty.auth_id() AND u.status = 'active'
  ))
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM beauty.users u
      WHERE u.id = user_id AND u.auth_id = beauty.auth_id() AND u.status = 'active'
    ) AND EXISTS (SELECT 1 FROM beauty.public_social_portfolio p WHERE p.id = post_id)
  );
CREATE INDEX social_engagement_post_fk ON beauty.social_post_engagement (post_id);
