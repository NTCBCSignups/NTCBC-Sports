import { headers } from "next/headers";
import { Suspense, type ReactNode } from "react";

/** Stream previews for in-app fetches, but paint resolved content on document reloads. */
export default async function NavigationBoundary({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback: ReactNode;
}) {
  return (await headers()).get("sec-fetch-dest") === "empty" ? (
    <Suspense fallback={fallback}>{children}</Suspense>
  ) : (
    children
  );
}
