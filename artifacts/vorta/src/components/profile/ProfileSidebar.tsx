import { User, Shield, ShieldCheck, Settings, Database } from "lucide-react";
import { cn } from "@/lib/utils";

export type ProfileTab = "account" | "security" | "verification" | "preferences" | "data";

const TABS: { key: ProfileTab; label: string; icon: React.ComponentType<{ className?: string }>; description: string }[] = [
  { key: "account",       label: "Account",       icon: User,        description: "Personal information" },
  { key: "security",      label: "Security",      icon: Shield,      description: "Password, 2FA, sessions" },
  { key: "verification",  label: "Verification",  icon: ShieldCheck, description: "KYC status & tiers" },
  { key: "preferences",   label: "Preferences",   icon: Settings,    description: "Display & notifications" },
  { key: "data",          label: "Data & Privacy", icon: Database,   description: "Export, delete, audit" },
];

interface ProfileSidebarProps {
  active: ProfileTab;
  onChange: (tab: ProfileTab) => void;
}

export function ProfileSidebar({ active, onChange }: ProfileSidebarProps) {
  return (
    <>
      {/* Desktop: vertical sidebar */}
      <div className="hidden lg:block">
        <div className="bg-card/50 backdrop-blur-sm border border-border/50 rounded-2xl p-2 sticky top-6">
          <nav className="space-y-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = active === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => onChange(t.key)}
                  className={cn(
                    "w-full flex items-start gap-3 px-3 py-2.5 rounded-lg transition-all text-left",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/30",
                  )}
                >
                  <Icon className={cn("w-4 h-4 shrink-0 mt-0.5", isActive ? "text-primary" : "text-muted-foreground")} />
                  <div className="min-w-0 flex-1">
                    <div className={cn("text-sm font-medium", isActive ? "text-primary" : "text-foreground")}>{t.label}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{t.description}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Mobile: horizontal scroll tabs */}
      <div className="lg:hidden -mx-4 px-4 overflow-x-auto no-scrollbar">
        <div className="flex gap-2 pb-1 min-w-max">
          {TABS.map((t) => {
            const Icon = t.icon;
            const isActive = active === t.key;
            return (
              <button
                key={t.key}
                onClick={() => onChange(t.key)}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all border shrink-0",
                  isActive
                    ? "bg-primary/10 text-primary border-primary/30"
                    : "text-muted-foreground border-border/50 hover:text-foreground hover:bg-secondary/30",
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
