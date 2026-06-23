import { Link } from "wouter";
import { Construction } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";

export default function ComingSoon() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center animate-in fade-in duration-500">
      <EmptyState 
        icon={Construction}
        title="Coming Soon"
        description="We're working hard to bring this feature to you. Check back soon for updates."
        action={
          <Button asChild variant="outline" className="mt-4">
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
        }
      />
    </div>
  );
}
