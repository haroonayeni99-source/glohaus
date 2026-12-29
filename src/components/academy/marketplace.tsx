"use client";
import { useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Search,
  MapPin,
  CalendarDays,
  GraduationCap,
} from "lucide-react";
import Link from "@/components/branded-link";
import { academyCategories } from "@/modules/academy/contract";
import { courseMatches, trainingFormats } from "@/modules/academy/marketplace";
import { useAcademy, cash, dateLabel, type Course } from "./shared";
import styles from "./academy.module.css";

export function CourseCard({ course }: { course: Course }) {
  const { preview } = useAcademy();
  const href = preview
    ? `/admin/academy/preview?course=${course.id}`
    : `/academy/courses/${course.id}`;
  return (
    <article className={styles.courseCard}>
      <Link
        className={styles.courseImage}
        href={href}
        aria-label={`View ${course.title}`}
      >
        {course.image_url ? (
          <Image
            src={course.image_url}
            alt={course.title}
            fill
            sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 33vw"
            unoptimized
          />
        ) : (
          <span className={styles.imagePlaceholder}>
            <GraduationCap size={40} aria-hidden />
            <span>{course.category}</span>
          </span>
        )}
      </Link>
      <div className={styles.courseBody}>
        <h3>
          <Link href={href}>{course.title}</Link>
        </h3>
        <div className={styles.courseLine}>
          <p>
            {course.format === "online" ? "Online" : course.venue} ·{" "}
            {trainingFormats[course.format as keyof typeof trainingFormats] ??
              "In person"}
          </p>
          <strong>{cash(course.price_pence)}</strong>
        </div>
        <p>
          <time dateTime={course.starts_at}>{dateLabel(course.starts_at)}</time>
        </p>
        <Link className={styles.viewCourse} href={href}>
          View course <ArrowRight size={17} aria-hidden />
        </Link>
      </div>
    </article>
  );
}
export function AcademyMarketplace({
  initialQuery = "",
  trainerId,
}: {
  initialQuery?: string;
  trainerId?: string | null;
}) {
  const { data } = useAcademy();
  const [query, setQuery] = useState(initialQuery),
    [location, setLocation] = useState(""),
    [date, setDate] = useState("");
  const [category, setCategory] = useState(""),
    [format, setFormat] = useState(""),
    [level, setLevel] = useState("");
  const matches = data.courses
    .filter(
      (c) =>
        (!data.publicCourseIds || data.publicCourseIds.includes(c.id)) &&
        (!trainerId || c.trainer_id === trainerId) &&
        courseMatches(c, { query, location, date, category, format, level }),
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const educators = data.trainers.filter(
    (t) =>
      t.status === "verified" &&
      matches.some((c) => c.trainer_id === t.user_id),
  );
  const trainer = trainerId
    ? data.trainers.find((t) => t.user_id === trainerId)
    : null;
  return (
    <div className={styles.marketplace}>
      {trainer ? (
        <section className={styles.trainerHero}>
          {trainer.cover_image_url && (
            <Image
              className={styles.trainerCover}
              src={trainer.cover_image_url}
              alt=""
              width={1400}
              height={400}
              unoptimized
            />
          )}
          {trainer.profile_image_url && (
            <Image
              className={styles.educatorPortrait}
              src={trainer.profile_image_url}
              alt=""
              width={96}
              height={96}
              unoptimized
            />
          )}
          <h1>{trainer.name}</h1>
          <p>{trainer.description}</p>
          <p>{trainer.biography}</p>
          {trainer.verified_qualifications && (
            <p>Verified qualifications · {trainer.verified_qualifications}</p>
          )}
          {trainer.portfolio?.length ? (
            <div className={styles.portfolio}>
              {trainer.portfolio.map((item, i) =>
                item.type === "video" ? (
                  <video
                    key={i}
                    src={item.url}
                    controls
                    preload="none"
                    aria-label={item.caption || "Course demonstration"}
                  />
                ) : (
                  <Image
                    key={i}
                    src={item.url}
                    alt={item.caption || "Training portfolio"}
                    width={400}
                    height={300}
                    unoptimized
                  />
                ),
              )}
            </div>
          ) : null}
        </section>
      ) : (
        <section
          className={styles.masterclassHero}
          aria-labelledby="academy-heading"
        >
          <div className={styles.heroCopy}>
            <h1 id="academy-heading">Master your craft.</h1>
            <p>
              Learn from beauty professionals
              <br className={styles.desktopBreak} /> and industry experts.
            </p>
            <a className={styles.exploreCourses} href="#upcoming-masterclasses">
              Explore courses <ArrowRight aria-hidden />
            </a>
          </div>
          <div className={styles.heroImage}>
            <Image
              src="/images/academy/masterclass-hero.webp"
              alt="A beauty educator demonstrating makeup techniques to a small class"
              fill
              priority
              sizes="(max-width: 600px) 100vw, 63vw"
            />
          </div>
        </section>
      )}
      <div className={styles.marketContent}>
        <form
          className={styles.marketSearch}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            document
              .getElementById("upcoming-masterclasses")
              ?.scrollIntoView({ block: "start" });
          }}
        >
          <label>
            <Search size={20} aria-hidden />
            <span className={styles.srOnly}>What do you want to learn?</span>
            <input
              type="search"
              placeholder="What do you want to learn?"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label>
            <MapPin size={20} aria-hidden />
            <span className={styles.srOnly}>Location</span>
            <input
              placeholder="Any location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </label>
          <label>
            <CalendarDays size={20} aria-hidden />
            <span className={styles.srOnly}>Course date (UK time)</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <button type="submit" aria-label="Search courses">
            <Search size={22} aria-hidden />
          </button>
        </form>
        <nav className={styles.categoryTabs} aria-label="Course categories">
          {["", ...academyCategories].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => setCategory(value)}
            >
              {value || "All courses"}
            </button>
          ))}
        </nav>
        <section
          id="upcoming-masterclasses"
          className={styles.upcoming}
          aria-labelledby="upcoming-heading"
        >
          <div className={styles.sectionHeading}>
            <h2 id="upcoming-heading">
              {trainer ? "Available masterclasses" : "Upcoming masterclasses"}
            </h2>
            <details className={styles.moreFilters}>
              <summary>Training options</summary>
              <div className={styles.filters}>
                <label>
                  Format
                  <select
                    aria-label="Training format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                  >
                    <option value="">Any format</option>
                    {Object.entries(trainingFormats).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Level
                  <select
                    aria-label="Training level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                  >
                    <option value="">Any level</option>
                    {["Beginner", "Intermediate", "Advanced", "All levels"].map(
                      (value) => (
                        <option key={value}>{value}</option>
                      ),
                    )}
                  </select>
                </label>
              </div>
            </details>
          </div>
          <p className={styles.srOnly} role="status">
            {matches.length} courses found
          </p>
          {matches.length ? (
            <div className={styles.courseGrid}>
              {matches.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <h3>
                {data.catalogueUnavailable
                  ? "Courses are temporarily unavailable"
                  : "No masterclasses found"}
              </h3>
              <p>
                {data.catalogueUnavailable
                  ? "Please try again shortly."
                  : "Try another category, location or date. New courses appear here once approved."}
              </p>
              {data.catalogueUnavailable && (
                <button type="button" onClick={() => window.location.reload()}>
                  Retry loading courses
                </button>
              )}
              {(!data.catalogueUnavailable ||
                query ||
                location ||
                date ||
                category ||
                format ||
                level) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setLocation("");
                    setDate("");
                    setCategory("");
                    setFormat("");
                    setLevel("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </section>
        {!trainer && educators.length > 0 && (
          <section aria-labelledby="educators-heading">
            <h2 id="educators-heading">
              Featured educators &amp; training providers
            </h2>
            <div className={styles.educatorGrid}>
              {educators.slice(0, 6).map((t) => (
                <Link
                  className={styles.educator}
                  key={t.user_id}
                  href={`/academy/trainers/${t.user_id}`}
                >
                  {t.profile_image_url ? (
                    <Image
                      className={styles.educatorPortrait}
                      src={t.profile_image_url}
                      alt=""
                      width={72}
                      height={72}
                      unoptimized
                    />
                  ) : (
                    <GraduationCap aria-hidden size={32} />
                  )}
                  <span>
                    <strong>{t.name}</strong>
                    <span>
                      {t.kind === "partner"
                        ? "Training organisation"
                        : "Independent educator"}
                    </span>
                  </span>
                  <ArrowRight size={18} aria-hidden />
                </Link>
              ))}
            </div>
          </section>
        )}
        {!trainer && (
          <section
            className={styles.trainingChoices}
            aria-label="Training formats"
          >
            {["in_person", "online", "blended"].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={format === value}
                onClick={() => setFormat(format === value ? "" : value)}
              >
                {trainingFormats[value as keyof typeof trainingFormats]}{" "}
                training <ArrowRight size={18} aria-hidden />
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
