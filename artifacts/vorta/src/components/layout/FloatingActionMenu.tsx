import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, X, Send, Gift, Plane, Ticket, TrendingUp, Repeat,
  ArrowDownLeft, ArrowUpRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Add or rearrange actions here — they will animate in automatically.
const actions = [
  { title: "Deposit",  icon: ArrowDownLeft, href: "/coming-soon" },
  { title: "Send",     icon: ArrowUpRight,  href: "/coming-soon" },
  { title: "Withdraw", icon: ArrowUpRight,  href: "/coming-soon" },
  { title: "Convert",  icon: Repeat,        href: "/coming-soon" },
  { title: "Invest",   icon: TrendingUp,    href: "/coming-soon" },
  { title: "Gift",     icon: Gift,          href: "/coming-soon" },
  { title: "Flight",   icon: Plane,         href: "/coming-soon" },
  { title: "Tickets",  icon: Ticket,        href: "/coming-soon" },
];

export function FloatingActionMenu() {
  const [open, setOpen] = useState(false);

  // Close on Escape and lock body scroll while open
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
            className="md:hidden fixed inset-0 z-40 bg-background/70 backdrop-blur-md"
          />
        )}
      </AnimatePresence>

      {/* Action sheet — slides up from above the tab bar */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="md:hidden fixed left-0 right-0 bottom-[88px] z-50 px-4"
          >
            <div className="bg-popover border border-popover-border rounded-2xl shadow-xl p-3">
              <div className="px-2 pt-1 pb-2 flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                  Actions
                </span>
                <span className="text-[10px] text-muted-foreground/70">
                  Tap to open
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {actions.map((action, i) => (
                  <motion.div
                    key={action.title}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.03 + i * 0.025, duration: 0.18 }}
                  >
                    <Link href={action.href} onClick={() => setOpen(false)}>
                      <button className="w-full flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-xl bg-muted/40 hover:bg-muted/70 active:bg-muted border border-border/40 transition-colors">
                        <div className="w-9 h-9 rounded-full bg-foreground text-background flex items-center justify-center">
                          <action.icon className="w-4 h-4" strokeWidth={2} />
                        </div>
                        <span className="text-[10px] font-medium text-foreground leading-tight">
                          {action.title}
                        </span>
                      </button>
                    </Link>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FAB itself */}
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-label={open ? "Close action menu" : "Open action menu"}
        aria-expanded={open}
        className={cn(
          "md:hidden fixed z-50 right-4 bottom-[76px]",
          "w-14 h-14 rounded-full shadow-lg",
          "bg-primary text-primary-foreground",
          "flex items-center justify-center",
          "transition-transform active:scale-95",
        )}
      >
        <motion.div
          animate={{ rotate: open ? 45 : 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          {open ? <X className="w-5 h-5" strokeWidth={2.25} /> : <Plus className="w-5 h-5" strokeWidth={2.25} />}
        </motion.div>
      </button>
    </>
  );
}
