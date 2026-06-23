import { Link } from "wouter";
import { Bell } from "lucide-react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

export function MobileHeader() {
  return (
    <header className="md:hidden sticky top-0 z-40 h-14 bg-background/85 backdrop-blur-xl border-b border-border px-4 flex items-center justify-between">
      <Link href="/dashboard" className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2L2 22H22L12 2Z" fill="hsl(var(--primary-foreground))" />
          </svg>
        </div>
        <span className="font-semibold text-[15px] tracking-tight">Vorta</span>
      </Link>

      <div className="flex items-center gap-1">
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
