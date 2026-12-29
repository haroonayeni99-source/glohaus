// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { discoverySocialPosts } from "@/modules/discovery/social-feed";
import { DiscoverySocialSlides } from "@/components/discovery-social-slides";
import type { PublicSocialPost } from "@/modules/business-tools/domain";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/discover",
}));
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement("a", props, children),
}));
vi.mock("next/image", () => ({
  default: ({
    unoptimized,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => {
    void unoptimized;
    return React.createElement("img", props);
  },
}));
const post: PublicSocialPost = {
  id: "social-1",
  platform: "instagram",
  original_url: "https://www.instagram.com/reel/EXAMPLE/",
  caption: "Existing authorised work",
  source_created_at: null,
  service_id: null,
  publication_status: "published",
  sort_order: 0,
  source_available: true,
  professional_id: "pro",
  slug: "studio",
  business_name: "Studio",
  service_name: null,
  price_pence: null,
};
it("retains only unique published, source-eligible posts from the existing supported platforms", () => {
  const invalid = [
    { ...post, id: "draft", publication_status: "draft" },
    { ...post, id: "hidden", publication_status: "hidden" },
    { ...post, id: "gone", source_available: false },
    { ...post, id: "unknown", source_available: undefined },
    { ...post, id: "mismatch", platform: "tiktok" as const },
    { ...post, id: "unsafe", original_url: "https://example.test/private" },
  ];
  expect(discoverySocialPosts([post, post, ...invalid])).toEqual([post]);
});
it("places authorised content in vertical feed slides with attribution, original links and existing booking actions", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    React.createElement(DiscoverySocialSlides, { posts: [post] }),
  );
  expect(root.querySelectorAll(".feed-slide.feed-social-slide")).toHaveLength(
    1,
  );
  expect(root.textContent).toContain("Instagram");
  expect(root.textContent).toContain("Studio");
  expect(
    root.querySelector(`a[href="${post.original_url}"]`)?.textContent,
  ).toContain("View original post");
  expect(root.querySelector('a[href="/p/studio#services"]')).not.toBeNull();
  expect(root.querySelector("iframe")).toBeNull();
  expect(root.querySelector("dialog iframe")).toBeNull();
  expect(root.querySelector("button")?.textContent).toBe("Preview");
});
it("reuses TikTok's existing opt-in player without making automatic provider requests", () => {
  const p = {
    ...post,
    platform: "tiktok" as const,
    original_url: "https://www.tiktok.com/@studio/video/1234567890123456789",
  };
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(
    React.createElement(DiscoverySocialSlides, { posts: [p] }),
  );
  expect(root.querySelector("iframe")).toBeNull();
  expect(root.querySelector("button")?.textContent).toBe("Preview");
  expect(root.querySelector(`a[href="${p.original_url}"]`)).not.toBeNull();
});

it("preserves the existing compact portfolio's professional and per-professional bounds", () => {
  const many = Array.from({ length: 30 }, (_, pro) =>
    Array.from({ length: 5 }, (_, i) => ({
      ...post,
      id: `${pro}-${i}`,
      professional_id: `professional-${pro}`,
    })),
  ).flat();
  const visible = discoverySocialPosts(many);
  expect(visible).toHaveLength(72);
  expect(new Set(visible.map((p) => p.professional_id)).size).toBe(24);
  for (const id of new Set(visible.map((p) => p.professional_id)))
    expect(visible.filter((p) => p.professional_id === id)).toHaveLength(3);
});


it("uses the live service route and preserves pence in the displayed starting price", () => {
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(React.createElement(DiscoverySocialSlides, {
    posts: [{ ...post, service_id: "service-1", service_name: "Braid styling", price_pence: 4250 }],
  }));
  const booking = root.querySelector('a[href="/p/studio?bookService=service-1#booking"]');
  expect(booking?.textContent).toBe("Book Braid styling · from £42.50");
});
