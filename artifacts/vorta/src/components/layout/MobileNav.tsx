import { Link, useLocation } from "wouter";
import { Home, ArrowUpRight, CreditCard, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// Four primary destinations. Everything else lives in the FloatingActionMenu.
const navItems = [
  { title: "Home",      url: "/dashboard",   icon: Home },
  { title: "Transfer",  url: "/transfers",   icon: ArrowUpRight },
  { title: "Card",      url: "/card",        icon: CreditCard },
  { title: "Concierge", url: "/concierge",   icon: MessageCircle },
];

export function MobileNav() {
  const [location] = useLocation();

  return (
    <nav
      aria-label="Primary"
      className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-background/85 backdrop-blur-xl border-t border-border z-30 pb-safe"
    >
      <div className="h-full grid grid-cols-4">
        {navItems.map((item) => {
          const isActive =
            location === item.url ||
            (item.url !== "/dashboard" && location.startsWith(item.url));
          const Icon = item.icon;
          return (
            <Link
              key={item.title}
              href={item.url}
              className={cn(
                "flex flex-col items-center justify-center gap-1 relative transition-colors",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {isActive && (
                <span className="absolute top-1.5 w-1 h-1 rounded-full bg-primary" />
              )}
              <Icon className="w-[19px] h-[19px] mt-1" strokeWidth={1.75} />
              <span className="text-[9px] uppercase tracking-[0.05em] font-medium">{item.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
