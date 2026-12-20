/**
 * Initial, deliberately narrow Academy topic catalogue.
 * These are permitted draft subjects, not courses, trainer approvals,
 * qualification claims or a determination that no licence is needed.
 */
export const ACADEMY_CATEGORIES = [
  {
    id: "braiding",
    label: "Braiding & protective styling",
    topics: [
      { id: "intro-braiding", title: "Foundations of braiding" },
      { id: "cornrows", title: "Cornrows" },
      { id: "knotless-braids", title: "Knotless braids" },
      { id: "twists", title: "Twists & protective styling" },
    ],
    scope: "Beginner-friendly, non-chemical styling. Use safe tension and practice heads.",
  },
  {
    id: "hair-styling",
    label: "Hair & wig styling",
    topics: [
      { id: "blow-dry", title: "Blow-drying & finishing" },
      { id: "occasion-hair", title: "Occasion hairstyling" },
      { id: "wig-styling", title: "Wig styling" },
    ],
    scope: "No chemical treatments, glues or hair-loss treatment claims; use appropriate supervision and heat safety.",
  },
  {
    id: "barbering",
    label: "Barbering foundations",
    topics: [
      { id: "barbering-theory", title: "Barbering theory & styling" },
      { id: "mannequin-barbering", title: "Mannequin-based barbering foundations" },
    ],
    scope: "Theory or supervised mannequin practice only. No live skin work or open-blade shaving.",
  },
  {
    id: "nails",
    label: "Nail artistry",
    topics: [
      { id: "nail-art-basics", title: "Beginner nail art" },
      { id: "press-on-design", title: "Press-on nail design" },
      { id: "nail-tip-design", title: "Decorative nail-tip techniques" },
    ],
    scope: "Practice tips only in the initial release. No live cuticle work, e-file work, gel/acrylic systems or other higher-risk treatments.",
  },
  {
    id: "makeup",
    label: "Makeup artistry",
    topics: [
      { id: "everyday-makeup", title: "Everyday makeup" },
      { id: "soft-glam", title: "Soft glam" },
      { id: "bridal-makeup", title: "Bridal makeup techniques" },
    ],
    scope: "Non-invasive techniques on self or mannequins. Appropriate hygiene and allergy safeguards; no cosmetic procedures.",
  },
  {
    id: "beauty-business",
    label: "Beauty business",
    topics: [
      { id: "business-pricing", title: "Pricing & service planning" },
      { id: "client-management", title: "Client management basics" },
      { id: "business-marketing", title: "Beauty business marketing" },
    ],
    scope: "General business skills, not regulated legal, medical or financial advice.",
  },
  {
    id: "content-creation",
    label: "Content creation",
    topics: [
      { id: "beauty-photography", title: "Beauty photography" },
      { id: "portfolio-building", title: "Portfolio development" },
      { id: "social-media", title: "Social media content" },
    ],
    scope: "Work with consent and suitable image rights; do not use client information without permission.",
  },
] as const;

export type AcademyCategoryId = (typeof ACADEMY_CATEGORIES)[number]["id"];

export function isAcademyTopic(categoryId: unknown, topicId: unknown): boolean {
  if (typeof categoryId !== "string" || typeof topicId !== "string") return false;
  const category = ACADEMY_CATEGORIES.find((entry) => entry.id === categoryId);
  return category?.topics.some((topic) => topic.id === topicId) ?? false;
}

/** Use a separate explicit risk and provider review before publishing any listing. */
export function filterAcademyCategories(categoryId: unknown, query: unknown) {
  const category = typeof categoryId === "string" ? categoryId : "";
  const term = typeof query === "string" ? query.trim().slice(0, 80).toLowerCase() : "";

  return ACADEMY_CATEGORIES.filter((entry) => !category || entry.id === category)
    .map((entry) => {
      const broadMatch = entry.label.toLowerCase().includes(term);
      const topics = entry.topics.filter(
        (topic) => broadMatch || topic.title.toLowerCase().includes(term),
      );
      return { ...entry, topics };
    })
    .filter((entry) => entry.topics.length > 0);
}
