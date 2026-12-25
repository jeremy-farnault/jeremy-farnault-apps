import { NoterApp } from "@/components/noter-app";

// One static shell for every id: none is listed at build time (that would need the database and
// put users' ids in the build); each is rendered once, on first request, and kept.
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

export default function Page() {
  return <NoterApp />;
}
