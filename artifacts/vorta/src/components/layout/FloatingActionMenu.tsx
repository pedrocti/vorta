import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gift, Plane, Ticket, Receipt, MessageCircle,
  ArrowDownLeft, ArrowUpRight, ArrowRightLeft,
  UserCircle, FileCheck, History, LogOut, Loader2, PiggyBank, LifeBuoy } from "lucide-react";
import { useLogout } from "@workspace/api-client-react";
import { clearToken } from "@/lib/auth";
import { cn } from "@/lib/utils";

type Item = { title: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; href: string };

const QUICK_ACTIONS: Item[] = [
  { title: "Deposit",  icon: ArrowDownLeft, href: "/deposit" },
  { title: "Transfer", icon: ArrowUpRight,  href: "/transfers/new" },
  { title: "Withdraw", icon: ArrowUpRight,  href: "/withdraw" },
];

const SERVICES: Item[] = [
  { title: "HiveSave", icon: PiggyBank,     href: "/savings" },
  { title: "Pay bills", icon: Receipt,       href: "/bills" },
  { title: "Gift",      icon: Gift,          href: "/gift" },
  { title: "Flight",    icon: Plane,         href: "/flight" },
  { title: "Tickets",   icon: Ticket,        href: "/tickets" },
  { title: "Concierge", icon: MessageCircle, href: "/concierge" },
];

// Anything can open this menu: the bottom bar's More tab, the dashboard's More button.
export const OPEN_MORE_EVENT = "vorta:open-more";
export function openMoreMenu() {
  window.dispatchEvent(new Event(OPEN_MORE_EVENT));
}

const ACCOUNT: Item[] = [
  { title: "Transactions",    icon: ArrowRightLeft, href: "/transactions" },
  { title: "Withdraw history", icon: History,        href: "/withdraw/history" },
  { title: "KYC & Limits",    icon: FileCheck,      href: "/kyc" },
  { title: "Profile",         icon: UserCircle,     href: "/profile" },
  { title: "Support",         icon: LifeBuoy,       href: "/support" },
];

export function FloatingActionMenu() {
  const [open, setOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const logoutMut = useLogout();

  const handleLogout = () => {
    logoutMut.mutate(undefined, {
      onSuccess: () => {
        clearToken();
        window.location.href = "/login";
      },
    });
  };

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_MORE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MORE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      {/* Backdrop */}
      <AnimatePresence>
        {open && (
          <motion.button
            type="button"
            aria-label="Close menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-background/70 backdrop-blur-md"
          />
        )}
      </AnimatePresence>

      {/* Sheet: above the bottom bar on phones, centred on larger screens */}
      <AnimatePresence>
        {open && (
          <div className="fixed z-50 left-0 right-0 bottom-[84px] px-4 max-h-[80vh] md:bottom-auto md:top-1/2 md:left-1/2 md:right-auto md:-translate-x-1/2 md:-translate-y-1/2 md:w-[460px] md:px-0">
          <motion.div
            role="dialog"
            aria-label="More"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <div className="bg-popover border border-popover-border rounded-2xl shadow-xl p-3 overflow-y-auto max-h-[calc(80vh-1rem)]">
              <MenuSection label="Quick actions" items={QUICK_ACTIONS} cols={3} onClose={() => setOpen(false)} startDelay={0.03} />
              <MenuSection label="Services" items={SERVICES} cols={3} onClose={() => setOpen(false)} startDelay={0.09} />
              <MenuSection label="Account" items={ACCOUNT} cols={3} onClose={() => setOpen(false)} startDelay={0.15} />

              {/* Logout — styled distinctly, requires confirm */}
              <div className="mt-3 pt-3 border-t border-border/40">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(true)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-danger/5 hover:bg-danger/10 active:bg-danger/15 border border-danger/25 transition-colors text-danger"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                  <span className="text-[12px] font-medium">Sign out</span>
                </button>
              </div>
            </div>
          </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Logout confirm dialog */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => !logoutMut.isPending && setShowLogoutConfirm(false)}
              className="fixed inset-0 z-[60] bg-background/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-[70] md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[380px]"
            >
              <div className="bg-popover border border-popover-border rounded-2xl shadow-xl p-5 space-y-4">
                <div>
                  <div className="text-base font-semibold text-foreground mb-1">Sign out?</div>
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    You'll need to sign in again to access your account.
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setShowLogoutConfirm(false)}
                    disabled={logoutMut.isPending}
                    className="py-2.5 rounded-xl bg-muted/40 hover:bg-muted/60 border border-border/40 text-sm font-medium text-foreground transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleLogout}
                    disabled={logoutMut.isPending}
                    className="py-2.5 rounded-xl bg-danger hover:bg-danger/90 text-sm font-medium text-danger-foreground transition-colors flex items-center justify-center gap-1.5"
                  >
                    {logoutMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Sign out
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </>
  );
}

function MenuSection({ label, items, cols, onClose, startDelay, last }: {
  label: string;
  items: Item[];
  cols: 3 | 4;
  onClose: () => void;
  startDelay: number;
  last?: boolean;
}) {
  return (
    <div className={cn(!last && "mb-3")}>
      <div className="px-2 pt-1 pb-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground/80">
          {label}
        </span>
      </div>
      <div className={cn("grid gap-2", cols === 3 ? "grid-cols-3" : "grid-cols-4")}>
        {items.map((item, i) => (
          <motion.div
            key={item.title}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: startDelay + i * 0.02, duration: 0.16 }}
          >
            <Link href={item.href} onClick={onClose}>
              <button className="w-full flex flex-col items-center justify-center gap-1.5 py-2.5 px-1.5 rounded-xl bg-muted/40 hover:bg-muted/70 active:bg-muted border border-border/40 transition-colors">
                <div className="w-8 h-8 rounded-full bg-foreground text-background flex items-center justify-center">
                  <item.icon className="w-[15px] h-[15px]" strokeWidth={2} />
                </div>
                <span className="text-[10px] font-medium text-foreground leading-tight text-center">
                  {item.title}
                </span>
              </button>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
