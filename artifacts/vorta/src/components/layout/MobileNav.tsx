import { Link, useLocation } from "wouter";
import { Home, ArrowRightLeft, UserCircle, FileCheck, Send, Gift, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { title: "Home", url: "/dashboard", icon: Home },
  { title: "Transact", url: "/transactions", icon: ArrowRightLeft },
  { title: "Invest", url: "/coming-soon", icon: RefreshCw },
  { title: "Profile", url: "/profile", icon: UserCircle },
];

export function MobileNav() {
  const [location] = useLocation();

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-background/80 backdrop-blur-xl border-t border-border z-50 px-6 flex items-center justify-between pb-safe">
      {navItems.map((item) => {
        const isActive = location === item.url;
        return (
          <Link key={item.title} href={item.url} className={cn("flex flex-col items-center justify-center w-full h-full gap-1", isActive ? "text-primary" : "text-muted-foreground")}>
            <item.icon className="w-5 h-5" />
            <span className="text-[10px] font-medium">{item.title}</span>
          </Link>
        );
      })}
    </div>
  );
}
