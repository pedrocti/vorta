import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence, type PanInfo } from "framer-motion";
import {
  PiggyBank, Receipt, ArrowLineUp, CallBell, Gift, AirplaneTilt, Ticket, ChartLineUp,
  ArrowsLeftRight, ClockCounterClockwise, IdentificationCard, UserCircle, Lifebuoy,
  CaretRight, X, SignOut, CircleNotch, type Icon, Bank } from "@phosphor-icons/react";
import { useLogout, useGetMe } from "@workspace/api-client-react";
import { clearToken } from "@/lib/auth";
import { IconChip } from "@/components/home/HomeParts";

type Item = { title: string; icon: Icon; href: string };

const SERVICES: Item[] = [
  { title: "HiveSave", icon: PiggyBank, href: "/savings" },
  { title: "Pay bills", icon: Receipt, href: "/bills" },
  { title: "Withdraw", icon: ArrowLineUp, href: "/withdraw" },
  { title: "Concierge", icon: CallBell, href: "/concierge" },
  { title: "Gift", icon: Gift, href: "/gift" },
  { title: "Flight", icon: AirplaneTilt, href: "/flight" },
  { title: "Tickets", icon: Ticket, href: "/tickets" },
  { title: "Invest", icon: ChartLineUp, href: "/invest" },
  { title: "Loans", icon: Bank, href: "/loans" },
];

const ACCOUNT: Item[] = [
  { title: "Transactions", icon: ArrowsLeftRight, href: "/transactions" },
  { title: "Withdraw history", icon: ClockCounterClockwise, href: "/withdraw/history" },
  { title: "Verification & limits", icon: IdentificationCard, href: "/kyc" },
  { title: "Profile & security", icon: UserCircle, href: "/profile" },
  { title: "Support", icon: Lifebuoy, href: "/support" },
];

import { OPEN_MORE_EVENT } from "@/lib/moreMenu";
import { useFeature } from "@/lib/features";
export { OPEN_MORE_EVENT, openMoreMenu } from "@/lib/moreMenu";

const sheetSurface =
  "bg-[linear-gradient(170deg,hsl(220_9%_12.5%),hsl(222_9%_9%))] ring-1 ring-inset ring-white/[0.06] shadow-[0_-24px_60px_-20px_rgb(0_0_0/0.9)]";

export function FloatingActionMenu() {
  const [open, setOpen] = useState(false);
  const loansOn = useFeature("loans");
  const services = SERVICES.filter((s) => s.href !== "/loans" || loansOn);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const logoutMut = useLogout();
  const { data: me } = useGetMe();
  const close = () => { setOpen(false); setConfirmSignOut(false); };
  // Phones get a bottom sheet you can swipe down; larger screens a centred panel.
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    const onOpen = () => { setDesktop(window.matchMedia("(min-width: 768px)").matches); setOpen(true); };
    window.addEventListener(OPEN_MORE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MORE_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Swipe the sheet down to close it.
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 600) close();
  };

  const signOut = () => logoutMut.mutate(undefined, {
    onSuccess: () => { clearToken(); window.location.href = "/login"; },
    onError: () => { clearToken(); window.location.href = "/login"; },
  });

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            key="backdrop"
            type="button"
            aria-label="Close menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={close}
            className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
          />
          <div key="sheet-wrap" className="fixed z-[70] inset-x-0 bottom-0 md:inset-0 md:flex md:items-center md:justify-center md:pointer-events-none">
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="More"
            initial={desktop ? { y: 24, opacity: 0, scale: 0.98 } : { y: "100%" }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={desktop ? { y: 24, opacity: 0, scale: 0.98 } : { y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
            drag={desktop ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
            className={`max-h-[88vh] flex flex-col rounded-t-[30px] ${sheetSurface} md:pointer-events-auto md:w-[460px] md:max-h-[84vh] md:rounded-[30px]`}
          >
            {/* Handle + header */}
            <div className="shrink-0 px-5 pt-3 pb-2 cursor-grab active:cursor-grabbing">
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/20 md:hidden" aria-hidden="true" />
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] font-semibold tracking-[-0.02em]">More</h2>
                <button type="button" onClick={close} aria-label="Close"
                  className="w-10 h-10 rounded-full bg-white/[0.07] ring-1 ring-inset ring-white/[0.08] flex items-center justify-center text-foreground hover:bg-white/[0.12] active:scale-95 transition">
                  <X size={18} weight="bold" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
              {/* Who's signed in */}
              {me && (
                <Link href="/profile" onClick={close}
                  className="mt-1 flex items-center gap-3.5 rounded-[20px] bg-white/[0.03] ring-1 ring-inset ring-white/[0.05] px-4 py-3 hover:bg-white/[0.05]">
                  <span className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[14px] font-semibold">
                    {`${me.firstName?.[0] ?? ""}${me.lastName?.[0] ?? ""}`.toUpperCase() || "V"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium truncate">{me.firstName} {me.lastName}</span>
                    <span className="block text-[12.5px] text-muted-foreground truncate">@{me.username}</span>
                  </span>
                  <CaretRight size={16} className="text-muted-foreground" />
                </Link>
              )}

              {/* Services: round chips, like the dashboard */}
              <div className="mt-6 mb-3 px-1 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Services</div>
              <div className="grid grid-cols-4 gap-y-5 gap-x-2">
                {services.map((s, i) => (
                  <motion.div key={s.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 + i * 0.025, duration: 0.2 }}>
                    <Link href={s.href} onClick={close} className="flex flex-col items-center gap-2 active:scale-95 transition-transform">
                      <IconChip icon={s.icon} tone="plain" size={50} />
                      <span className="text-[12px] font-medium text-foreground/90 text-center leading-tight">{s.title}</span>
                    </Link>
                  </motion.div>
                ))}
              </div>

              {/* Account: a quiet list */}
              <div className="mt-7 mb-3 px-1 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Account</div>
              <div className="rounded-[22px] bg-white/[0.03] ring-1 ring-inset ring-white/[0.05] divide-y divide-white/[0.05] overflow-hidden">
                {ACCOUNT.map((a) => (
                  <Link key={a.title} href={a.href} onClick={close} className="flex items-center gap-3.5 px-4 py-3.5 hover:bg-white/[0.03] active:bg-white/[0.05]">
                    <a.icon size={20} weight="duotone" className="text-primary shrink-0" />
                    <span className="flex-1 text-[14.5px]">{a.title}</span>
                    <CaretRight size={15} className="text-muted-foreground" />
                  </Link>
                ))}
              </div>

              {/* Sign out, with a confirm step in place */}
              <div className="mt-5">
                {confirmSignOut ? (
                  <div className="rounded-[20px] bg-danger/[0.06] ring-1 ring-inset ring-danger/25 p-4 flex items-center gap-3">
                    <span className="flex-1 text-[13.5px]">Sign out of VortaHive?</span>
                    <button type="button" onClick={() => setConfirmSignOut(false)} disabled={logoutMut.isPending}
                      className="rounded-full px-4 py-2 text-[13px] font-medium ring-1 ring-inset ring-white/[0.12]">Cancel</button>
                    <button type="button" onClick={signOut} disabled={logoutMut.isPending}
                      className="rounded-full px-4 py-2 text-[13px] font-semibold bg-danger text-danger-foreground inline-flex items-center gap-1.5">
                      {logoutMut.isPending && <CircleNotch size={14} className="animate-spin" />} Sign out
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmSignOut(true)}
                    className="w-full flex items-center justify-center gap-2 rounded-[20px] py-3.5 text-[14px] font-medium text-danger hover:bg-danger/[0.06]">
                    <SignOut size={18} /> Sign out
                  </button>
                )}
              </div>
            </div>
          </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
