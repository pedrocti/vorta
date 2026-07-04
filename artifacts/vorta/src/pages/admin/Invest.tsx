import { useState } from "react";
import { format } from "date-fns";
import {
  Plus, Pencil, Trash2, Eye, EyeOff, ExternalLink, Loader2,
  BookOpen, GripVertical, Info,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminListInvestPartners,
  useAdminCreateInvestPartner,
  useAdminUpdateInvestPartner,
  useAdminDeleteInvestPartner,
  getAdminListInvestPartnersQueryKey,
  getListInvestPartnersQueryKey,
} from "@workspace/api-client-react";
import type { InvestPartner } from "@workspace/api-client-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const CATEGORY_SUGGESTIONS = [
  "Crypto exchange",
  "Robo-adviser",
  "Stocks & ETFs",
  "Real estate",
  "Alternative assets",
  "Retirement / pensions",
  "Education & courses",
];

type FormState = {
  name: string;
  logoUrl: string;
  category: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
  displayOrder: number;
  isActive: boolean;
};

const emptyForm: FormState = {
  name: "",
  logoUrl: "",
  category: "",
  description: "",
  ctaLabel: "Learn more",
  ctaUrl: "",
  displayOrder: 100,
  isActive: true,
};

export default function AdminInvest() {
  const queryClient = useQueryClient();
  const { data: partners, isLoading } = useAdminListInvestPartners({
    query: { queryKey: getAdminListInvestPartnersQueryKey(), refetchInterval: 30000 },
  });

  const createMut = useAdminCreateInvestPartner();
  const updateMut = useAdminUpdateInvestPartner();
  const deleteMut = useAdminDeleteInvestPartner();

  const [editing, setEditing] = useState<InvestPartner | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [confirmDelete, setConfirmDelete] = useState<InvestPartner | null>(null);

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm, displayOrder: (partners?.length ?? 0) * 10 + 100 });
    setShowForm(true);
  };

  const openEdit = (p: InvestPartner) => {
    setEditing(p);
    setForm({
      name: p.name,
      logoUrl: p.logoUrl ?? "",
      category: p.category,
      description: p.description,
      ctaLabel: p.ctaLabel,
      ctaUrl: p.ctaUrl,
      displayOrder: p.displayOrder,
      isActive: p.isActive,
    });
    setShowForm(true);
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: getAdminListInvestPartnersQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListInvestPartnersQueryKey() });
  };

  const validateForm = (): string | null => {
    if (!form.name.trim()) return "Name is required";
    if (!form.category.trim()) return "Category is required";
    if (!form.description.trim()) return "Description is required";
    if (!form.ctaUrl.trim()) return "CTA URL is required";
    try { new URL(form.ctaUrl.trim()); } catch { return "CTA URL must start with http:// or https://"; }
    if (form.logoUrl.trim()) {
      try { new URL(form.logoUrl.trim()); } catch { return "Logo URL, if provided, must be a full URL"; }
    }
    return null;
  };

  const handleSubmit = () => {
    const err = validateForm();
    if (err) { toast.error(err); return; }

    const payload = {
      name: form.name.trim(),
      logoUrl: form.logoUrl.trim() || null,
      category: form.category.trim(),
      description: form.description.trim(),
      ctaLabel: form.ctaLabel.trim() || "Learn more",
      ctaUrl: form.ctaUrl.trim(),
      displayOrder: form.displayOrder,
      isActive: form.isActive,
    };

    if (editing) {
      updateMut.mutate({ id: editing.id, data: payload }, {
        onSuccess: () => {
          toast.success("Partner updated");
          setShowForm(false); setEditing(null); setForm(emptyForm);
          refresh();
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Update failed"),
      });
    } else {
      createMut.mutate({ data: payload }, {
        onSuccess: () => {
          toast.success("Partner created");
          setShowForm(false); setForm(emptyForm);
          refresh();
        },
        onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Create failed"),
      });
    }
  };

  const handleToggleActive = (p: InvestPartner) => {
    updateMut.mutate({ id: p.id, data: { isActive: !p.isActive } }, {
      onSuccess: () => {
        toast.success(p.isActive ? "Hidden from public directory" : "Now visible in public directory");
        refresh();
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Toggle failed"),
    });
  };

  const handleDelete = () => {
    if (!confirmDelete) return;
    deleteMut.mutate({ id: confirmDelete.id }, {
      onSuccess: () => {
        toast.success("Partner deleted");
        setConfirmDelete(null);
        refresh();
      },
      onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Delete failed"),
    });
  };

  const isSaving = createMut.isPending || updateMut.isPending;

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Invest partners"
        description="Curated directory shown to users at /invest. Editorial only — no compensation."
        actions={
          <Button onClick={openNew} size="sm">
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add partner
          </Button>
        }
      />

      <div className="rounded-xl border border-border/40 bg-secondary/10 p-3 flex items-start gap-2.5 text-xs text-muted-foreground">
        <Info className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          Partners are shown in order of <strong className="text-foreground">display order</strong> (ascending), then name.
          Inactive partners are hidden from users but preserved here for editing.
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        </div>
      ) : !partners || partners.length === 0 ? (
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardContent className="p-0">
            <EmptyState
              icon={BookOpen}
              title="No partners yet"
              description="Add the first partner to seed the public directory."
              className="border-0 rounded-none bg-transparent"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {partners.map((p) => (
            <PartnerRow
              key={p.id}
              partner={p}
              onEdit={() => openEdit(p)}
              onToggle={() => handleToggleActive(p)}
              onDelete={() => setConfirmDelete(p)}
            />
          ))}
        </div>
      )}

      {/* Create / edit dialog */}
      <Dialog open={showForm} onOpenChange={(o) => { if (!o) { setShowForm(false); setEditing(null); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit partner" : "Add partner"}</DialogTitle>
            <DialogDescription>
              Editorial only — do not add platforms where Vorta receives compensation.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-4 max-h-[65vh] overflow-y-auto">
            <FormField label="Name" required>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Vanguard" autoFocus />
            </FormField>

            <FormField label="Logo URL" hint="Paste a public image URL (PNG, SVG, or JPG). Optional — falls back to initial-in-square.">
              <Input value={form.logoUrl} onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))} placeholder="https://…" />
            </FormField>

            <FormField label="Category" required hint="Free text — suggestions shown as chips.">
              <Input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} placeholder="Robo-adviser" list="invest-categories" />
              <datalist id="invest-categories">
                {CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
              </datalist>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {CATEGORY_SUGGESTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, category: c }))}
                    className="text-[10px] px-2 py-0.5 rounded-full bg-secondary/40 border border-border/40 text-muted-foreground hover:text-foreground hover:border-border transition-colors"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </FormField>

            <FormField label="Description" required hint="2–3 sentences. Neutral, factual — not promotional.">
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={4}
                placeholder="Low-cost index fund provider. US-focused. Minimum investment varies by fund."
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="CTA label" hint="Button text.">
                <Input value={form.ctaLabel} onChange={(e) => setForm((f) => ({ ...f, ctaLabel: e.target.value }))} placeholder="Learn more" />
              </FormField>
              <FormField label="Display order" hint="Lower = appears first.">
                <Input
                  type="number"
                  value={form.displayOrder}
                  onChange={(e) => setForm((f) => ({ ...f, displayOrder: parseInt(e.target.value) || 0 }))}
                />
              </FormField>
            </div>

            <FormField label="CTA URL" required hint="External URL. Must include https://">
              <Input value={form.ctaUrl} onChange={(e) => setForm((f) => ({ ...f, ctaUrl: e.target.value }))} placeholder="https://vanguard.com" />
            </FormField>

            <div className="flex items-center gap-3 rounded-lg border border-border/50 bg-secondary/10 p-3">
              <input
                id="isActive"
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="w-4 h-4 accent-primary"
              />
              <label htmlFor="isActive" className="text-sm">
                <span className="font-medium">Active</span>{" "}
                <span className="text-muted-foreground text-xs">— visible in public /invest directory</span>
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={isSaving}>
              {isSaving && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              {editing ? "Save changes" : "Add partner"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={confirmDelete !== null} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {confirmDelete?.name}?</DialogTitle>
            <DialogDescription>
              This permanently removes the partner from the directory. If you just want to hide it, use the eye icon instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button
              onClick={handleDelete}
              disabled={deleteMut.isPending}
              className="bg-danger hover:bg-danger/90 text-danger-foreground"
            >
              {deleteMut.isPending && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PartnerRow({ partner, onEdit, onToggle, onDelete }: {
  partner: InvestPartner; onEdit: () => void; onToggle: () => void; onDelete: () => void;
}) {
  const initial = partner.name.charAt(0).toUpperCase();
  return (
    <div className={cn(
      "rounded-xl border p-3 sm:p-4 flex items-start gap-3 transition-all",
      partner.isActive
        ? "border-border/50 bg-card/50 backdrop-blur-sm"
        : "border-border/30 bg-card/20 opacity-70",
    )}>
      <GripVertical className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-1 hidden sm:block" />
      {partner.logoUrl ? (
        <div className="w-10 h-10 rounded-lg bg-white border border-border/40 flex items-center justify-center shrink-0 overflow-hidden">
          <img src={partner.logoUrl} alt="" className="w-full h-full object-contain p-0.5"
               onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
        </div>
      ) : (
        <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0 text-primary font-semibold">
          {initial}
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-0.5">
          <div className="text-sm font-semibold truncate">{partner.name}</div>
          <span className="inline-flex items-center text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-secondary/40 border border-border/40 text-muted-foreground">
            {partner.category}
          </span>
          {!partner.isActive && (
            <span className="inline-flex items-center text-[10px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded bg-warning/10 border border-warning/30 text-warning">
              Hidden
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground line-clamp-2 mb-1">{partner.description}</div>
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span>Order: {partner.displayOrder}</span>
          <a
            href={partner.ctaUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="flex items-center gap-1 hover:text-primary transition-colors"
            onClick={(e) => e.stopPropagation()}
          >
            {partner.ctaUrl.replace(/^https?:\/\//, "").split("/")[0]}
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <span>Updated {format(new Date(partner.updatedAt), "MMM d")}</span>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onToggle} title={partner.isActive ? "Hide from users" : "Show to users"}>
          {partner.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onEdit}>
          <Pencil className="w-3.5 h-3.5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-danger hover:text-danger hover:bg-danger/10" onClick={onDelete}>
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

function FormField({ label, hint, required, children }: {
  label: string; hint?: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs uppercase tracking-[0.1em] text-muted-foreground block">
        {label}{required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {children}
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
