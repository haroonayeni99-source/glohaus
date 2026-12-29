import type { Course } from "@/components/academy/shared";

export const trainingFormats = {
  in_person: "In person",
  online: "Online",
  blended: "Blended",
} as const;
export function courseMatches(
  course: Course,
  filters: {
    query: string;
    location: string;
    date: string;
    category: string;
    format: string;
    level: string;
  },
) {
  const search = [
    course.title,
    course.description,
    course.trainer_name,
    course.instructor?.name,
  ]
    .join(" ")
    .toLowerCase();
  const sessions = course.sessions?.length
    ? course.sessions
    : [{ starts_at: course.starts_at }];
  return (
    course.status === "published" &&
    (!filters.category || course.category === filters.category) &&
    (!filters.format || (course.format ?? "in_person") === filters.format) &&
    (!filters.level || (course.level ?? "Beginner") === filters.level) &&
    search.includes(filters.query.trim().toLowerCase()) &&
    course.venue
      .toLowerCase()
      .includes(filters.location.trim().toLowerCase()) &&
    (!filters.date ||
      sessions.some(
        (session) =>
          new Intl.DateTimeFormat("en-CA", {
            timeZone: "Europe/London",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date(session.starts_at)) === filters.date,
      ))
  );
}
