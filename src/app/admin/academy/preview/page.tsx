import { AcademyOwnerPage } from "@/components/academy/owner-page";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Private Academy review",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ course?: string }>;
}) {
  const { course } = await searchParams;
  const item = ["preview-braids", "preview-content"].includes(course ?? "")
    ? course
    : undefined;
  return (
    <AcademyOwnerPage
      section={item ? "Course" : "Courses"}
      item={item}
      privatePreview
    />
  );
}
