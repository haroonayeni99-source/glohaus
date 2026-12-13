import Image from "next/image";

/** Shared artwork for public branding and the developer-portal export. */
export function AppIcon({ prominent = false }: { prominent?: boolean }) {
  return (
    <Image
      src="/icons/glohaus-app-1024.png"
      alt="GLOHAUS app icon"
      width={prominent ? 80 : 32}
      height={prominent ? 80 : 32}
      className={prominent ? "glohaus-app-icon policy-app-icon" : "glohaus-app-icon"}
      unoptimized
    />
  );
}
