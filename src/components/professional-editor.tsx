"use client";
import { ActionLoading } from "@/components/loading-system";
import { SpecialityEditor } from "./speciality-editor";
import { ServiceClassificationFields,ServiceOptionsEditor } from "./service-classification-fields";
import type { TaxonomyCatalog,ProfessionalSelection } from "@/modules/taxonomy/domain";
import { ViewportVideo } from "./viewport-video";
import { ProfessionalLocationEditor } from "./professional-location-editor";
import { useLabels } from "./platform-labels";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/branded-link";
import Image from "next/image";
import { DepositSelector } from "./deposit-selector";
import { maximumRequiredDepositPence } from "@/modules/bookings/deposit-policy";
import {
  money,
  profileSchema,
  serviceSchema,
  type ProfileInput,
  type Service,
} from "@/modules/professionals/domain";
export function ProfessionalEditor({
  initial,
  services,
  assets = [],
  section = "all",
  verificationStatus,
  starterBookingsRemaining,
  marketplaceCategories = [],
  taxonomy,selection,
}: {
  taxonomy?:TaxonomyCatalog;selection?:ProfessionalSelection;
  initial?: ProfileInput;
  section?: "all" | "profile" | "services";
  services: Service[];
  assets?: { id: string; alt_text: string }[];
  verificationStatus?: "unverified" | "pending" | "verified" | "restricted";
  starterBookingsRemaining?: number | null;
  marketplaceCategories?: { name: string; slug: string }[];
}) {
  const labels = useLabels();
  const router = useRouter();
  const [preview, setPreview] = useState(initial);
  const [showPreview, setShowPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"active" | "inactive" | "all">("active");
  const [editing, setEditing] = useState<Service | null>(null);
  const [serviceFormRevision,setServiceFormRevision]=useState(0);
  const serviceForm = useRef<HTMLFormElement>(null);
  const [serviceSearch, setServiceSearch] = useState("");
  const visibleServices = services.filter(
    (service) =>
      `${service.name} ${service.description} ${service.category}`
        .toLowerCase()
        .includes(serviceSearch.trim().toLowerCase()) &&
      (filter === "all" ||
        (filter === "active"
          ? service.active !== false
          : service.active === false)),
  );
  useEffect(() => {
    if (editing) {
      serviceForm.current?.scrollIntoView({
        block: "center",
        behavior: "instant",
      });
      serviceForm.current
        ?.querySelector<HTMLInputElement>('input[name="name"]')
        ?.focus({ preventScroll: true });
    }
  }, [editing]);

  const [servicePricePence, setServicePricePence] = useState(0);
  const [depositPence, setDepositPence] = useState(0);
  async function send(url: string, body: unknown, method: string) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) {
        const code = result.error?.code;
        throw new Error(
          code === "SLUG_UNAVAILABLE"
            ? "That profile address is already taken. Choose another."
            : code === "VERIFICATION_REQUIRED"
              ? "Verification is required for this change. Unverified professionals can use active services up to £200 with full payment through GLOHAUS and up to five starter bookings."
              : code === "PROFESSIONAL_RESTRICTED"
                ? "This professional account is currently restricted. Paid marketplace changes are unavailable while the restriction is reviewed."
                : "Could not save. Check your details and try again.",
        );
      }
      setNotice("Saved successfully.");
      router.refresh();
      return true;
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not save. Please try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="form-notice" role="status">
        {notice ||
          (section === "services"
            ? verificationStatus === "verified"
              ? "Your identity is verified. Your active services appear on your published profile and can use verified marketplace features."
              : verificationStatus === "restricted"
                ? "This account is restricted. You can review existing services, but new paid marketplace activity may be blocked."
                : `Starter access: active services can be up to £200 and are paid in full through GLOHAUS. ${starterBookingsRemaining ?? 0} of 5 starter bookings remain before verification is required.`
            : "Your profile is private until you choose Published. Only your business details appear publicly.")}
      </p>
      {section !== "services" && initial && (
        <>
          <div className="profile-edit-toolbar">
            <h2>Edit profile</h2>
            <button
              type="button"
              className="button small"
              aria-expanded={showPreview}
              onClick={() => setShowPreview(!showPreview)}
            >
              {showPreview ? "Close preview" : "Preview changes"}
            </button>
          </div>
          {showPreview && preview && (
            <section
              className="profile-draft-preview"
              aria-label="Unsaved profile preview"
            >
              <p className="eyebrow">PREVIEW · SAVE TO APPLY YOUR CHANGES</p>
              <span className="customer-avatar" aria-hidden>
                {preview.businessName?.slice(0, 1) || "G"}
              </span>
              <h2>{preview.businessName || "Your business name"}</h2>
              <p>@{preview.slug || "your-profile"}</p>
              <p>{preview.city || "Your city"}</p>
              <p className="preview-bio">
                {preview.bio || "Your bio appears here."}
              </p>
              <p>{preview.businessDescription}</p>
              <span className="pill">
                {preview.publicationStatus === "published"
                  ? "Published"
                  : "Private draft / hidden"}
              </span>
            </section>
          )}
          <form
            onChange={(event) => {
              const values = Object.fromEntries(
                new FormData(event.currentTarget),
              );
              setPreview({ ...initial, ...values } as ProfileInput);
            }}
            className="editor-form"
            onSubmit={async (event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const parsed = profileSchema.safeParse(Object.fromEntries(data));
              if (!parsed.success) {
                setNotice(parsed.error.issues[0].message);
                return;
              }
              await send("/api/v1/professional/profile", parsed.data, "PUT");
            }}
          >

            <div className="field-grid">
              <label>
                Business / display name
                <input
                  name="businessName"
                  required
                  minLength={2}
                  maxLength={100}
                  defaultValue={initial.businessName}
                />
              </label>
              <label>
                Profile address
                <input
                  name="slug"
                  required
                  pattern="[a-z0-9][a-z0-9-]{2,59}"
                  defaultValue={initial.slug}
                />
                <small>
                  GLOHAUS / p / your-name · lowercase letters, numbers and
                  hyphens
                </small>
              </label>
              <label>
                City
                <input
                  name="city"
                  required
                  minLength={2}
                  maxLength={80}
                  defaultValue={initial.city}
                />
                <small>Your public city, not your private home address.</small>
              </label>
              <label>
                Main profile category
                <select name="category" defaultValue={initial.category}>
                  {marketplaceCategories.map((category) => (
                    <option key={category.slug} value={category.name}>
                      {labels[category.name as keyof typeof labels] ??
                        category.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Short bio
              <textarea
                name="bio"
                required
                minLength={20}
                maxLength={600}
                defaultValue={initial.bio}
              />
            </label>
            <label>
              Business description
              <textarea
                name="businessDescription"
                maxLength={3000}
                rows={6}
                defaultValue={initial.businessDescription ?? ""}
              />
              <small>
                Tell clients about your experience, approach and the atmosphere
                of your business.
              </small>
            </label>
            <label>
              Public location details
              <input
                name="locationDetails"
                maxLength={180}
                defaultValue={initial.locationDetails ?? ""}
              />
              <small>
                Optional neighbourhood or public studio address. Do not include
                an address you want to keep private.
              </small>
            </label>
            <label className="policy-check">
              <input
                type="checkbox"
                name="travelsToYou"
                value="true"
                defaultChecked={initial.travelsToYou ?? false}
              />
              I travel to clients
              <small>
                This adds a “Travels to you” discovery filter to your public
                profile. Never publish a client’s private address.
              </small>
            </label>
            <h3>How clients can reach you</h3>
            <p>
              Only the email or phone number selected as your preferred contact
              method appears publicly. Your sign-in email stays private. Social
              links you add are public.
            </p>
            <div className="field-grid">
              <label>
                Preferred contact method
                <select
                  name="contactPreference"
                  defaultValue={initial.contactPreference ?? "booking"}
                >
                  <option value="booking">Book through GLOHAUS</option>
                  <option value="email">Business email</option>
                  <option value="phone">Business phone</option>
                  <option value="instagram">Instagram</option>
                </select>
              </label>
              <label>
                Business contact email
                <input
                  name="contactEmail"
                  type="email"
                  maxLength={254}
                  defaultValue={initial.contactEmail ?? ""}
                />
              </label>
              <label>
                Business contact phone
                <input
                  name="contactPhone"
                  type="tel"
                  maxLength={25}
                  defaultValue={initial.contactPhone ?? ""}
                />
              </label>
              <label>
                Instagram link
                <input
                  name="instagramUrl"
                  type="url"
                  maxLength={500}
                  placeholder="https://www.instagram.com/yourstudio"
                  defaultValue={initial.instagramUrl ?? ""}
                />
              </label>
              <label>
                TikTok link
                <input
                  name="tiktokUrl"
                  type="url"
                  maxLength={500}
                  placeholder="https://www.tiktok.com/@yourstudio"
                  defaultValue={initial.tiktokUrl ?? ""}
                />
              </label>
              <label>
                Website
                <input
                  name="websiteUrl"
                  type="url"
                  maxLength={500}
                  placeholder="https://yourstudio.co.uk"
                  defaultValue={initial.websiteUrl ?? ""}
                />
              </label>
            </div>
            <label>
              Profile visibility
              <select
                name="publicationStatus"
                defaultValue={initial.publicationStatus}
              >
                <option value="draft">Draft — only you can see it</option>
                <option value="published">
                  Published — visible to everyone
                </option>
                <option value="hidden">
                  Hidden — temporarily off discovery
                </option>
              </select>
              {verificationStatus !== "verified" && (
                <small>
                  You can publish on Starter access. Unverified profiles are
                  limited to services up to £200, with full payment through
                  GLOHAUS, and five starter bookings.
                </small>
              )}
            </label>
            <div className="editor-actions">
              <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
                Save profile
              </ActionLoading></button>
              {initial.publicationStatus === "published" && (
                <Link className="text-link" href={`/p/${initial.slug}`}>
                  View public page
                </Link>
              )}
            </div>
          </form>
          <ProfessionalLocationEditor />
        </>
      )}
      {taxonomy&&selection&&<SpecialityEditor catalog={taxonomy} selection={selection}/>}
      {section !== "profile" && (
        <>
          <nav className="management-tabs" aria-label="Service status">
            {(["active", "inactive", "all"] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {value === "active"
                  ? "Active"
                  : value === "inactive"
                    ? "Inactive"
                    : "All services"}{" "}
                (
                {
                  services.filter(
                    (s) =>
                      value === "all" ||
                      (value === "active"
                        ? s.active !== false
                        : s.active === false),
                  ).length
                }
                )
              </button>
            ))}
          </nav>
          <div className="service-editor-tools">
            <label>
              Find a service
              <input
                type="search"
                value={serviceSearch}
                onChange={(event) => setServiceSearch(event.target.value)}
                placeholder="Name or category"
              />
            </label>
            <a
              className="button small"
              href="#service-editor-form"
              onClick={() => {
                setEditing(null);
                setNotice("Add your service in the form below.");
              }}
            >
              Add a service
            </a>
            <p role="status">
              {visibleServices.length} of {services.length} services shown
            </p>
          </div>
          <section className="service-edit-list" aria-label="Your services">
            {visibleServices.map((service) => (
              <article key={service.id} className="service-edit-row">
                {service.asset_id && (service.asset_media_type==="video"?<ViewportVideo src={`/api/media/${service.asset_id}`} label={service.name}/>:<Image
                    className="service-editor-image"
                    src={`/api/media/${service.asset_id}`}
                    alt={service.name}
                    width={64}
                    height={64}
                  />
                )}
                <div>
                  <h3>
                    {service.name}
                    {service.publication_status === "draft"?" · Draft":service.active === false ? " · Inactive" : ""}
                  </h3>
                  <p>
                    {service.duration_minutes} minutes ·{" "}
                    {money(service.price_pence)} ·{" "}
                    {money(service.deposit_pence)} deposit
                  </p>
                  <p>{service.speciality_name || (taxonomy?"Speciality to confirm":"")}</p>
                  <Link href={`/professional/policies?serviceId=${service.id}`}>Service preparation & policies</Link>
                  {service.categorisation_status&&service.categorisation_status!=="approved"&&<p role="status">Categorisation {service.categorisation_status.replace("_"," ")}: {service.categorisation_reason}</p>}
                  {service.deposit_pence >
                    maximumRequiredDepositPence(service.price_pence) && (
                    <p className="deposit-limit-error">
                      This service needs a deposit update before it can be
                      booked.
                    </p>
                  )}
                </div>
                <button
                  onClick={() => {
                    setEditing(service);
                    setServicePricePence(service.price_pence);
                    setDepositPence(service.deposit_pence);
                    setNotice("Edit the service using the form below.");
                  }}
                >
                  Edit
                </button>
                {service.active !== false && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const response = await fetch(
                          `/api/v1/professional/services/${service.id}`,
                          {
                            method: "DELETE",
                            headers: { "Content-Type": "application/json" },
                          },
                        );
                        if (!response.ok)
                          throw new Error("Could not deactivate service.");
                        if (editing?.id === service.id) {
                          setEditing(null);
                          setServicePricePence(0);
                          setDepositPence(0);
                        }
                        setNotice(
                          "Service deactivated. Existing bookings are preserved.",
                        );
                        router.refresh();
                      } catch {
                        setNotice(
                          "Could not deactivate service. Please try again.",
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  ><ActionLoading busy={Boolean(busy)}>
                    Deactivate
                  </ActionLoading></button>
                )}
              </article>
            ))}
            {!visibleServices.length && (
              <p className="service-empty" role="status">
                {serviceSearch.trim()
                  ? "No services match. Clear your search or change the status filter."
                  : !services.length
                    ? "No services yet. Add your first service below with its name, price and duration."
                    : filter === "inactive"
                      ? "No inactive services. Services you turn off will appear here."
                      : "No active services. Add a service below, or edit a saved service and choose Active under Availability in your menu."}
              </p>
            )}
          </section>
          <form
            id="service-editor-form"
            ref={serviceForm}
            key={`${editing?.id || "new"}-${serviceFormRevision}`}
            className="editor-form"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              const parsed = serviceSchema.safeParse({
                name: data.get("name"),
                description: data.get("description"),
                durationMinutes: Number(data.get("durationMinutes")),
                pricePence: Math.round(Number(data.get("price")) * 100),
                depositPence,
                active: taxonomy?data.get("publicationStatus")==="published":data.get("active") === "true",
                assetId: data.get("assetId") || null,
                category: data.get("category")||undefined,
                ...(taxonomy?{categoryId:data.get("categoryId")||null,specialityId:data.get("specialityId")||null,templateId:data.get("templateId")||null,publicationStatus:data.get("publicationStatus"),variations:JSON.parse(String(data.get("variations")||"[]")),extras:JSON.parse(String(data.get("extras")||"[]"))}:{}),
              });
              if (!parsed.success) {
                setNotice(parsed.error.issues[0].message);
                return;
              }
              if (
                await send(
                  `/api/v1/professional/services${editing ? `/${editing.id}` : ""}`,
                  parsed.data,
                  editing ? "PUT" : "POST",
                )
              ) {
                setEditing(null);
                form.reset();
                setServiceFormRevision(v=>v+1);
                setServicePricePence(0);
                setDepositPence(0);
              }
            }}
          >
            <h2>{editing ? "Edit service" : "Add a service"}</h2>
            <label>
              Optional service image or video
              <select name="assetId" defaultValue={editing?.asset_id || ""}>
                <option value="">No image</option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.alt_text}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Choose existing portfolio media. Publish it in your portfolio to show it
              on your public service menu.{" "}
              <Link href="/professional/portfolio">
                Upload or manage media →
              </Link>
            </p>
            {taxonomy&&selection?<ServiceClassificationFields catalog={taxonomy} selection={selection} service={editing}/>:<label>
              Category
              <select
                name="category"
                defaultValue={
                  editing?.category || marketplaceCategories[0]?.name || ""
                }
                required
              >
                {marketplaceCategories.map((category) => (
                  <option key={category.slug} value={category.name}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>}
            <label>
              Service name
              <input
                name="name"
                required
                minLength={2}
                maxLength={100}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              Description
              <textarea
                name="description"
                maxLength={500}
                defaultValue={editing?.description}
              />
            </label>
            <div className="field-grid">
              <label>
                Duration (minutes)
                <input
                  name="durationMinutes"
                  type="number"
                  min={15}
                  max={480}
                  step={5}
                  required
                  defaultValue={editing?.duration_minutes || 60}
                />
              </label>
              <label>
                Price (£)
                <input
                  name="price"
                  type="number"
                  min={1}
                  max={10000}
                  step="0.01"
                  required
                  defaultValue={editing ? editing.price_pence / 100 : undefined}
                  onChange={(event) =>
                    setServicePricePence(
                      Math.round((Number(event.target.value) || 0) * 100),
                    )
                  }
                />
              </label>
              {!taxonomy&&<label>
                Availability in your menu
                <select
                  name="active"
                  defaultValue={editing?.active === false ? "false" : "true"}
                >
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </label>}
            </div>
            <ServiceOptionsEditor key={`${editing?.id||"new"}-options`} service={editing}/>
            <DepositSelector
              key={editing?.id || "new"}
              pricePence={servicePricePence}
              initialDepositPence={editing?.deposit_pence || 0}
              onChange={setDepositPence}
              verified={verificationStatus === "verified"}
            />
            <div className="editor-actions">
              <button className="button" disabled={busy}><ActionLoading busy={Boolean(busy)}>
                {editing ? "Save service" : "Add service"}
              </ActionLoading></button>
              {editing && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setEditing(null);
                    setServicePricePence(0);
                    setDepositPence(0);
                  }}
                >
                  Cancel editing
                </button>
              )}
            </div>
          </form>
        </>
      )}
    </>
  );
}
