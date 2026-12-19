import Link from "@/components/branded-link";
import { AccessMessage } from "@/components/access-message";
import { AuthFrame } from "@/components/auth-frame";
import { pageAccount } from "@/lib/page-access";
import {
  ACADEMY_CATEGORIES,
  filterAcademyCategories,
} from "@/modules/academy/catalogue";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Academy | GLOHAUS Owner",
  robots: { index: false, follow: false },
};

export default async function AcademyPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[]; q?: string | string[] }>;
}) {
  const access = await pageAccount("admin", "/admin/academy");
  if (!access.account)
    return (
      <AuthFrame>
        <AccessMessage code={access.error ?? undefined} />
      </AuthFrame>
    );
  if (!access.account.roles.includes("owner"))
    return (
      <main id="main" className="admin-workspace">
        <h1>Owner access required</h1>
        <Link href="/admin">Back to dashboard</Link>
      </main>
    );

  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : "";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const entries = filterAcademyCategories(category, q);

  return (
    <main id="main" className="admin-workspace" style={{ maxWidth: 1200, margin: "0 auto" }}>
      <Link href="/admin" className="back-link">← Owner Control Centre</Link>
      <header className="pro-panel" style={{ marginTop: 16 }}>
        <h1>GLOHAUS Academy</h1>
        <p className="lead">Start with practical skills, creative education and beauty business training.</p>
        <p><strong>Private catalogue preparation.</strong> The subjects below are not published courses, approved trainers or bookable sessions. Course submissions and checkout remain closed.</p>
      </header>
      <section className="pro-panel" aria-label="Academy subject filters" style={{ marginTop: 16 }}>
        <h2>Explore course subjects</h2>
        <form action="/admin/academy" method="get" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 210px),1fr))", alignItems: "end" }}>
          <label>
            Search subjects
            <input name="q" defaultValue={q} maxLength={80} placeholder="e.g. knotless braids" />
          </label>
          <label>
            Category
            <select name="category" defaultValue={category}>
              <option value="">All categories</option>
              {ACADEMY_CATEGORIES.map((entry) => (
                <option key={entry.id} value={entry.id}>{entry.label}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="button">Search</button>
          <Link href="/admin/academy" className="button">Clear filters</Link>
        </form>
      </section>
      <section aria-label="Eligible initial Academy course subjects" style={{ display: "grid", gap: 16, margin: "16px 0", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 280px),1fr))" }}>
        {entries.map((entry) => (
          <article className="pro-panel" key={entry.id}>
            <h2>{entry.label}</h2>
            <p>{entry.scope}</p>
            <ul>
              {entry.topics.map((topic) => <li key={topic.id}>{topic.title}</li>)}
            </ul>
            <p>Trainer and course review required before publication.</p>
          </article>
        ))}
      </section>
      {entries.length === 0 && <p role="status">No initial subject matches these filters. <Link href="/admin/academy">View all categories</Link>.</p>}
      <section className="pro-panel">
        <h2>Outside the initial scope</h2>
        <p>Invasive treatments, tattooing, body piercing, injectables, teeth whitening, lasers, microneedling, chemical peels, permanent makeup and other higher-risk practical training are not included in this Academy release.</p>
        <p>Even included topics need a course-specific safety, competence, insurance and applicable premises/licensing review. Course certificates must not imply regulated qualifications without independent evidence.</p>
      </section>
    </main>
  );
}
