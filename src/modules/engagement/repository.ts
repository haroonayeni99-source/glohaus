import "server-only";
import type { SqlClient } from "@/modules/accounts/repository";
import { AccessError } from "@/modules/accounts/domain";
import {
  engagementSchema,
  type Engagement,
  type EngagementMap,
} from "./domain";
import type { PublicPost } from "@/modules/posts/domain";
export async function saveEngagement(
  db: SqlClient,
  userId: string,
  postId: string,
  input: Engagement,
) {
  const value = engagementSchema.parse(input);
  if (
    !(
      await db.query("SELECT id FROM beauty.public_posts WHERE id=$1", [postId])
    ).rows.length
  )
    throw new AccessError("FORBIDDEN", 403);
  await db.query(
    "INSERT INTO beauty.post_engagement(user_id,post_id,liked,saved) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,post_id) DO UPDATE SET liked=excluded.liked,saved=excluded.saved",
    [userId, postId, value.liked, value.saved],
  );
  return value;
}
export async function viewerEngagement(
  db: SqlClient,
  ids: string[],
): Promise<EngagementMap> {
  if (!ids.length) return {};
  const rows = (
    await db.query<{ post_id: string; liked: boolean; saved: boolean }>(
      "SELECT post_id,liked,saved FROM beauty.post_engagement WHERE post_id=ANY($1::uuid[])",
      [ids],
    )
  ).rows;
  return Object.fromEntries(
    rows.map((row) => [row.post_id, { liked: row.liked, saved: row.saved }]),
  );
}
export async function savedPosts(db: SqlClient, page: number, filter: "liked" | "saved" = "saved") {
  return (
    await db.query<PublicPost>(
      `SELECT p.*,
        media.media_type AS asset_media_type,
        media.mime_type AS asset_mime_type
       FROM beauty.public_posts p
       JOIN beauty.post_engagement e ON e.post_id=p.id
       LEFT JOIN beauty.public_media_assets media
         ON media.id=(to_jsonb(p)->>'asset_id')::uuid
       WHERE e.${filter === "liked" ? "liked" : "saved"}
       ORDER BY e.created_at DESC,e.post_id DESC
       LIMIT 41 OFFSET $1`,
      [(page - 1) * 40],
    )
  ).rows;
}

export async function saveSocialEngagement(
  db: SqlClient,
  userId: string,
  postId: string,
  value: Engagement,
) {
  if (!value.liked && !value.saved) {
    await db.query(
      "DELETE FROM beauty.social_post_engagement WHERE user_id=$1 AND post_id=$2",
      [userId, postId],
    );
    return value;
  }
  const result = await db.query(
    `INSERT INTO beauty.social_post_engagement(user_id,post_id,liked,saved)
     SELECT $1, id, $3, $4 FROM beauty.public_social_portfolio WHERE id=$2
     ON CONFLICT(user_id,post_id) DO UPDATE SET
       liked=excluded.liked,saved=excluded.saved,updated_at=now()
     RETURNING post_id`,
    [userId, postId, value.liked, value.saved],
  );
  if (!result.rows.length) throw new AccessError("FORBIDDEN", 403);
  return value;
}

export async function viewerSocialEngagement(db: SqlClient, ids: string[]): Promise<EngagementMap> {
  if (!ids.length) return {};
  const rows = (await db.query<{ post_id: string } & Engagement>(
    "SELECT post_id,liked,saved FROM beauty.social_post_engagement WHERE post_id=ANY($1::uuid[])",
    [ids],
  )).rows;
  return Object.fromEntries(rows.map(({ post_id, liked, saved }) => [post_id, { liked, saved }]));
}
