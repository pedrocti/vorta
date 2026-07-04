import { useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { ProfileSidebar, type ProfileTab } from "@/components/profile/ProfileSidebar";
import { AccountTab } from "@/components/profile/tabs/AccountTab";
import { SecurityTab } from "@/components/profile/tabs/SecurityTab";
import { VerificationTab } from "@/components/profile/tabs/VerificationTab";
import { PreferencesTab } from "@/components/profile/tabs/PreferencesTab";
import { DataTab } from "@/components/profile/tabs/DataTab";

const TAB_TITLES: Record<ProfileTab, { title: string; description: string }> = {
  account:      { title: "Account",              description: "Your personal information and identity." },
  security:     { title: "Security",             description: "Protect your account with strong safeguards." },
  verification: { title: "Verification",         description: "KYC status and account tiers." },
  preferences:  { title: "Preferences",          description: "Customize how Vorta looks and behaves." },
  data:         { title: "Data & Privacy",       description: "Control your data and legal rights." },
};

export default function Profile() {
  // Initial tab: allow ?tab=security etc. for deep-linking
  const initial = (() => {
    if (typeof window === "undefined") return "account" as ProfileTab;
    const q = new URLSearchParams(window.location.search).get("tab") as ProfileTab | null;
    const valid: ProfileTab[] = ["account", "security", "verification", "preferences", "data"];
    return q && valid.includes(q) ? q : "account";
  })();

  const [activeTab, setActiveTab] = useState<ProfileTab>(initial);

  const setTab = (t: ProfileTab) => {
    setActiveTab(t);
    // Update the URL without a full navigation, so the tab is bookmarkable
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", t);
      window.history.replaceState({}, "", url.toString());
    }
    // Reset scroll to top when switching tabs
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const meta = TAB_TITLES[activeTab];

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title={meta.title} description={meta.description} />

      <div className="grid grid-cols-1 lg:grid-cols-[240px,1fr] gap-6">
        <ProfileSidebar active={activeTab} onChange={setTab} />
        <div className="min-w-0">
          {activeTab === "account"      && <AccountTab />}
          {activeTab === "security"     && <SecurityTab />}
          {activeTab === "verification" && <VerificationTab />}
          {activeTab === "preferences"  && <PreferencesTab />}
          {activeTab === "data"         && <DataTab />}
        </div>
      </div>
    </div>
  );
}
