import { Link, useLocation } from "wouter";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import {   Home, ArrowRightLeft, UserCircle, FileCheck, LogOut, Loader2, Sparkles, ArrowUpRight , MessageCircle, TrendingUp, Send, CreditCard,
  ShieldCheck, Wallet, ArrowDownLeft, Receipt, PiggyBank, Globe, LifeBuoy, Landmark } from "lucide-react";
import { useFeature } from "@/lib/features";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import { clearToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sidebar, SidebarContent, SidebarFooter,
  SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";

const mainNavItems = [
  { title: "Home",         url: "/dashboard",    icon: Home },
  { title: "Accounts",     url: "/accounts",     icon: Wallet },
  { title: "Deposit",      url: "/deposit",      icon: ArrowDownLeft },
  { title: "Withdraw", url: "/withdraw", icon: ArrowUpRight },
  { title: "Transfers", url: "/transfers", icon: Send },
  { title: "Card", url: "/card", icon: CreditCard },
  { title: "HiveSave", url: "/savings", icon: PiggyBank },
  { title: "Pay bills", url: "/bills", icon: Receipt },
  { title: "Concierge", url: "/concierge", icon: MessageCircle },
  { title: "Invest", url: "/invest", icon: TrendingUp },
  { title: "Loans", url: "/loans", icon: Landmark, feature: "loans" as const },
  { title: "Transactions", url: "/transactions", icon: ArrowRightLeft },
];

const accountNavItems = [
  { title: "KYC & Limits", url: "/kyc",     icon: FileCheck },
  { title: "Profile",      url: "/profile", icon: UserCircle },
  { title: "Support",      url: "/support", icon: LifeBuoy },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { data: user, isLoading } = useGetMe();
  const loansOn = useFeature("loans");
  const visibleMainNav = mainNavItems.filter((i) => !("feature" in i) || (i.feature === "loans" && loansOn));
  const logoutMut = useLogout();

  const handleLogout = () => {
    logoutMut.mutate(undefined, {
      onSuccess: () => {
        clearToken();
        window.location.href = "/login";
      }
    });
  };

  return (
    <Sidebar className="border-r border-sidebar-border bg-sidebar" collapsible="icon">
      <SidebarHeader className="py-5 px-4">
        <Link href="/dashboard">
          <VortaLogo size="md" />
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground/80 font-medium px-3 mb-1">
            Main
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleMainNav.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location === item.url || (item.url !== "/dashboard" && location.startsWith(item.url))}
                    tooltip={item.title}
                  >
                    <Link href={item.url}>
                      <item.icon strokeWidth={1.75} />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground/80 font-medium px-3 mb-1">
            Account
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {accountNavItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={location === item.url}
                    tooltip={item.title}
                  >
                    <Link href={item.url}>
                      <item.icon strokeWidth={1.75} />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground/80 font-medium px-3 mb-1">
            Website
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Back to homepage">
                  <a href="/index.html">
                    <Globe strokeWidth={1.75} />
                    <span>Back to homepage</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-sidebar-border">
        <div className="flex items-center gap-2 overflow-hidden">
          {isLoading ? (
            <div className="flex items-center gap-2.5 px-1 py-1">
              <div className="w-8 h-8 rounded-full bg-secondary animate-pulse" />
              <div className="space-y-1.5">
                <div className="h-2.5 w-24 bg-secondary animate-pulse rounded" />
                <div className="h-2 w-16 bg-secondary animate-pulse rounded" />
              </div>
            </div>
          ) : user ? (
            <div className="flex items-center gap-2 w-full px-1">
              <div className="relative shrink-0">
                <Avatar className="h-8 w-8 ring-2 ring-primary/30 ring-offset-1 ring-offset-sidebar">
                  <AvatarImage src={user.profileImage || ""} />
                  <AvatarFallback className="bg-primary/15 text-primary text-[11px] font-semibold">
                    {user.firstName[0]}{user.lastName[0]}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div className="flex flex-col flex-1 min-w-0">
                <span className="text-[12px] font-medium truncate leading-tight">{user.firstName} {user.lastName}</span>
                <span className="text-[10px] text-muted-foreground truncate leading-tight">{user.email}</span>
              </div>
              <div className="flex items-center shrink-0">
                <ThemeToggle />
                <Button
                  variant="ghost" size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={handleLogout}
                  disabled={logoutMut.isPending}
                  aria-label="Sign out"
                >
                  {logoutMut.isPending
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    : <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
