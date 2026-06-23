import { Link, useLocation } from "wouter";
import { Home, ArrowRightLeft, TrendingUp, UserCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// Keep this to FOUR primary destinations only.
// Everything else lives in the FloatingActionMenu.
const navItems = [
  { title: "Home",     url: "/dashboard",    icon: Home },
  { title: "Activity", url: "/transactions", icon: ArrowRightLeft },
  { title: "Invest",   url: "/coming-soon",  icon: TrendingUp },
  { title: "Profile",  url: "/profile",      icon: UserCircle },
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
          return (
            <Link
              key={item.title}
              href={item.url}
              className={cn(
                "flex flex-col items-center justify-center gap-1 transition-colors",
                isActive
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <div
                className={cn(
                  "flex items-center justify-center w-9 h-7 rounded-md transition-colors",
                  isActive && "bg-muted/60",
                )}
              >
                <item.icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2 : 1.6} />
              </div>
              <span className={cn("text-[10px]", isActive ? "font-semibold" : "font-medium")}>
                {item.title}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
