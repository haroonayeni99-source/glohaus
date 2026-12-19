import { describe, expect, it } from "vitest";
import {
  ACADEMY_CATEGORIES,
  filterAcademyCategories,
  isAcademyTopic,
} from "../src/modules/academy/catalogue";

describe("Academy initial catalogue", () => {
  it("covers the agreed initial skills without implying live provider listings", () => {
    expect(ACADEMY_CATEGORIES.map(({ id }) => id)).toEqual([
      "braiding", "hair-styling", "barbering", "nails",
      "makeup", "beauty-business", "content-creation",
    ]);
    const topics = ACADEMY_CATEGORIES.flatMap((category) =>
      category.topics.map((topic) => topic.id),
    );
    expect(new Set(topics).size).toBe(topics.length);
    for (const category of ACADEMY_CATEGORIES) {
      for (const topic of category.topics) {
        expect(isAcademyTopic(category.id, topic.id)).toBe(true);
      }
    }
  });

  it.each([
    "tattooing", "body-piercing", "teeth-whitening", "injectables",
    "laser", "microneedling", "chemical-peel", "permanent-makeup",
    "gel-extensions", "acrylic-extensions",
  ])("rejects unapproved topics (%s) even in an approved category", (topic) => {
    for (const category of ACADEMY_CATEGORIES)
      expect(isAcademyTopic(category.id, topic)).toBe(false);
    expect(isAcademyTopic(topic, topic)).toBe(false);
  });

  it("rejects incorrect category/topic pairs and malformed values", () => {
    expect(isAcademyTopic("nails", "cornrows")).toBe(false);
    expect(isAcademyTopic(null, "cornrows")).toBe(false);
    expect(isAcademyTopic("braiding", {})).toBe(false);
  });

  it("filters categories and topics without inventing listings", () => {
    expect(filterAcademyCategories("braiding", "KNOTLESS").flatMap((entry) =>
      entry.topics.map((topic) => topic.id),
    )).toEqual(["knotless-braids"]);
    expect(filterAcademyCategories("nails", "cornrows")).toEqual([]);
    expect(filterAcademyCategories("tattooing", "")).toEqual([]);
    expect(filterAcademyCategories("", "").length).toBe(7);
  });
});
