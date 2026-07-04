import { useState, useEffect } from "react";
import { Moon, Sun, Bell, Globe, DollarSign, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/kyc/form";
import { cn } from "@/lib/utils";

const TIMEZONES = [
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "America/New_York", label: "Eastern Time (US & Canada)" },
  { value: "America/Chicago", label: "Central Time (US & Canada)" },
  { value: "America/Denver", label: "Mountain Time (US & Canada)" },
  { value: "America/Los_Angeles", label: "Pacific Time (US & Canada)" },
  { value: "Europe/London", label: "London (GMT/BST)" },
  { value: "Europe/Paris", label: "Central European (Paris/Berlin)" },
  { value: "Europe/Istanbul", label: "Eastern European (Istanbul)" },
  { value: "Asia/Dubai", label: "Gulf (Dubai)" },
  { value: "Asia/Kolkata", label: "India" },
  { value: "Asia/Shanghai", label: "China" },
  { value: "Asia/Tokyo", label: "Japan" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Australia/Sydney", label: "Sydney" },
  { value: "Africa/Lagos", label: "West Africa (Lagos)" },
  { value: "Africa/Johannesburg", label: "South Africa" },
] as const;

const CURRENCIES = [
  { value: "USD", label: "US Dollar (USD)" },
  { value: "GBP", label: "British Pound (GBP)" },
  { value: "EUR", label: "Euro (EUR)" },
  { value: "EUR", label: "Nigerian Naira (EUR)" },
  { value: "CAD", label: "Canadian Dollar (CAD)" },
  { value: "AUD", label: "Australian Dollar (AUD)" },
  { value: "JPY", label: "Japanese Yen (JPY)" },
  { value: "SGD", label: "Singapore Dollar (SGD)" },
] as const;

type ThemePreference = "dark" | "light" | "system";

// LocalStorage keys — will migrate to backend when preferences endpoint ships
const LS_KEYS = {
  theme: "vorta_theme_pref",
  timezone: "vorta_timezone_pref",
  currency: "vorta_currency_pref",
} as const;

export function PreferencesTab() {
  const [theme, setTheme] = useState<ThemePreference>("dark");
  const [timezone, setTimezone] = useState<string>("UTC");
  const [currency, setCurrency] = useState<string>("USD");
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage on first mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedTheme = localStorage.getItem(LS_KEYS.theme) as ThemePreference | null;
    const savedTz = localStorage.getItem(LS_KEYS.timezone);
    const savedCur = localStorage.getItem(LS_KEYS.currency);
    if (savedTheme) setTheme(savedTheme);
    if (savedTz) setTimezone(savedTz);
    if (savedCur) setCurrency(savedCur);
    setHydrated(true);
  }, []);

  const saveTheme = (t: ThemePreference) => {
    setTheme(t);
    localStorage.setItem(LS_KEYS.theme, t);
    toast.success(`Theme set to ${t}`);
  };

  const saveTimezone = (tz: string) => {
    setTimezone(tz);
    localStorage.setItem(LS_KEYS.timezone, tz);
  };

  const saveCurrency = (c: string) => {
    setCurrency(c);
    localStorage.setItem(LS_KEYS.currency, c);
  };

  return (
    <div className="space-y-6">
      {/* Note about local-only preferences */}
      <div className="rounded-lg border border-border/40 bg-secondary/10 p-3 text-xs text-muted-foreground flex items-start gap-2.5">
        <Sparkles className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
        <span>
          Preferences are stored on this device for now. Cross-device sync is coming soon.
        </span>
      </div>

      {/* Theme */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <Moon className="w-4 h-4 text-primary mt-0.5" />
            <div>
              <h3 className="text-base font-semibold tracking-tight">Appearance</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Choose how Vorta looks on this device.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <ThemeOption
              icon={Moon}
              label="Dark"
              hint="Default"
              active={theme === "dark"}
              onClick={() => saveTheme("dark")}
            />
            <ThemeOption
              icon={Sun}
              label="Light"
              hint="Bright"
              active={theme === "light"}
              onClick={() => saveTheme("light")}
              disabled
            />
            <ThemeOption
              icon={Sparkles}
              label="System"
              hint="Auto"
              active={theme === "system"}
              onClick={() => saveTheme("system")}
              disabled
            />
          </div>
          <div className="text-[11px] text-muted-foreground">
            Light and System themes are being polished — Vorta is dark-first for now.
          </div>
        </CardContent>
      </Card>

      {/* Locale */}
      <Card className="bg-card/50 backdrop-blur-sm border-border/50">
        <CardContent className="p-6 space-y-5">
          <div className="flex items-start gap-2.5">
            <Globe className="w-4 h-4 text-primary mt-0.5" />
            <div>
              <h3 className="text-base font-semibold tracking-tight">Regional settings</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Timezone and display currency for values shown across the app.
              </p>
            </div>
          </div>

          {hydrated && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField
                label="Timezone"
                value={timezone}
                onChange={saveTimezone}
                options={TIMEZONES}
              />
              <SelectField
                label="Display currency"
                value={currency}
                onChange={saveCurrency}
                options={CURRENCIES}
                hint="Approximate fiat display. All accounting is in USDT."
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notifications — placeholder */}
      <Card className="bg-card/30 backdrop-blur-sm border-border/40 border-dashed">
        <CardContent className="p-5">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-secondary/40 border border-border/40 flex items-center justify-center shrink-0">
              <Bell className="w-3.5 h-3.5 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <div className="text-sm font-medium text-foreground/90">Notification preferences</div>
                <span className="text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-secondary/40 border border-border/40 text-muted-foreground">
                  Coming soon
                </span>
              </div>
              <div className="text-xs text-muted-foreground leading-relaxed">
                Per-event toggles: email, SMS, and push for deposits, withdrawals, KYC status changes, and account activity.
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ThemeOption({
  icon: Icon, label, hint, active, onClick, disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string; hint: string; active: boolean; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-xl border p-3 transition-all text-left",
        disabled ? "opacity-40 cursor-not-allowed border-border/30 bg-secondary/10" :
        active ? "border-primary ring-2 ring-primary/30 bg-primary/5" :
                 "border-border/50 bg-card/40 hover:border-border hover:bg-secondary/20",
      )}
    >
      <Icon className={cn("w-4 h-4 mb-2", active ? "text-primary" : "text-muted-foreground")} />
      <div className="text-xs font-semibold">{label}</div>
      <div className="text-[10px] text-muted-foreground">{hint}</div>
    </button>
  );
}
