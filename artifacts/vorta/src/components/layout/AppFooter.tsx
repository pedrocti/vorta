import { Link } from "wouter";

export function AppFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-12 pt-5 pb-2 text-center border-t border-border">
      <div className="inline-flex flex-wrap justify-center items-center gap-x-2 gap-y-1 text-[10px] uppercase tracking-[0.15em] text-muted-foreground/60">
        <span>© {year} Vorta</span>
        <span className="text-muted-foreground/30">·</span>
        <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
        <span className="text-muted-foreground/30">·</span>
        <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
        <span className="text-muted-foreground/30">·</span>
        <Link href="/support" className="hover:text-foreground transition-colors">Support</Link>
        <span className="text-muted-foreground/30">·</span>
        <a href="mailto:support@vortahive.com" className="hover:text-foreground transition-colors normal-case tracking-normal">support@vortahive.com</a>
      </div>
    </footer>
  );
}
