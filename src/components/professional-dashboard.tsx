import { ProfessionalActivityStatus } from "./professional-activity-status";
import type { MyActivity } from "@/modules/professional-activity/domain";
import { ProfessionalNextSteps } from "./professional-next-steps";
import type { SetupProgress } from "@/modules/professionals/setup";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Eye,
  ImagePlus,
  Plus,
  Star,
  UserRoundCheck,
  Users,
  Radio,
  LockKeyhole,
  MessageSquare,
  PackageCheck,
  ShoppingBag,
  ShieldCheck,
  BadgeCheck,
  CircleAlert,
  Share2,
  Copy,
} from "lucide-react";
import type { Account } from "@/modules/accounts/domain";
import type { ProfessionalDashboard as DashboardData } from "@/modules/dashboard/repository";
import { money } from "@/modules/professionals/domain";
import { ProfessionalNavigation } from "./professional-navigation";

function appointmentDate(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(new Date(value));
}

export function ProfessionalDashboard({
  account,
  data,
  setup = null,
  activity = null,
  businessOverview = null,
}: {
  account: Account;
  data: DashboardData;
  setup?: SetupProgress | null;
  activity?: MyActivity | null;
  businessOverview?: React.ReactNode;
}) {
  const businessName = data.profile?.businessName || account.displayName;
  const incomplete =
    !data.profile ||
    data.profile.publicationStatus !== "published" ||
    data.stats.activeServices === 0;
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="dashboard"
        displayName={account.displayName}
        professionalId={account.professionalId}
      />
      <main id="main" className="pro-main pro-dashboard-home">
        <section className="pro-welcome">
          <div>
            <p className="pro-kicker">GLOHAUS PRO</p>
            <h1>Good to see you, {account.displayName}.</h1>
            <p>
              {incomplete
                ? "Finish the essentials to make your business page ready for clients."
                : `${businessName} is ready for appointments. Keep your week in view here.`}
            </p>
          </div>
          <Link
            className="pro-icon-button"
            href="/professional/profile"
            aria-label="Manage your profile"
          >
            <Plus size={20} aria-hidden />
            <span>Manage profile</span>
          </Link>
        </section>

        {businessOverview}
        {activity && <ProfessionalActivityStatus initial={activity} />}
        {setup?.specialities === false && (
          <p className="form-notice">
            Please confirm your actual categories and specialities. Your
            existing services are preserved.{" "}
            <Link href="/professional/services#specialities">
              Choose specialities →
            </Link>
          </p>
        )}
        {setup && <ProfessionalNextSteps progress={setup} />}
        {data.access && (
          <section
            className="pro-setup-card"
            aria-label="Professional verification status"
          >
            <div>
              <span className="pro-inline-icon">
                {data.access.status === "verified" ? (
                  <BadgeCheck size={17} aria-hidden />
                ) : data.access.status === "restricted" ? (
                  <CircleAlert size={17} aria-hidden />
                ) : (
                  <ShieldCheck size={17} aria-hidden />
                )}
              </span>
              <div>
                <p className="pro-kicker">IDENTITY & MARKETPLACE ACCESS</p>
                <h2>
                  {data.access.status === "verified"
                    ? "Identity verified."
                    : data.access.status === "pending"
                      ? "Verification in progress."
                      : data.access.status === "restricted"
                        ? "Marketplace access restricted."
                        : "Start free. Verify when you’re ready for more."}
                </h2>
                <p>
                  {data.access.status === "verified"
                    ? "Your verified marketplace features are unlocked, subject to your plan and account standing."
                    : data.access.status === "pending"
                      ? "Stripe is reviewing your information. Continue verification if more details are requested."
                      : data.access.status === "restricted"
                        ? "Paid marketplace activity is limited while this account is reviewed."
                        : `You can publish your profile and accept Starter bookings before verification. You have ${data.access.starterBookingsRemaining ?? 0} of 5 starter bookings remaining. Unverified services are limited to £200 and paid in full through GLOHAUS at booking; verification unlocks partial deposits, higher-value services, product selling and withdrawals.`}
                </p>
              </div>
            </div>
            {data.access.status !== "verified" &&
              data.access.status !== "restricted" && (
                <Link
                  className="pro-pink-button"
                  href="/professional/profile#verification"
                >
                  {data.access.status === "pending"
                    ? "Continue verification"
                    : "Verify identity"}
                  <ArrowUpRight size={16} aria-hidden />
                </Link>
              )}
          </section>
        )}

        {incomplete && (
          <section className="pro-setup-card" aria-label="Complete your setup">
            <div>
              <span className="pro-inline-icon">
                <UserRoundCheck size={17} aria-hidden />
              </span>
              <div>
                <p className="pro-kicker">YOUR BUSINESS SETUP</p>
                <h2>Make your page ready to book.</h2>
                <p>
                  Add the details clients need, set working hours and publish an
                  active service.
                </p>
              </div>
            </div>
            <Link className="pro-pink-button" href="/professional/setup">
              Continue setup <ArrowUpRight size={16} aria-hidden />
            </Link>
          </section>
        )}

        <section className="pro-stat-grid" aria-label="Business overview">
          <article>
            <CalendarDays size={19} aria-hidden />
            <strong>{data.stats.newBookings}</strong>
            <span>New bookings today</span>
          </article>
          <article>
            <Clock3 size={19} aria-hidden />
            <strong>{data.stats.upcomingAppointments}</strong>
            <span>Upcoming appointments</span>
          </article>
          <article>
            <CircleDollarSign size={19} aria-hidden />
            <strong>
              {data.wallet ? money(data.wallet.pendingPence) : "Unavailable"}
            </strong>
            <span>Pending earnings</span>
          </article>
          <article>
            <Star size={19} aria-hidden />
            <strong>
              {data.stats.rating === null ? "—" : data.stats.rating.toFixed(1)}
            </strong>
            <span>
              {data.stats.reviewCount
                ? `${data.stats.reviewCount} verified ${data.stats.reviewCount === 1 ? "review" : "reviews"}`
                : "No reviews yet"}
            </span>
          </article>
        </section>

        <section className="pro-panel" aria-label="Business insights">
          <div className="pro-panel-title">
            <div>
              <p className="pro-kicker">BUSINESS INSIGHTS</p>
              <h2>Your business at a glance</h2>
            </div>
            <span className="pro-status pro-status-confirmed">
              {data.plan === "starter"
                ? "Pro feature"
                : data.plan === "pro"
                  ? "Pro"
                  : "Premium"}
            </span>
          </div>

          {data.insights ? (
            <>
              <div className="pro-stat-grid">
                <article>
                  <strong>
                    {money(data.insights.completedServiceValuePence)}
                  </strong>
                  <span>Completed service value · 30 days</span>
                </article>
                <article>
                  <strong>{data.insights.completedBookings}</strong>
                  <span>Completed bookings · 30 days</span>
                </article>
                <article>
                  <strong>{data.insights.repeatClients}</strong>
                  <span>Repeat clients</span>
                </article>
                <article>
                  <strong>
                    {money(data.insights.averageServiceValuePence)}
                  </strong>
                  <span>Average completed service value</span>
                </article>
                <article>
                  <strong>{data.insights.cancellationRate.toFixed(1)}%</strong>
                  <span>Cancellation rate · 30 days</span>
                </article>
                <article>
                  <strong>{data.insights.busiestWeekday ?? "—"}</strong>
                  <span>Busiest weekday · 30 days</span>
                </article>
              </div>
              {data.plan === "premium" && (
                <div className="pro-finance-notice">
                  <CircleDollarSign size={18} aria-hidden />
                  <span>
                    Premium insight:{" "}
                    {data.insights.quietestWeekday
                      ? `${data.insights.quietestWeekday} is currently your quietest booking day. Use it for targeted offers, rebooking campaigns or last-minute availability.`
                      : "Complete more bookings to unlock quiet-period recommendations."}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="pro-empty-state">
              <CircleDollarSign size={29} aria-hidden />
              <h3>See more about your bookings</h3>
              <p>
                Pro and Premium include booking trends, repeat clients and
                cancellation rates. Compare plans to see what is included.
              </p>
              <Link href="/professional/plans">Compare professional plans</Link>
            </div>
          )}
        </section>

        <section
          className="pro-live-card"
          aria-label="GLOHAUS Live eligibility"
        >
          <div className="pro-panel-title">
            <div>
              <p className="pro-kicker">GLOHAUS LIVE</p>
              <h2>Build your community. Unlock LIVE.</h2>
            </div>
            <Radio size={24} aria-hidden />
          </div>
          <p>
            LIVE is earned by established GLOHAUS professionals. Keep bringing
            genuine clients into your community and completing bookings through
            GLOHAUS.
          </p>
          <div className="pro-live-requirements">
            <div>
              <span>
                <Users size={17} aria-hidden /> Followers
              </span>
              <strong>
                {data.live?.followers ?? data.stats.followerCount} /{" "}
                {data.live?.followersRequired ?? 500}
              </strong>
              <progress
                max={500}
                value={Math.min(
                  data.live?.followers ?? data.stats.followerCount,
                  data.live?.followersRequired ?? 500,
                )}
              />
            </div>
            <div>
              <span>
                <CalendarDays size={17} aria-hidden /> Completed bookings
              </span>
              <strong>
                {data.live?.completedBookings ?? data.stats.completedBookings} /{" "}
                {data.live?.completedBookingsRequired ?? 10}
              </strong>
              <progress
                max={10}
                value={Math.min(
                  data.live?.completedBookings ?? data.stats.completedBookings,
                  data.live?.completedBookingsRequired ?? 10,
                )}
              />
            </div>
          </div>
          <Link className="pro-dark-button" href="/professional/live">
            {data.live?.eligible ? (
              <Radio size={16} aria-hidden />
            ) : (
              <LockKeyhole size={16} aria-hidden />
            )}{" "}
            {data.live?.eligible ? "Go LIVE" : "View LIVE requirements"}
          </Link>
          <small>
            Verification: {data.live?.verified ? "complete" : "required"} ·
            Account standing: {data.live?.goodStanding ? "good" : "restricted"}{" "}
            · Moderation:{" "}
            {data.live?.seriousModerationRestriction
              ? "restriction active"
              : "clear"}
          </small>
        </section>

        {data.referral && (
          <section
            id="referrals"
            className="pro-panel"
            aria-label="Professional referral code"
          >
            <div className="pro-panel-title">
              <div>
                <p className="pro-kicker">GROW GLOHAUS</p>
                <h2>Your referral code</h2>
                <Link href="/professional/performance">
                  View my performance →
                </Link>
              </div>
              <Share2 size={22} aria-hidden />
            </div>
            <p>
              Share your code when inviting clients or other beauty
              professionals to GLOHAUS.
            </p>
            <div className="pro-finance-notice">
              <Copy size={18} aria-hidden />
              <strong>{data.referral.code}</strong>
              <span>
                {data.referral.totalReferrals} referred ·{" "}
                {data.referral.qualifiedReferrals} qualified
              </span>
            </div>
            <p>
              Referral link:{" "}
              <strong>{`https://www.glohaus.shop/sign-up?ref=${data.referral.code}`}</strong>
            </p>
          </section>
        )}

        <section
          className="pro-quick-actions"
          aria-label="Professional quick actions"
        >
          <Link href="/professional/bookings">
            <CalendarDays size={18} aria-hidden />
            <span>
              <strong>Bookings</strong>
              <small>See your upcoming week</small>
            </span>
          </Link>
          <Link href="/messages?view=professional">
            <MessageSquare size={18} aria-hidden />
            <span>
              <strong>Messages</strong>
              <small>
                {data.stats.unreadMessages
                  ? `${data.stats.unreadMessages} unread`
                  : "Client conversations"}
              </small>
            </span>
          </Link>
          <Link href="/professional/services">
            <Plus size={18} aria-hidden />
            <span>
              <strong>Manage services</strong>
              <small>Update your menu and pricing</small>
            </span>
          </Link>
          <Link href="/professional/availability">
            <Clock3 size={18} aria-hidden />
            <span>
              <strong>Availability</strong>
              <small>Set hours and time off</small>
            </span>
          </Link>
          <Link href="/professional/products">
            <ShoppingBag size={18} aria-hidden />
            <span>
              <strong>Products</strong>
              <small>Create products and manage stock</small>
            </span>
          </Link>
          <Link href="/professional/orders">
            <PackageCheck size={18} aria-hidden />
            <span>
              <strong>Shop orders</strong>
              <small>
                {data.stats.openOrders
                  ? `${data.stats.openOrders} to fulfil`
                  : "No orders waiting"}
              </small>
            </span>
          </Link>
          <Link href="/professional/posts">
            <ImagePlus size={18} aria-hidden />
            <span>
              <strong>Create a post</strong>
              <small>Share a look or tutorial</small>
            </span>
          </Link>
        </section>

        <section className="pro-dashboard-grid">
          <section className="pro-panel pro-appointments-panel">
            <div className="pro-panel-title">
              <div>
                <p className="pro-kicker">YOUR WEEK</p>
                <h2>Upcoming appointments</h2>
              </div>
              <Link href="/professional/bookings">
                View all <ArrowUpRight size={15} aria-hidden />
              </Link>
            </div>
            {data.upcoming.length ? (
              <div className="pro-appointment-list">
                {data.upcoming.map((booking) => (
                  <Link
                    href={`/account/bookings/${booking.id}`}
                    key={booking.id}
                  >
                    <time>{appointmentDate(booking.starts_at)}</time>
                    <div>
                      <strong>{booking.service_name}</strong>
                      <span>{booking.customer_name}</span>
                    </div>
                    <span className={`pro-status pro-status-${booking.status}`}>
                      {booking.status.replaceAll("_", " ")}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="pro-empty-state">
                <CalendarDays size={29} aria-hidden />
                <h3>No upcoming appointments</h3>
                <p>
                  Confirmed bookings will appear here. Check your working hours
                  so clients can find a time that suits them.
                </p>
                <Link href="/professional/availability">
                  Review availability
                </Link>
              </div>
            )}
          </section>

          <aside className="pro-side-stack">
            <section className="pro-wallet-card">
              <div className="pro-panel-title">
                <div>
                  <p className="pro-kicker">WALLET</p>
                  <h2>Available to withdraw</h2>
                </div>
                <CircleDollarSign size={23} aria-hidden />
              </div>
              <strong className="pro-wallet-total">
                {data.wallet
                  ? money(data.wallet.availablePence)
                  : "Unavailable"}
              </strong>
              <p>
                {data.wallet
                  ? `${money(data.wallet.reservedPence)} reserved · ${money(data.wallet.processingPence)} processing`
                  : "Your protected wallet will appear when financial records are available."}
              </p>
              <Link href="/professional/wallet" className="pro-dark-button">
                View wallet <ArrowUpRight size={16} aria-hidden />
              </Link>
            </section>
            <section className="pro-panel pro-profile-panel">
              <Eye size={20} aria-hidden />
              <p className="pro-kicker">YOUR STOREFRONT</p>
              <h2>
                {data.stats.activeServices} active{" "}
                {data.stats.activeServices === 1 ? "service" : "services"}
              </h2>
              <p>
                {data.profile?.publicationStatus === "published"
                  ? "Your public page is live and can receive bookings for your available services."
                  : "Your page is private until you publish the profile and add the booking essentials."}
              </p>
              <Link href="/professional/profile">
                Edit your page <ArrowUpRight size={15} aria-hidden />
              </Link>
            </section>
          </aside>
        </section>
        <p className="pro-footnote">
          <CheckCircle2 size={15} aria-hidden /> Your appointments and financial
          data are visible only to your authorised business account.
        </p>
      </main>
    </div>
  );
}
