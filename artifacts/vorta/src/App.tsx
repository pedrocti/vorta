import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
// Most pages call toast() from "sonner"; its container must be mounted or those messages never show.
import { Toaster as SonnerToaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { AdminLayout } from "@/components/layout/AdminLayout";

import ForgotPassword from "@/pages/auth/ForgotPassword";
import ResetPassword from "@/pages/auth/ResetPassword";
import PayLink from "@/pages/pay/PayLink";
import Loans from "@/pages/dashboard/Loans";
import LoanApply from "@/pages/dashboard/LoanApply";
import LoanDetail from "@/pages/dashboard/LoanDetail";
import LoanTerms from "@/pages/dashboard/LoanTerms";
import AdminLoans from "@/pages/admin/Loans";
import AdminLoanDetail from "@/pages/admin/LoanDetail";
import AdminPaymentLinks from "@/pages/admin/PaymentLinks";
import AdminPaymentLinkNew from "@/pages/admin/PaymentLinkNew";
import AdminPaymentLinkDetail from "@/pages/admin/PaymentLinkDetail";
import Verify2FA from "@/pages/auth/Verify2FA";

import Dashboard from "@/pages/dashboard/Dashboard";
import Accounts from "@/pages/dashboard/Accounts";
import Bills from "@/pages/dashboard/Bills";
import Savings from "@/pages/dashboard/Savings";
import NewSavingsPlan from "@/pages/dashboard/NewSavingsPlan";
import SavingsPlanDetail from "@/pages/dashboard/SavingsPlanDetail";
import AdminSavings from "@/pages/admin/Savings";
import Support from "@/pages/dashboard/Support";
import SupportTicketPage from "@/pages/dashboard/SupportTicket";
import AdminSupport from "@/pages/admin/Support";
import AdminSupportTicket from "@/pages/admin/SupportTicket";
import Transactions from "@/pages/dashboard/Transactions";
import Profile from "@/pages/dashboard/Profile";
import Kyc from "@/pages/dashboard/Kyc";
import Terms from "@/pages/legal/Terms";
import Privacy from "@/pages/legal/Privacy";
import ComingSoon from "@/pages/dashboard/ComingSoon";
import Deposit from "@/pages/dashboard/Deposit";
import Assistant from "@/pages/dashboard/Assistant";
import Withdraw from "@/pages/dashboard/Withdraw";
import WithdrawCrypto from "@/pages/dashboard/WithdrawCrypto";
import WithdrawExternal from "@/pages/dashboard/WithdrawExternal";
import WithdrawHistory from "@/pages/dashboard/WithdrawHistory";
import DepositSession from "@/pages/dashboard/DepositSession";
import DepositFiat from "@/pages/dashboard/DepositFiat";
import DepositCrypto from "@/pages/dashboard/DepositCrypto";
import DepositMerchant from "@/pages/dashboard/DepositMerchant";
import DepositUnavailable from "@/pages/dashboard/DepositUnavailable";
import MerchantDepositDetail from "@/pages/dashboard/MerchantDepositDetail";

import AdminDashboard from "@/pages/admin/Dashboard";
import AdminUsers from "@/pages/admin/Users";
import AdminTransactions from "@/pages/admin/Transactions";
import AdminKyc from "@/pages/admin/Kyc";
import AdminKycDetail from "@/pages/admin/KycDetail";
import Gift from "@/pages/dashboard/Gift";
import Flight from "@/pages/dashboard/Flight";
import Tickets from "@/pages/dashboard/Tickets";
import Invest from "@/pages/dashboard/Invest";
import AdminInvest from "@/pages/admin/Invest";
import Transfers from "@/pages/dashboard/Transfers";
import TransferNew from "@/pages/dashboard/TransferNew";
import CardPage from "@/pages/dashboard/CardPage";
import AdminTransfers from "@/pages/admin/Transfers";
import AdminTransferDetail from "@/pages/admin/TransferDetail";
import Concierge from "@/pages/dashboard/Concierge";
import ConciergeDetail from "@/pages/dashboard/ConciergeDetail";
import TransferDetail from "@/pages/dashboard/TransferDetail";
import AdminConcierge from "@/pages/admin/Concierge";
import AdminConciergeDetail from "@/pages/admin/ConciergeDetail";
import AdminAuditLog from "@/pages/admin/AuditLog";
import AdminDepositWallets from "@/pages/admin/DepositWallets";
import AdminDeposits from "@/pages/admin/Deposits";
import AdminUsdMigration from "@/pages/admin/UsdMigration";
import AdminMerchantDeposits from "@/pages/admin/MerchantDeposits";
import AdminMerchantDepositDetail from "@/pages/admin/MerchantDepositDetail";
import AdminWithdrawals from "@/pages/admin/Withdrawals";
import AdminSmtpSettings from "@/pages/admin/SmtpSettings";
import AdminEmailTemplates from "@/pages/admin/EmailTemplates";
import { FeatureGate } from "@/lib/features";

import AdminFees from "@/pages/admin/Fees";
import AdminPendingCredits from "@/pages/admin/PendingCredits";
import AdminCards from "@/pages/admin/Cards";
import AdminCardDetail from "@/pages/admin/CardDetail";
import { RequireAdmin } from "@/components/auth/RequireAdmin";
import NotFound from "@/pages/not-found";
import { isAuthenticated } from "@/lib/auth";

import { useGetMe } from "@workspace/api-client-react";
// Data stays fresh for 30s, so moving between pages doesn't refetch everything,
// and a failed request is retried once after a second instead of three times
// with growing waits, so errors show quickly instead of looking like loading.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, retryDelay: 1_000, refetchOnWindowFocus: true },
  },
});

function Router() {
  return (
    <ErrorBoundary>
      <Switch>
      <Route path="/">
        {() => isAuthenticated() ? <RootRedirect /> : <PageRedirect to="/" />}
      </Route>

      <Route path="/login">{() => <PageRedirect to="/login" />}</Route>
      <Route path="/register">{() => <PageRedirect to="/open-account" />}</Route>
      <Route path="/forgot-password" component={ForgotPassword} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/pay/:code" component={PayLink} />
      <Route path="/verify-2fa" component={Verify2FA} />

      <Route path="/dashboard">
        <DashboardLayout><Dashboard /></DashboardLayout>
      </Route>
      <Route path="/accounts">
        <DashboardLayout><Accounts /></DashboardLayout>
      </Route>
      <Route path="/savings">
        <DashboardLayout><Savings /></DashboardLayout>
      </Route>
      <Route path="/savings/new">
        <DashboardLayout><NewSavingsPlan /></DashboardLayout>
      </Route>
      <Route path="/savings/:id">
        <DashboardLayout><SavingsPlanDetail /></DashboardLayout>
      </Route>
      <Route path="/support">
        <DashboardLayout><Support /></DashboardLayout>
      </Route>
      <Route path="/support/:id">
        <DashboardLayout><SupportTicketPage /></DashboardLayout>
      </Route>
      <Route path="/bills">
        <DashboardLayout><Bills /></DashboardLayout>
      </Route>
      <Route path="/transactions">
        <DashboardLayout><Transactions /></DashboardLayout>
      </Route>
      <Route path="/profile">
        <DashboardLayout><Profile /></DashboardLayout>
      </Route>
      <Route path="/terms"><Terms /></Route>
      <Route path="/privacy"><Privacy /></Route>
      <Route path="/kyc">
        <DashboardLayout><Kyc /></DashboardLayout>
      </Route>
      <Route path="/withdraw">
        <DashboardLayout><Withdraw /></DashboardLayout>
      </Route>
      <Route path="/withdraw/history">
        <DashboardLayout><WithdrawHistory /></DashboardLayout>
      </Route>
      <Route path="/withdraw/crypto">
        <DashboardLayout><WithdrawCrypto /></DashboardLayout>
      </Route>
      <Route path="/withdraw/:method">
        <DashboardLayout><WithdrawExternal /></DashboardLayout>
      </Route>
      <Route path="/assistant">
        <DashboardLayout><Assistant /></DashboardLayout>
      </Route>
      <Route path="/deposit">
        <DashboardLayout><Deposit /></DashboardLayout>
      </Route>
      <Route path="/deposit/sessions/:id">
        <DashboardLayout><DepositSession /></DashboardLayout>
      </Route>
      <Route path="/deposit/merchant/:id">
        <DashboardLayout><MerchantDepositDetail /></DashboardLayout>
      </Route>
      <Route path="/loans/terms">
        <DashboardLayout><FeatureGate feature="loans" title="Loans"><LoanTerms /></FeatureGate></DashboardLayout>
      </Route>
      <Route path="/loans/apply/:type">
        <DashboardLayout><FeatureGate feature="loans" title="Loans"><LoanApply /></FeatureGate></DashboardLayout>
      </Route>
      <Route path="/loans/:id">
        <DashboardLayout><LoanDetail /></DashboardLayout>
      </Route>
      <Route path="/loans">
        <DashboardLayout><FeatureGate feature="loans" title="Loans"><Loans /></FeatureGate></DashboardLayout>
      </Route>
      <Route path="/deposit/crypto">
        <DashboardLayout><DepositCrypto /></DashboardLayout>
      </Route>
      <Route path="/deposit/merchant">
        <DashboardLayout><DepositMerchant /></DashboardLayout>
      </Route>
      <Route path="/deposit/card">
        <DashboardLayout><DepositUnavailable kind="card" /></DashboardLayout>
      </Route>
      <Route path="/deposit/bank">
        <DashboardLayout><DepositUnavailable kind="bank" /></DashboardLayout>
      </Route>
      <Route path="/deposit/fiat">
        <DashboardLayout><DepositFiat /></DashboardLayout>
      </Route>
      <Route path="/coming-soon">
        <DashboardLayout><ComingSoon /></DashboardLayout>
      </Route>

      <Route path="/admin">
        <RequireAdmin><AdminLayout><AdminDashboard /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/transactions">
        <RequireAdmin><AdminLayout><AdminTransactions /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/users">
        <RequireAdmin><AdminLayout><AdminUsers /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/card">
        <DashboardLayout><CardPage /></DashboardLayout>
      </Route>
      <Route path="/transfers/new">
        <DashboardLayout><TransferNew /></DashboardLayout>
      </Route>
      <Route path="/transfers/:id">
        <DashboardLayout><TransferDetail /></DashboardLayout>
      </Route>
      <Route path="/transfers">
        <DashboardLayout><Transfers /></DashboardLayout>
      </Route>
      <Route path="/admin/transfers/:id">
        <RequireAdmin><AdminLayout><AdminTransferDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/credits/pending">
        <RequireAdmin><AdminLayout><AdminPendingCredits /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/cards/:id">
        <RequireAdmin><AdminLayout><AdminCardDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/cards">
        <RequireAdmin><AdminLayout><AdminCards /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/transfers">
        <RequireAdmin><AdminLayout><AdminTransfers /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/invest">
        <DashboardLayout><Invest /></DashboardLayout>
      </Route>
      <Route path="/admin/invest">
        <RequireAdmin><AdminLayout><AdminInvest /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/tickets">
        <DashboardLayout><Tickets /></DashboardLayout>
      </Route>
      <Route path="/flight">
        <DashboardLayout><Flight /></DashboardLayout>
      </Route>
      <Route path="/gift">
        <DashboardLayout><Gift /></DashboardLayout>
      </Route>
      <Route path="/concierge/:id">
        <DashboardLayout><ConciergeDetail /></DashboardLayout>
      </Route>
      <Route path="/concierge">
        <DashboardLayout><Concierge /></DashboardLayout>
      </Route>
      <Route path="/admin/concierge/:id">
        <RequireAdmin><AdminLayout><AdminConciergeDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/concierge">
        <RequireAdmin><AdminLayout><AdminConcierge /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/kyc/:userId">
        <RequireAdmin><AdminLayout><AdminKycDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/kyc">
        <RequireAdmin><AdminLayout><AdminKyc /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/fees">
        <RequireAdmin><AdminLayout><AdminFees /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/audit-log">
        <RequireAdmin><AdminLayout><AdminAuditLog /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/withdrawals">
        <RequireAdmin><AdminLayout><AdminWithdrawals /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/merchant-deposits/:id">
        <RequireAdmin><AdminLayout><AdminMerchantDepositDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/merchant-deposits">
        <RequireAdmin><AdminLayout><AdminMerchantDeposits /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/loans/:id">
        <RequireAdmin><AdminLayout><AdminLoanDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/loans">
        <RequireAdmin><AdminLayout><AdminLoans /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/payment-links/new">
        <RequireAdmin><AdminLayout><AdminPaymentLinkNew /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/payment-links/:id">
        <RequireAdmin><AdminLayout><AdminPaymentLinkDetail /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/payment-links">
        <RequireAdmin><AdminLayout><AdminPaymentLinks /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/support">
        <RequireAdmin><AdminLayout><AdminSupport /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/support/:id">
        <RequireAdmin><AdminLayout><AdminSupportTicket /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/savings">
        <RequireAdmin><AdminLayout><AdminSavings /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/usd-migration">
        <RequireAdmin><AdminLayout><AdminUsdMigration /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/deposits">
        <RequireAdmin><AdminLayout><AdminDeposits /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/deposit-wallets">
        <RequireAdmin><AdminLayout><AdminDepositWallets /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/settings/email-templates">
        <RequireAdmin><AdminLayout><AdminEmailTemplates /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/settings/smtp">
        <RequireAdmin><AdminLayout><AdminSmtpSettings /></AdminLayout></RequireAdmin>
      </Route>
      <Route path="/admin/:rest*">
        <RequireAdmin><AdminLayout><ComingSoon /></AdminLayout></RequireAdmin>
      </Route>

      <Route component={NotFound} />
    </Switch>
      </ErrorBoundary>
  );
}

// The public pages are static HTML in public/, outside the React app.
function PageRedirect({ to }: { to: string }) {
  useEffect(() => {
    // "to" starts with "/"; join without doubling the slash ("//login" would be read as a host).
    window.location.replace(import.meta.env.BASE_URL.replace(/\/$/, "") + to);
  }, [to]);
  return null;
}

function RootRedirect() {
  const { data: me, isLoading } = useGetMe();
  if (isLoading) return null;
  const dest = me?.role === "ADMIN" || me?.role === "SUPER_ADMIN" ? "/admin" : "/dashboard";
  return <Redirect to={dest} />;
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
          <SonnerToaster theme="dark" position="top-center" richColors closeButton duration={6000} />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
