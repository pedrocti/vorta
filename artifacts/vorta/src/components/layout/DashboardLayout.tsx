import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { AppSidebar } from "./AppSidebar";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { AppFooter } from "./AppFooter";
import { MobileNav } from "./MobileNav";
import { MobileHeader } from "./MobileHeader";
import { FloatingActionMenu } from "./FloatingActionMenu";
import { FloatingAssistant } from "@/components/assistant/FloatingAssistant";
import { SidebarProvider } from "@/components/ui/sidebar";
import { isAuthenticated } from "@/lib/auth";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [_, setLocation] = useLocation();

  useEffect(() => {
    if (!isAuthenticated()) {
      setLocation("/login");
    }
  }, [setLocation]);

  if (!isAuthenticated()) return null;

  return (
    <SidebarProvider>
      <div className="min-h-[100dvh] bg-background text-foreground flex w-full selection:bg-primary/30">
        <AppSidebar />
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative pb-20 md:pb-0">
          <MobileHeader />
          <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-10">
            <div className="max-w-6xl mx-auto w-full">
              <ErrorBoundary>
                {children}
              </ErrorBoundary>
            </div>
            <AppFooter />
          </div>
        </main>
        <MobileNav />
        <FloatingActionMenu />
        <FloatingAssistant />
      </div>
      </SidebarProvider>
  );
}
