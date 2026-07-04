import { Link, useLocation } from "wouter";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { LayoutDashboard, Users, FileCheck, ArrowRightLeft, ScrollText, LogOut, Loader2, Inbox, Wallet, Mail , MessageCircle, BookOpen, Send} from "lucide-react";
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
  { title: "Users", url: "/admin/users", icon: Users },
  { title: "KYC Queue", url: "/admin/kyc", icon: FileCheck },
  { title: "Pending Deposits", url: "/admin/deposits", icon: Inbox },
  { title: "Pending Withdrawals", url: "/admin/withdrawals", icon: Inbox },
  { title: "Transfers", url: "/admin/transfers", icon: Send },
  { title: "Concierge", url: "/admin/concierge", icon: MessageCircle },
  { title: "Invest Partners", url: "/admin/invest", icon: BookOpen },
  { title: "Deposit Wallets", url: "/admin/deposit-wallets", icon: Wallet },
  { title: "Transactions", url: "/admin/transactions", icon: ArrowRightLeft },
  { title: "Audit Log", url: "/admin/audit-log", icon: ScrollText },
  { title: "SMTP Settings", url: "/admin/settings/smtp", icon: Mail },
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
          <VortaLogo size="md" showWordmark={false} />
          <span className="font-semibold tracking-[0.22em] uppercase text-foreground leading-none text-[15px]">
            Vorta <span className="text-muted-foreground">/ Admin</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {adminNavItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton 
                    asChild 
                    isActive={location === item.url || location.startsWith(`${item.url}/`)}
                    tooltip={item.title}
                  >
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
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
