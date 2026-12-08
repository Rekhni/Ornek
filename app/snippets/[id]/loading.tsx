import SnippetLoadingSkeleton from "./_components/SnippetLoadingSkeleton";

// Next.js wraps page.tsx in a <Suspense> boundary using this file as the fallback.
// Required because page.tsx reads useParams(), which is only known at request time.
export default function Loading() {
  return <SnippetLoadingSkeleton />;
}
