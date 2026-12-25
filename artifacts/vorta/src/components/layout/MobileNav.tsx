import { Link, useLocation } from "wouter";
import { Home, Wallet, CreditCard, BarChart3, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import { openMoreMenu } from "./FloatingActionMenu";

const navItems = [
  { title: "Home",     url: "/dashboard", icon: Home },
  { title: "Accounts", url: "/accounts",  icon: Wallet },
  { title: "Cards",    url: "/card",      icon: CreditCard },
  { title: "Invest",   url: "/invest",    icon: BarChart3 },
];

export function MobileNav() {
  const [location] = useLocation();
  const item = "flex flex-col items-center justify-center gap-1 transition-colors";

  return (
    <nav
      aria-label="Primary"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur-xl border-t border-border rounded-t-3xl pb-[env(safe-area-inset-bottom)]"
    >
      <div className="h-[68px] grid grid-cols-5">
        {navItems.map((n) => {
          const active = location === n.url || (n.url !== "/dashboard" && location.startsWith(n.url));
          return (
            <Link key={n.title} href={n.url} aria-current={active ? "page" : undefined}
              className={cn(item, active ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
              <n.icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.1 : 1.6} fill={active && n.title === "Home" ? "currentColor" : "none"} />
              <span className="text-[11px] font-medium">{n.title}</span>
            </Link>
          );
        })}
        <button type="button" onClick={openMoreMenu} className={cn(item, "text-muted-foreground hover:text-foreground")}>
          <LayoutGrid className="w-[22px] h-[22px]" strokeWidth={1.6} />
          <span className="text-[11px] font-medium">More</span>
        </button>
      </div>
    </nav>
  );
}
