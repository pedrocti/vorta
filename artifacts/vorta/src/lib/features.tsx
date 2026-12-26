import type { ReactNode } from "react";
import { Link } from "wouter";
import { Bank } from "@phosphor-icons/react";
import { useGetFeatures } from "@workspace/api-client-react";
import { IconChip, surface } from "@/components/home/HomeParts";
import { cn } from "@/lib/utils";

export type FeatureKey = "loans";

// Whether an optional service is on. Until the answer arrives it counts as off,
// so a switched-off service never flashes into the menu.
export function useFeature(key: FeatureKey): boolean {
  const { data } = useGetFeatures({ query: { staleTime: 60_000 } as never });
  return data?.[key] === true;
}

// Wraps a page that should disappear when an admin switches the service off.
export function FeatureGate({ feature, title, children }: { feature: FeatureKey; title: string; children: ReactNode }) {
  const { data, isLoading } = useGetFeatures({ query: { staleTime: 60_000 } as never });
  if (isLoading) return null;
  if (data?.[feature] === true) return <>{children}</>;
  return (
    <div className="max-w-xl mx-auto page-enter">
      <div className={cn(surface, "p-8 flex flex-col items-center text-center gap-4")}>
        <IconChip icon={Bank} tone="muted" size={52} />
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{title} aren't available right now</h1>
          <p className="text-[13.5px] text-muted-foreground mt-1.5">Please check back later, or contact support if you have questions.</p>
        </div>
        <Link href="/dashboard" className="text-[14px] text-primary hover:underline">Back to dashboard</Link>
      </div>
    </div>
  );
}
