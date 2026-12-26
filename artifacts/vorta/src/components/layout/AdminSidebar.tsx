import { Link, useLocation } from "wouter";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { LayoutDashboard, Users, FileCheck, ArrowRightLeft, ScrollText, LogOut, Loader2, Inbox, Wallet, Mail, MailOpen, MessageCircle, BookOpen, Send,
  Percent,
  Clock,
  CreditCard, Store, Coins, PiggyBank, Globe, LifeBuoy, Link2, Landmark } from "lucide-react";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import { clearToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  Sidebar, 
  SidebarContent, 
  SidebarFooter, 
  SidebarGroup, 
  SidebarGroupContent, 
  SidebarHeader, 
  SidebarMenu, 
  SidebarMenuButton, 
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const adminNavItems = [
  { title: "Overview", url: "/admin", icon: LayoutDashboard },
];

const navSections = [
  {
    label: "Overview",
    items: [
      { title: "Overview", url: "/admin", icon: LayoutDashboard },
    ],
  },
  {
    label: "Users & Compliance",
    items: [
      { title: "Users", url: "/admin/users", icon: Users },
      { title: "KYC Queue", url: "/admin/kyc", icon: FileCheck },
      { title: "Support Tickets", url: "/admin/support", icon: LifeBuoy },
      { title: "Payment Links", url: "/admin/payment-links", icon: Link2 },
      { title: "Loan Applications", url: "/admin/loans", icon: Landmark },
      { title: "Audit Log", url: "/admin/audit-log", icon: ScrollText },
    ],
  },
  {
    label: "Money Movement",
    items: [
      { title: "Pending Deposits", url: "/admin/deposits", icon: Inbox },
      { title: "Merchant Deposits", url: "/admin/merchant-deposits", icon: Store },
      { title: "Pending Withdrawals", url: "/admin/withdrawals", icon: Inbox },
      { title: "Transfers", url: "/admin/transfers", icon: Send },
      { title: "Card Applications", url: "/admin/cards", icon: CreditCard },
      { title: "Pending Credits", url: "/admin/credits/pending", icon: Clock },
      { title: "Transactions", url: "/admin/transactions", icon: ArrowRightLeft },
      { title: "USD Migration", url: "/admin/usd-migration", icon: Coins },
    ],
  },
  {
    label: "Services",
    items: [
      { title: "HiveSave", url: "/admin/savings", icon: PiggyBank },
      { title: "Concierge", url: "/admin/concierge", icon: MessageCircle },
      { title: "Invest Partners", url: "/admin/invest", icon: BookOpen },
    ],
  },
  {
    label: "Infrastructure",
    items: [
      { title: "Deposit Wallets", url: "/admin/deposit-wallets", icon: Wallet },
      { title: "Fee Schedule", url: "/admin/fees", icon: Percent },
      { title: "Email Settings", url: "/admin/settings/smtp", icon: Mail },
      { title: "Email Templates", url: "/admin/settings/email-templates", icon: MailOpen },
    ],
  },
];

export function AdminSidebar() {
  const [location] = useLocation();
  const { data: user, isLoading } = useGetMe();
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
    <Sidebar className="border-r border-border/50 bg-sidebar" collapsible="icon">
      <SidebarHeader className="py-6 px-4">
        <Link href="/admin" className="flex items-center gap-2.5">
          <VortaLogo size="md" />
          <span className="font-semibold tracking-[0.22em] uppercase text-muted-foreground leading-none text-[13px]">Admin</span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navSections.map((section) => (
                <div key={section.label} className="mb-2">
                  <div className="px-2 pt-2 pb-1 text-[9.5px] uppercase tracking-[0.15em] font-semibold text-muted-foreground/70">
                    {section.label}
                  </div>
                  {section.items.map((item) => {
                    const isActive =
                      location === item.url ||
                      (item.url !== "/admin" && location.startsWith(item.url));
                    return (
                      <SidebarMenuItem key={item.url}>
                        <SidebarMenuButton asChild isActive={isActive}>
                          <Link href={item.url}>
                            <item.icon className="w-4 h-4" strokeWidth={1.75} />
                            <span>{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </div>
              ))}
              <div className="mb-2">
                <div className="px-2 pt-2 pb-1 text-[9.5px] uppercase tracking-[0.15em] font-semibold text-muted-foreground/70">Website</div>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <a href="/index.html">
                      <Globe className="w-4 h-4" strokeWidth={1.75} />
                      <span>Back to homepage</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </div>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 border-t border-border/50">
        <div className="flex items-center justify-between overflow-hidden">
          {isLoading ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-secondary animate-pulse" />
              <div className="space-y-2">
                <div className="h-3 w-24 bg-secondary animate-pulse rounded" />
                <div className="h-3 w-16 bg-secondary animate-pulse rounded" />
              </div>
            </div>
          ) : user ? (
            <div className="flex items-center gap-3 w-full">
              <Avatar className="h-9 w-9 border border-border">
                <AvatarImage src={user.profileImage || ""} />
                <AvatarFallback className="bg-secondary text-xs">{user.firstName[0]}{user.lastName[0]}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col flex-1 min-w-0">
                <span className="text-sm font-medium truncate">{user.firstName} {user.lastName}</span>
                <span className="text-xs text-muted-foreground truncate">{user.email}</span>
              </div>
              <ThemeToggle className="shrink-0" />
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0" onClick={handleLogout} disabled={logoutMut.isPending}>
                {logoutMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              </Button>
            </div>
          ) : null}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
