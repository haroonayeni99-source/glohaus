"use client";
import { SocialCard } from "./social-portfolio";
import type { PublicSocialPost } from "@/modules/business-tools/domain";
import "./discovery-social-slides.css";
/** Reuses existing cards, click-to-load embeds, attribution, reporting and booking links. */
export function DiscoverySocialSlides({
  posts,
}: {
  posts: PublicSocialPost[];
}) {
  return (
    <>
      {posts.map((post) => (
        <section
          className="feed-slide feed-social-slide"
          id={`social-post-${post.id}`}
          key={post.id}
          aria-label={`${post.platform === "instagram" ? "Instagram" : "TikTok"} work by ${post.business_name}`}
        >
          <SocialCard post={post} />
        </section>
      ))}
    </>
  );
}
