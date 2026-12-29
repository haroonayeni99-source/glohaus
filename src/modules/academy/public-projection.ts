import type { Overview } from "@/components/academy/shared";
const courseKeys = [
  "id",
  "trainer_id",
  "trainer_name",
  "title",
  "description",
  "category",
  "qualification",
  "accreditation",
  "sessions",
  "starts_at",
  "ends_at",
  "venue",
  "capacity",
  "available",
  "price_pence",
  "deposit_pence",
  "status",
  "revision",
  "level",
  "format",
  "learning_outcomes",
  "requirements",
  "cancellation_terms",
  "instructor",
];
const trainerKeys = [
  "user_id",
  "kind",
  "name",
  "status",
  "description",
  "biography",
  "verified_qualifications",
];
export function emptyPublicAcademy(): Overview {
  return {
    userId: "",
    partnersEnabled: false,
    klarnaEnabled: false,
    trainers: [],
    courses: [],
    bookings: [],
    reviews: [],
    cases: [],
  };
}
const pick = (record: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(
    keys.filter((k) => k in record).map((k) => [k, record[k]]),
  );
/** Explicit allowlist: never publish raw overviews, credentials, booking data or
 * legacy unreviewed photo URLs. Photo URLs come only from the consent projection. */
export function publicAcademyProjection(
  raw: {
    courses?: Record<string, unknown>[];
    trainers?: Record<string, unknown>[];
    reviews?: Record<string, unknown>[];
  },
  consentReady = false,
): Overview {
  const coursePhotos = (value: unknown) =>
    Array.isArray(value)
      ? value
          .filter(
            (p): p is Record<string, unknown> => !!p && typeof p === "object",
          )
          .filter(
            (p) =>
              typeof p.url === "string" &&
              /^\/api\/academy\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                p.url,
              ),
          )
          .map((p) => pick(p, ["id", "url", "kind", "alt_text"]))
      : [];
  const courses = (raw.courses ?? [])
    .filter((c) => c.status === "published")
    .map((c) => ({
      ...pick(
        c,
        courseKeys.filter((key) => key !== "instructor"),
      ),
      ...(c.instructor && typeof c.instructor === "object"
        ? {
            instructor: pick(c.instructor as Record<string, unknown>, [
              "name",
              "biography",
              "verified_qualifications",
            ]),
          }
        : {}),
      ...(consentReady && Array.isArray(c.photos)
        ? {
            photos: coursePhotos(c.photos),
            image_url: coursePhotos(c.photos)[0]?.url ?? null,
          }
        : {}),
    }));
  const photoUrl = (value: unknown) =>
    typeof value === "string" &&
    /^\/api\/academy\/photos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
      ? value
      : null;
  const trainers = (raw.trainers ?? [])
    .filter((t) => t.status === "verified")
    .map((t) => ({
      ...pick(t, trainerKeys),
      ...(consentReady
        ? {
            profile_image_url: photoUrl(t.profile_image_url),
            cover_image_url: photoUrl(t.cover_image_url),
            portfolio: Array.isArray(t.portfolio)
              ? t.portfolio
                  .filter(
                    (item): item is Record<string, unknown> =>
                      !!item && typeof item === "object",
                  )
                  .filter(
                    (item) =>
                      ["image", "video"].includes(String(item.type)) &&
                      !!photoUrl(item.url),
                  )
                  .slice(0, 20)
                  .map((item) => ({
                    type: item.type as "image" | "video",
                    url: photoUrl(item.url),
                    caption:
                      typeof item.caption === "string"
                        ? item.caption.slice(0, 300)
                        : "",
                  }))
              : [],
          }
        : {}),
    }));
  return {
    ...emptyPublicAcademy(),
    courses: courses as Overview["courses"],
    reviews: (raw.reviews ?? [])
      .filter((r) =>
        (raw.courses ?? []).some(
          (c) => c.status === "published" && c.trainer_id === r.trainer_id,
        ),
      )
      .map((r) =>
        pick(r, [
          "id",
          "course_id",
          "trainer_id",
          "course_title",
          "rating",
          "body",
          "teaching_rating",
          "value_rating",
          "created_at",
          "response_body",
        ]),
      ) as Overview["reviews"],
    trainers: trainers as Overview["trainers"],
  };
}
