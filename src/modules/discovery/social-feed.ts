import {
  socialPostLink,
  type PublicSocialPost,
} from "@/modules/business-tools/domain";
/** Presentation defence only: the existing restricted public view remains the authority. */
export function discoverySocialPosts(posts: PublicSocialPost[]) {
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  return posts.filter((post) => {
    if (
      seen.has(post.id) ||
      post.publication_status !== "published" ||
      post.source_available !== true
    )
      return false;
    try {
      if (socialPostLink(post.original_url).platform !== post.platform)
        return false;
    } catch {
      return false;
    }
    const count = counts.get(post.professional_id) || 0;
    // Match the former compact portfolio: at most 24 professionals, three posts each.
    if (count >= 3 || (!count && counts.size >= 24)) return false;
    counts.set(post.professional_id, count + 1);
    seen.add(post.id);
    return true;
  });
}
