import { Link, useLocation } from "wouter";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { Bell, Sparkles } from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export function MobileHeader() {
  const [location] = useLocation();
  const logoTarget = location.startsWith("/admin") ? "/admin" : "/dashboard";
  return (
    <header className="md:hidden sticky top-0 z-40 h-14 bg-background/85 backdrop-blur-xl border-b border-border px-4 flex items-center justify-between">
      <Link href={logoTarget}>
        <VortaLogo size="sm" />
      </Link>

      <div className="flex items-center gap-1">
        <Link
          href="/assistant"
          aria-label="Open Vorta Assistant"
          className="inline-flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
        >
          <Sparkles className="w-4 h-4" strokeWidth={1.75} />
        </Link>
        <button
          type="button"
          aria-label="Notifications"
          className="inline-flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
        >
          <Bell className="w-4 h-4" strokeWidth={1.75} />
        </button>
        <ThemeToggle />
      </div>
    </header>
  );
}
