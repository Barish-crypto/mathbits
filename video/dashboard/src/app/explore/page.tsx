import { Suspense } from "react";
import ExplorePageInner from "./ExplorePageInner";
import { LoadingBlock } from "@/components/ui";

export default function ExplorePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Opening explore…" />}>
      <ExplorePageInner />
    </Suspense>
  );
}
