import { WorkspaceIntro } from "@/components/workspace-intro";
import { DiscoverNavigation } from "@/components/discover-navigation";
import Image from "next/image";
import Link from "@/components/branded-link";
import { Bookmark } from "lucide-react";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { publicSocialPosts } from "@/modules/business-tools/repository";
import { SocialThumbnail } from "@/components/social-portfolio";
import { savedPosts } from "@/modules/engagement/repository";
import { AccessMessage } from "@/components/access-message";
import { PublicHeader } from "@/components/public-header";
import { BottomNavigation } from "@/components/bottom-navigation";
export const dynamic = "force-dynamic";
export const metadata = { title: "Saved looks" };
export default async function SavedPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; view?: string }>;
}) {
  const result = await pageAccount();
  if (!result.account)
    return (
      <div className="standalone-message">
        <AccessMessage code={result.error} />
      </div>
    );
  const query = await searchParams;
  const liked = query.view === "liked";
  const value = Number(query.page || 1);
  const page =
    Number.isInteger(value) && value > 0 && value <= 1000 ? value : 1;
  const { posts, social } = await withIdentity(result.account.authId, async (db) => ({
    posts: await savedPosts(db, page, liked ? "liked" : "saved"),
    social: await publicSocialPosts(db, undefined, undefined, { page, liked, saved: !liked }),
  }));
  const pageLink = (number: number) => `/account/saved?page=${number}${liked ? "&view=liked" : ""}`;
  return (
    <>
      <PublicHeader signedIn />
      <main id="main" className="catalog-page">
        <Link className="back-link" href="/discover">
          ← Discover
        </Link>
        <DiscoverNavigation active="saved" />
        <WorkspaceIntro eyebrow="YOUR INSPIRATION COLLECTION" title={liked ? "Liked content" : "Saved looks"}><p>{liked ? "Revisit the posts you have liked." : "Revisit the posts you have saved."}</p></WorkspaceIntro>
        <nav className="workspace-section-links" aria-label="Look collections">
          <Link href="/account/saved" aria-current={!liked ? "page" : undefined}>Saved looks</Link>
          <Link href="/account/saved?view=liked" aria-current={liked ? "page" : undefined}>Liked content</Link>
        </nav>
        {posts.length || social.length ? (
          <div className="saved-look-grid">
            {posts.slice(0, 40).map((post) => (
              <Link
                className="saved-look-card"
                href={`/posts/${post.id}`}
                key={post.id}
              >
                {post.asset_id ? (
                  <div className="saved-look-image">
                    <Image
                      src={`/api/media/${post.asset_id}`}
                      alt={post.title}
                      fill
                      sizes="(max-width: 640px) 50vw, 320px"
                    />
                  </div>
                ) : (
                  <div className="saved-look-placeholder">
                    <Bookmark size={32} aria-hidden />
                  </div>
                )}
                <div>
                  <span className="eyebrow">{post.kind}</span>
                  <h2>{post.title}</h2>
                  <p>
                    {post.business_name} · {post.city}
                  </p>
                </div>
              </Link>
            ))}
            {social.slice(0, 40).map((post) => (
              <Link className="saved-look-card" href={`/discover?social=${post.id}#social-post-${post.id}`} key={`social-${post.id}`}>
                <SocialThumbnail post={post} />
                <div>
                  <span className="eyebrow">{post.platform === "instagram" ? "Instagram" : "TikTok"}</span>
                  <h2>{post.business_name}</h2>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <section className="catalog-empty">
            <Bookmark size={30} aria-hidden />
            <h2>{liked ? "No liked posts yet." : "No saved looks yet."}</h2>
            <p>{liked ? "Like a post in Discover to find it here." : "Save a post in Discover to find it here."}</p>
            <Link className="button" href="/discover">
              Explore inspiration
            </Link>
          </section>
        )}
        <nav className="booking-pagination" aria-label="Saved looks pages">
          {page > 1 && (
            <Link href={pageLink(page - 1)}>← Previous</Link>
          )}
          {(posts.length > 40 || social.length > 40) && (
            <Link href={pageLink(page + 1)}>
              Next page →
            </Link>
          )}
        </nav>
      </main>
      <BottomNavigation active="discover" signedIn />
    </>
  );
}
