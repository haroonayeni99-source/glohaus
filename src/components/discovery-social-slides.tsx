"use client";

import { useRef, useState } from "react";
import Link from "./branded-link";
import { SocialCard, SocialThumbnail } from "./social-portfolio";
import type { PublicSocialPost } from "@/modules/business-tools/domain";
import type { ReactNode } from "react";
import "./discovery-social-slides.css";

function SocialSlide({ post, follow, actions }: { post: PublicSocialPost; follow?: ReactNode; actions?: ReactNode }) {
  const preview = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const platform = post.platform === "instagram" ? "Instagram" : "TikTok";
  const hasService = Boolean(post.service_id && post.service_name && post.price_pence !== null);
  const price = post.price_pence === null ? null : new Intl.NumberFormat("en-GB", {
    style: "currency", currency: "GBP",
  }).format(post.price_pence / 100);
  const booking = hasService
    ? `/p/${post.slug}?bookService=${encodeURIComponent(post.service_id!)}#booking`
    : `/p/${post.slug}#services`;

  return (
    <section
      className="feed-slide feed-social-slide"
      id={`social-post-${post.id}`}
      aria-label={`${platform} work by ${post.business_name}`}
    >
      <div className="discover-social-media"><SocialThumbnail post={post} /></div>
      <div className="feed-shade" />
      <div className="feed-overline"><span>{platform}</span></div>
      <div className="feed-caption discover-social-caption">
        <Link className="editorial-author" href={`/p/${post.slug}`}>
          <span aria-hidden>{post.business_name.slice(0, 1)}</span>
          {post.business_name}
        </Link>
        {follow}
        {post.caption && <p className="discover-social-description">{post.caption}</p>}
        <Link className="feed-cta" href={booking}>
          {hasService ? `Book ${post.service_name} · from ${price}` : "View services"}
        </Link>
        <div className="discover-social-links">
          <button type="button" onClick={() => {
            setOpen(true);
            preview.current?.showModal();
          }}>Preview</button>
          <a href={post.original_url} target="_blank" rel="noopener noreferrer">View original post ↗</a>
        </div>
      </div>
      {actions}
      <dialog ref={preview} aria-label={`${platform} post by ${post.business_name}`} onClose={() => setOpen(false)}>
        <form method="dialog"><button type="submit">Close preview</button></form>
        {open && <SocialCard post={post} />}
      </dialog>
    </section>
  );
}

export function DiscoverySocialSlides({ posts, renderFollow, renderActions }: {
  posts: PublicSocialPost[];
  renderActions?: (post: PublicSocialPost) => ReactNode;
  renderFollow?: (post: PublicSocialPost) => ReactNode;
}) {
  return posts.map(post => <SocialSlide key={post.id} post={post} follow={renderFollow?.(post)} actions={renderActions?.(post)} />);
}
