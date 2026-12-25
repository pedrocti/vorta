import { useState } from "react";
import {
  BookOpen, ExternalLink, TrendingUp, Info, Sparkles,
  ShieldAlert, AlertCircle, Search, Building2,
} from "lucide-react";
import {
  useListInvestPartners,
  getListInvestPartnersQueryKey,
} from "@workspace/api-client-react";
import type { InvestPartner } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { cn } from "@/lib/utils";

export default function Invest() {
  const { data: partners, isLoading } = useListInvestPartners({
    query: { queryKey: getListInvestPartnersQueryKey() },
  });

  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");

  // Derive category list dynamically from active partners
  const categories = ["all", ...Array.from(new Set(partners?.map((p) => p.category) ?? []))];

  const filtered = partners?.filter((p) => {
    if (activeCategory !== "all" && p.category !== activeCategory) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="page-enter">
      {/* HERO */}
      <section className="relative overflow-hidden -mx-4 sm:-mx-6 px-4 sm:px-6 pt-8 pb-10 sm:pt-12 sm:pb-14 mb-8">
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 via-primary/5 to-transparent"
        />
        <div
          aria-hidden
          className="absolute top-1/2 right-0 -translate-y-1/2 w-[420px] h-[420px] rounded-full bg-emerald-500/10 blur-3xl opacity-40"
        />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-[11px] uppercase tracking-[0.15em] text-primary mb-6">
            <BookOpen className="w-3 h-3" /> Vorta Invest
          </div>
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.05] mb-4">
            Learn where <span className="text-primary italic">smart money</span> goes.
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            A curated directory of investment platforms, educational resources, and financial
            services worth knowing about. Educational only — pick what fits your situation.
          </p>
        </div>
      </section>

      {/* COMPLIANCE DISCLAIMER — prominent, above the fold */}
      {/* COMPLIANCE: Replace this wording with lawyer-approved language before public launch. */}
      <div className="mb-8 rounded-xl border border-warning/40 bg-warning/5 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-foreground/85 leading-relaxed space-y-1.5">
            <div className="font-semibold text-foreground">Educational only. Not investment advice.</div>
            <p>
              Vorta is not a registered investment adviser or broker-dealer. The platforms below
              are listed for informational purposes only. We do not recommend, endorse, or receive
              compensation for these listings.
            </p>
            <p>
              All investments involve risk of loss, including loss of principal. Past performance
              does not guarantee future results. Please consult a licensed financial adviser before
              making investment decisions.
            </p>
          </div>
        </div>
      </div>

      {/* Filter bar */}
      {!isLoading && partners && partners.length > 0 && (
        <div className="mb-6 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search platforms, categories, keywords…"
              className="pl-9"
            />
          </div>
          {categories.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
              {categories.map((cat) => {
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      "text-xs px-3 py-1.5 rounded-full border font-medium transition-all shrink-0",
                      isActive
                        ? "bg-primary/10 border-primary/40 text-primary"
                        : "border-border/50 text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                  >
                    {cat === "all" ? "All" : cat}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-52 rounded-2xl" />)}
        </div>
      ) : !partners || partners.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={Sparkles}
              title="Directory coming together"
              description="We're curating the initial list of platforms. Check back soon."
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : filtered && filtered.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={Search}
              title="No matches"
              description="Try a different search term or category."
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered?.map((p) => <PartnerCard key={p.id} partner={p} />)}
        </div>
      )}

      {/* Footer note */}
      <div className="mt-10 pt-6 border-t border-border/40 flex items-start gap-2 text-[11px] text-muted-foreground max-w-2xl leading-relaxed">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <div>
          Want to suggest a platform to include? Email{" "}
          <a href="mailto:support@vortahive.com" className="text-primary hover:underline">support@vortahive.com</a>.
          We evaluate suggestions on merit — inclusion is editorial, not sponsored.
        </div>
      </div>
    </div>
  );
}

function PartnerCard({ partner }: { partner: InvestPartner }) {
  const initial = partner.name.charAt(0).toUpperCase();

  return (
    <Card className="bg-card/50 backdrop-blur-sm border-border/50 hover:border-primary/30 transition-all group flex flex-col">
      <CardContent className="p-5 flex flex-col flex-1">
        <div className="flex items-start gap-3 mb-3">
          {partner.logoUrl ? (
            <div className="w-11 h-11 rounded-xl bg-white border border-border/40 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={partner.logoUrl}
                alt={`${partner.name} logo`}
                className="w-full h-full object-contain p-1"
                onError={(e) => {
                  // Fallback: hide broken image; the initial-tile takes over via CSS trick
                  (e.currentTarget.parentElement as HTMLElement).classList.add("hidden");
                  (e.currentTarget.parentElement!.nextElementSibling as HTMLElement)?.classList.remove("hidden");
                }}
              />
            </div>
          ) : null}
          <div className={cn(
            "w-11 h-11 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0 text-primary font-semibold text-lg",
            partner.logoUrl && "hidden",
          )}>
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold truncate">{partner.name}</div>
            <div className="inline-flex items-center text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-secondary/40 border border-border/40 text-muted-foreground mt-1">
              {partner.category}
            </div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 mb-4 flex-1">
          {partner.description}
        </p>
        <a
          href={partner.ctaUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-secondary/20 px-3 py-2 text-xs font-medium hover:border-primary/40 hover:bg-primary/5 transition-all group/cta"
        >
          <span className="flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-muted-foreground group-hover/cta:text-primary transition-colors" />
            {partner.ctaLabel}
          </span>
          <ExternalLink className="w-3 h-3 text-muted-foreground group-hover/cta:text-primary transition-colors" />
        </a>
        <div className="text-[10px] text-muted-foreground/70 mt-2 flex items-center gap-1">
          <AlertCircle className="w-2.5 h-2.5" />
          External site — Vorta is not affiliated.
        </div>
      </CardContent>
    </Card>
  );
}
