import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { CourseInformation } from "@/components/academy/course-information";
import { courseMatches } from "@/modules/academy/marketplace";
import { publicAcademyProjection } from "@/modules/academy/public-projection";
import type { Course } from "@/components/academy/shared";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/components/branded-link", () => ({ default: "a" }));
vi.mock("@/components/academy/photos", () => ({
  AcademyPhotos: ({ courseId }: { courseId: string }) =>
    createElement("p", null, `Consent-reviewed photos ${courseId}`),
}));
import { TrainerWorkspace } from "@/components/academy/trainer-workspace";
const course: Course = {
  id: "course",
  trainer_id: "organisation",
  trainer_name: "Training Studio",
  title: "Practical learning",
  description: "Small-group teaching",
  category: "Makeup artistry",
  qualification: "completion",
  accreditation: null,
  starts_at: "2027-04-01T08:00:00Z",
  ends_at: "2027-04-02T15:00:00Z",
  sessions: [
    { starts_at: "2027-04-01T08:00:00Z", ends_at: "2027-04-01T10:00:00Z" },
    { starts_at: "2027-04-02T13:00:00Z", ends_at: "2027-04-02T15:00:00Z" },
  ],
  venue: "London",
  capacity: 4,
  available: 4,
  price_pence: 5000,
  deposit_pence: null,
  status: "published",
  revision: 1,
  learning_outcomes: "Supervised practice",
  requirements: "Bring your practice kit",
  cancellation_terms: "Read the supplied course cancellation conditions",
  level: "Intermediate",
  format: "in_person",
  instructor: {
    name: "Approved Instructor",
    biography: "Experienced practical educator",
    verified_qualifications: "Verified teaching qualification",
  },
};
it("makes projected multi-session and instructor information reachable without publishing supporting evidence", () => {
  const data = publicAcademyProjection({
    courses: [
      {
        ...course,
        instructor: {
          ...course.instructor,
          evidence: "PRIVATE identity evidence",
          email: "private@example.test",
        },
        share_code: "PRIVATE share code",
      },
    ],
    trainers: [],
  });
  const html = renderToStaticMarkup(
    createElement(CourseInformation, { course: data.courses[0] }),
  );
  for (const text of [
    "<details>",
    "Supervised practice",
    "Bring your practice kit",
    "Approved Instructor",
    "Experienced practical educator",
    "Verified teaching qualification",
    "Cancellation terms",
    "2027-04-01T08:00:00Z",
    "2027-04-02T15:00:00Z",
    "09:00",
    "16:00",
  ])
    expect(html).toContain(text);
  expect(html).not.toContain("PRIVATE");
  expect(html).not.toContain("private@example.test");
});
it("uses course dates when no session array exists and does not fabricate omitted instructor or requirements", () => {
  const html = renderToStaticMarkup(
    createElement(CourseInformation, {
      course: {
        ...course,
        sessions: null,
        instructor: null,
        requirements: undefined,
        learning_outcomes: undefined,
        cancellation_terms: undefined,
      },
    }),
  );
  expect(html.match(/<li>/g)).toHaveLength(1);
  expect(html).not.toContain("Your instructor");
  expect(html).not.toContain("Essential requirements");
});
it("finds an organisation course by its approved assigned instructor name", () => {
  const filters = {
    query: "approved instructor",
    location: "",
    date: "",
    category: "",
    format: "",
    level: "",
  };
  expect(courseMatches(course, filters)).toBe(true);
  expect(courseMatches({ ...course, instructor: null }, filters)).toBe(false);
});
it("mounts the existing private photo-permission manager on owned workspace courses", () => {
  const html = renderToStaticMarkup(
    createElement(TrainerWorkspace, {
      data: {
        trainer: {
          user_id: "organisation",
          kind: "partner",
          name: "Training Studio",
          status: "verified",
          verified_until: null,
        },
        courses: [course],
        instructors: [],
        partnersEnabled: true,
        canApply: false,
      },
      manage: true,
      status: "Verified",
    }),
  );
  expect(html).toContain("Consent-reviewed photos course");
  expect(html).not.toContain("Unreviewed remote photo");
});
