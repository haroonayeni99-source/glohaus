import {BusinessSections} from "@/components/professional-business/overview";
import Link from "next/link";
import { businessSuiteReady } from "@/modules/professional-business/domain";
import {
  CalendarDays,
  UsersRound,
  Eye,
  ChevronRight,
  ImagePlus,
  LayoutDashboard,
  ListChecks,
  Paintbrush,
  PenSquare,
  ShieldCheck,
  BadgeCheck,
  Star,
  ThumbsUp,
  Bell,
  Compass,
  MessageSquare,
  PackageCheck,
  ShoppingBag,
  WalletCards,
  BadgePoundSterling,
} from "lucide-react";
import { pageAccount } from "@/lib/page-access";
import { AccessMessage } from "@/components/access-message";
import { ProfessionalNavigation } from "@/components/professional-navigation";
export const dynamic = "force-dynamic";
export const metadata = { title: "Business tools · GLOHAUS PRO" };
const tools = [
  ["Dashboard", "Your next actions and business overview", "/professional", LayoutDashboard],
  ["Client tools & records", "Booking links, waiting lists, protection, expenses and statements", "/professional/business", LayoutDashboard],
  ["Business Hub", "Performance, clients, retention and business insights", "/professional/performance", LayoutDashboard],
  ["Bookings", "Manage appointments and booking history", "/professional/bookings", CalendarDays],
  ["Clients", "Your existing client-management tools", "/professional/clients", UsersRound],
  ["Referrals", "Your existing professional referral journey", "/professional/referrals", UsersRound],
  ["Service + product selections", "Connect your services and available products in one shareable link", "/professional/bundles", PackageCheck],
  ["Launch support", "Practical steps from training to your first returning clients", "/professional/launch", ListChecks],
  ["Seller Hub", "Products, orders, sales insights and Time Away", "/professional/seller-hub", ShoppingBag],
  ["Rules & Policies", "Your appointment terms, preparation and service requirements", "/professional/policies", ListChecks],
  ["Go LIVE", "Broadcast tutorials and connect with your community", "/professional/live", Eye],
  [
    "Complete your setup",
    "Your step-by-step path to publishing",
    "/professional/setup",
    ListChecks,
  ],
  [
    "Edit your profile",
    "Your business, personality and social links",
    "/professional/profile",
    Paintbrush,
  ],
  [
    "Services & prices",
    "Create and manage your bookable menu",
    "/professional/services",
    ListChecks,
  ],
  [
    "Availability",
    "Weekly hours, breaks and time off",
    "/professional/availability",
    CalendarDays,
  ],
  ["Connected calendars", "Sync external busy times and set appointment buffers", "/professional/connections#calendar", CalendarDays],
  ["Social media connections", "Choose Instagram and TikTok work for your portfolio", "/professional/connections#social", ImagePlus],
  [
    "Portfolio",
    "Showcase your work and transformations",
    "/professional/portfolio",
    ImagePlus,
  ],
  [
    "Posts & tutorials",
    "Share your expertise with the community",
    "/professional/posts",
    PenSquare,
  ],
  ["Reviews", "Read feedback from your clients", "/professional/reviews", Star],
  [
    "Messages",
    "Private conversations with your clients",
    "/messages?view=professional",
    MessageSquare,
  ],
  [
    "Shop / Products",
    "Create products, publish verified listings and manage stock",
    "/professional/products",
    ShoppingBag,
  ],
  [
    "Orders & fulfilment",
    "Process paid Shop orders, dispatch items and add tracking",
    "/professional/orders",
    PackageCheck,
  ],
  [
    "Wallet & earnings",
    "Your deposits and financial activity",
    "/professional/wallet",
    WalletCards,
  ],
  [
    "Plans & fees",
    "Your commission, subscriptions and withdrawal fees",
    "/professional/plans",
    BadgePoundSterling,
  ],
  [
    "Verification",
    "Identity verification and access to higher-trust marketplace features",
    "/professional/profile#verification",
    BadgeCheck,
  ],
  ["Notifications & Communications", "Business alerts, marketing choices and connected devices", "/professional/settings/notifications", Bell],
  ["Notifications", "Booking reminders, Shop updates and account activity", "/notifications?view=professional", Bell],
  ["Feature votes", "Privately vote on what GLOHAUS should build next", "/feature-votes", ThumbsUp],
  [
    "Account & security",
    "Manage your secure session and account security",
    "/security",
    ShieldCheck,
  ],
  ["Customer account", "Switch to your signed-in customer experience", "/account", Compass],
] as const;
export default async function ToolsPage() {
  const result = await pageAccount("professional");
  if (!result.account)
    return (
      <div className="standalone-message">
        <AccessMessage code={result.error} />
      </div>
    );
  return (
    <div className="pro-app">
      <ProfessionalNavigation
        active="more"
        displayName={result.account.displayName} professionalId={result.account.professionalId}
      />
      <main id="main" className="pro-main pro-management-page">
        <p className="pro-kicker">MADE FOR YOUR BUSINESS</p>
        <h1>Your business tools</h1>
        <p className="pro-page-lead">
          Manage your bookings, Shop, verification, content, money and account tools from one place.
        </p>
        {businessSuiteReady(result.account.professionalId!) && <BusinessSections/>}
        <nav className="workspace-section-links" aria-label="Business tool groups">{["Business overview","Appointments & clients","Services & portfolio","Shop & selling","Finance","Growth","Business settings"].map((name,i)=><a key={name} href={`#business-group-${i}`}>{name}</a>)}</nav>
        {[
          { name: "Business overview", match: ["/professional", "/professional/performance", "/professional/business"] },
          { name: "Appointments & clients", match: ["/professional/bookings", "/professional/availability", "/professional/clients", "/professional/policies", "/professional/connections#calendar", "/messages?view=professional"] },
          { name: "Services & portfolio", match: ["/professional/services", "/professional/profile", "/professional/portfolio", "/professional/connections#social", "/professional/posts", "/professional/live", "/professional/reviews", "/professional/bundles"] },
          { name: "Shop & selling", match: ["/professional/seller-hub", "/professional/products", "/professional/orders"] },
          { name: "Finance", match: ["/professional/wallet", "/professional/plans"] },
          { name: "Growth", match: ["/professional/referrals", "/professional/launch"] },
          { name: "Business settings", match: [] as string[] },
        ].map((group, index, groups) => {
          const entries = tools.filter(([, , href]) => (href !== "/professional/business" || businessSuiteReady(result.account!.professionalId!)) && (index === groups.length - 1
            ? !groups.slice(0, -1).some(g => g.match.includes(href))
            : group.match.includes(href)));
          return <section className="business-tool-section" id={`business-group-${index}`} key={group.name}>
            <h2>{group.name}</h2>
            <nav className="tools-grid" aria-label={group.name}>
              {entries.map(([label, description, href, Icon]) => <Link key={href} href={href} className="tool-card">
                <Icon size={23} aria-hidden /><span><strong>{label}</strong><small>{description}</small></span><ChevronRight size={18} aria-hidden />
              </Link>)}
            </nav>
          </section>;
        })}
        <Link className="pro-back-link" href="/professional">
          <LayoutDashboard size={16} aria-hidden /> Back to dashboard
        </Link>
      </main>
    </div>
  );
}
