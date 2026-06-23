import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { AdminLayout } from "@/components/layout/AdminLayout";

import Login from "@/pages/auth/Login";
import Register from "@/pages/auth/Register";
import ForgotPassword from "@/pages/auth/ForgotPassword";
import Verify2FA from "@/pages/auth/Verify2FA";

import Dashboard from "@/pages/dashboard/Dashboard";
import Transactions from "@/pages/dashboard/Transactions";
import Profile from "@/pages/dashboard/Profile";
import Kyc from "@/pages/dashboard/Kyc";
import ComingSoon from "@/pages/dashboard/ComingSoon";

import AdminDashboard from "@/pages/admin/Dashboard";
import AdminUsers from "@/pages/admin/Users";
import AdminKyc from "@/pages/admin/Kyc";
import AdminAuditLog from "@/pages/admin/AuditLog";

import NotFound from "@/pages/not-found";
import { isAuthenticated } from "@/lib/auth";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/">
        {() => <Redirect to={isAuthenticated() ? "/dashboard" : "/login"} />}
      </Route>

      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/verify-2fa" component={Verify2FA} />

      <Route path="/dashboard">
        <DashboardLayout><Dashboard /></DashboardLayout>
      </Route>
      <Route path="/transactions">
        <DashboardLayout><Transactions /></DashboardLayout>
      </Route>
      <Route path="/profile">
        <DashboardLayout><Profile /></DashboardLayout>
      </Route>
      <Route path="/kyc">
        <DashboardLayout><Kyc /></DashboardLayout>
      </Route>
      <Route path="/coming-soon">
        <DashboardLayout><ComingSoon /></DashboardLayout>
      </Route>

      <Route path="/admin">
        <AdminLayout><AdminDashboard /></AdminLayout>
      </Route>
      <Route path="/admin/users">
        <AdminLayout><AdminUsers /></AdminLayout>
      </Route>
      <Route path="/admin/kyc">
        <AdminLayout><AdminKyc /></AdminLayout>
      </Route>
      <Route path="/admin/audit-log">
        <AdminLayout><AdminAuditLog /></AdminLayout>
      </Route>
      <Route path="/admin/:rest*">
        <AdminLayout><ComingSoon /></AdminLayout>
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      storageKey="vorta-theme"
      disableTransitionOnChange={false}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
