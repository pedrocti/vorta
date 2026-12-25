import { Link, useLocation } from "wouter";
import { useGetMe } from "@workspace/api-client-react";
import { VortaLogo } from "@/components/shared/VortaLogo";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Globe } from "@phosphor-icons/react";

export function MobileHeader() {
  const [location] = useLocation();
  const { data: user } = useGetMe();
  const logoTarget = location.startsWith("/admin") ? "/admin" : "/dashboard";
  const initials = `${user?.firstName?.[0] ?? ""}${user?.lastName?.[0] ?? ""}`.toUpperCase() || "V";

  return (
    <header className="md:hidden sticky top-0 z-40 h-16 bg-background/85 backdrop-blur-xl px-4 flex items-center justify-between">
      <Link href={logoTarget} aria-label="VortaHive home">
        <VortaLogo size="md" />
      </Link>
      <div className="flex items-center gap-2.5">
      <a href="/index.html" aria-label="Back to homepage"
        className="h-10 px-3.5 rounded-full bg-white/[0.05] ring-1 ring-inset ring-white/[0.07] flex items-center gap-1.5 text-[13px] font-medium text-foreground/90 hover:text-foreground">
        <Globe size={17} weight="duotone" className="text-primary" /> Home
      </a>
      <Link href="/profile" aria-label="Profile">
        <Avatar className="w-10 h-10 border border-border">
          <AvatarImage src={user?.profileImage || ""} alt="" />
          <AvatarFallback className="bg-muted text-foreground text-sm font-semibold">{initials}</AvatarFallback>
        </Avatar>
      </Link>
      </div>
    </header>
  );
}
