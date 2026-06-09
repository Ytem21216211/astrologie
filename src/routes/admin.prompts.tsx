import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Toaster, toast } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { ArrowLeft, Loader2, Save, History as HistoryIcon } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { listPromptTemplates, savePromptTemplate } from "@/lib/pipeline.functions";

export const Route = createFileRoute("/admin/prompts")({
  head: () => ({ meta: [{ title: "Prompts · Admin" }] }),
  component: PromptsPage,
});

type Template = {
  id: string;
  step_type: string;
  offer_level: "decouverte" | "approfondie" | "signature" | "all";
  name: string;
  system_prompt: string;
  user_prompt_template: string;
  version: number;
  is_active: boolean;
  updated_at: string;
};

const STEP_GROUPS: { key: string; label: string; color: string }[] = [
  { key: "astro_analysis", label: "1 · Analyse astrologique", color: "bg-sky-500/10 border-sky-400/30 text-sky-200" },
  { key: "questionnaire_analysis", label: "2 · Analyse du questionnaire", color: "bg-amber-500/10 border-amber-400/30 text-amber-200" },
  { key: "summary_brief", label: "3 · Sommaire & brief JSON", color: "bg-emerald-500/10 border-emerald-400/30 text-emerald-200" },
  { key: "chapter_1", label: "Chapitre 1", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
  { key: "chapter_2", label: "Chapitre 2", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
  { key: "chapter_3", label: "Chapitre 3", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
  { key: "chapter_4", label: "Chapitre 4", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
  { key: "chapter_5", label: "Chapitre 5", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
  { key: "chapter_6", label: "Chapitre 6", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
  { key: "chapter_7", label: "Chapitre 7", color: "bg-violet-500/10 border-violet-400/30 text-violet-200" },
];

const TIER_LABEL: Record<string, string> = {
  decouverte: "Découverte",
  approfondie: "Approfondie",
  signature: "Signature",
  all: "Tous niveaux",
};

function PromptsPage() {
  const navigate = useNavigate();
  const listFn = useServerFn(listPromptTemplates);
  const saveFn = useServerFn(savePromptTemplate);
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [editing, setEditing] = useState<Template | null>(null);
  const [showHistory, setShowHistory] = useState<{ step: string; level: string } | null>(null);

  async function reload() {
    try {
      const { templates } = await listFn();
      setTemplates(templates as Template[]);
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur de chargement");
    }
  }

  useEffect(() => {
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) {
        navigate({ to: "/login" });
        return;
      }
      const { data: roleRow } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", sess.session.user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!roleRow) {
        toast.error("Accès admin requis");
        navigate({ to: "/login" });
        return;
      }
      await reload();
      setLoading(false);
    })();
  }, [navigate]);

  const activeByKey = useMemo(() => {
    const m: Record<string, Template[]> = {};
    for (const t of templates.filter((t) => t.is_active)) {
      const k = `${t.step_type}:${t.offer_level}`;
      m[k] = m[k] ? [...m[k], t] : [t];
    }
    return m;
  }, [templates]);

  const historyList = showHistory
    ? templates
        .filter((t) => t.step_type === showHistory.step && t.offer_level === showHistory.level)
        .sort((a, b) => b.version - a.version)
    : [];

  if (loading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center">
        <StarsBackground />
        <Loader2 className="w-8 h-8 animate-spin text-foreground/60" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen pb-24">
      <StarsBackground />
      <Toaster theme="dark" position="top-center" />

      <header className="relative px-6 pt-10 pb-8 border-b border-white/5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 flex-wrap">
          <div>
            <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-foreground/50 hover:text-foreground mb-2">
              <ArrowLeft className="w-3 h-3" /> Dashboard
            </Link>
            <p className="text-xs uppercase tracking-[0.25em] text-foreground/50 mb-1">Admin</p>
            <h1 className="text-3xl md:text-4xl font-display">Prompts du pipeline</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {templates.filter((t) => t.is_active).length} prompts actifs · {templates.length} versions au total
            </p>
          </div>
        </div>
      </header>

      <main className="relative px-6 pt-10">
        <div className="max-w-6xl mx-auto space-y-6">
          {STEP_GROUPS.map((group) => (
            <section key={group.key} className="space-y-3">
              <h2 className={`inline-block text-xs uppercase tracking-[0.2em] px-3 py-1 rounded-full border ${group.color}`}>
                {group.label}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {["decouverte", "approfondie", "signature"].map((level) => {
                  const t = activeByKey[`${group.key}:${level}`]?.[0];
                  return (
                    <div key={level} className="glass-strong rounded-xl p-4 shadow-elevated flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs uppercase tracking-wider text-foreground/60">{TIER_LABEL[level]}</span>
                        {t && <span className="text-[10px] font-mono text-foreground/40">v{t.version}</span>}
                      </div>
                      <p className="text-xs text-foreground/70 line-clamp-2 min-h-[2.5rem]">
                        {t?.name ?? <span className="italic text-foreground/40">Aucun prompt actif</span>}
                      </p>
                      <div className="flex gap-2 mt-1">
                        <button
                          onClick={() =>
                            setEditing(
                              t ?? {
                                id: "",
                                step_type: group.key,
                                offer_level: level as any,
                                name: `${group.label} — ${TIER_LABEL[level]}`,
                                system_prompt: "",
                                user_prompt_template: "",
                                version: 0,
                                is_active: true,
                                updated_at: "",
                              }
                            )
                          }
                          className="flex-1 px-3 py-1.5 rounded-full bg-aurora text-primary-foreground text-xs font-medium shadow-glow hover:shadow-elevated transition"
                        >
                          {t ? "Éditer" : "Créer"}
                        </button>
                        <button
                          onClick={() => setShowHistory({ step: group.key, level })}
                          className="px-3 py-1.5 rounded-full glass text-foreground/70 hover:text-foreground text-xs"
                          title="Historique des versions"
                        >
                          <HistoryIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </main>

      {/* Edit drawer */}
      <Drawer open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DrawerContent className="max-h-[92vh]">
          <DrawerHeader>
            <DrawerTitle>
              {editing?.step_type} · {editing && TIER_LABEL[editing.offer_level]} ·{" "}
              {editing?.version ? `v${editing.version} → v${editing.version + 1}` : "nouveau v1"}
            </DrawerTitle>
          </DrawerHeader>
          {editing && (
            <EditForm
              template={editing}
              onSave={async (patch) => {
                const t = toast.loading("Enregistrement…");
                try {
                  await saveFn({
                    data: {
                      step_type: editing.step_type,
                      offer_level: editing.offer_level,
                      name: patch.name,
                      system_prompt: patch.system_prompt,
                      user_prompt_template: patch.user_prompt_template,
                    },
                  });
                  toast.success("Nouvelle version enregistrée", { id: t });
                  setEditing(null);
                  await reload();
                } catch (e: any) {
                  toast.error(e?.message ?? "Erreur", { id: t });
                }
              }}
            />
          )}
        </DrawerContent>
      </Drawer>

      {/* History drawer */}
      <Drawer open={!!showHistory} onOpenChange={(o) => !o && setShowHistory(null)}>
        <DrawerContent className="max-h-[80vh]">
          <DrawerHeader>
            <DrawerTitle>
              Historique — {showHistory?.step} · {showHistory && TIER_LABEL[showHistory.level]}
            </DrawerTitle>
          </DrawerHeader>
          <div className="px-6 pb-6 space-y-2 overflow-y-auto">
            {historyList.length === 0 && <p className="text-sm text-foreground/50">Aucune version.</p>}
            {historyList.map((t) => (
              <div key={t.id} className="glass rounded-lg p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-foreground/60">v{t.version}</span>
                    {t.is_active && (
                      <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-foreground/60 truncate">{t.name}</p>
                  <p className="text-[10px] text-foreground/40">{new Date(t.updated_at).toLocaleString("fr-FR")}</p>
                </div>
                <button
                  onClick={() => {
                    setEditing(t);
                    setShowHistory(null);
                  }}
                  className="px-3 py-1.5 rounded-full glass text-xs hover:text-foreground"
                >
                  Voir / réutiliser
                </button>
              </div>
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function EditForm({
  template,
  onSave,
}: {
  template: Template;
  onSave: (patch: { name: string; system_prompt: string; user_prompt_template: string }) => Promise<void>;
}) {
  const [name, setName] = useState(template.name);
  const [systemPrompt, setSystemPrompt] = useState(template.system_prompt);
  const [userTemplate, setUserTemplate] = useState(template.user_prompt_template);
  const [saving, setSaving] = useState(false);

  const tokenEstimate = Math.ceil((systemPrompt.length + userTemplate.length) / 4);

  return (
    <div className="px-6 pb-6 overflow-y-auto space-y-4">
      <div>
        <label className="text-xs uppercase tracking-wider text-foreground/60 mb-1 block">Nom interne</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="text-xs uppercase tracking-wider text-foreground/60 mb-1 block">System prompt</label>
        <Textarea
          value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)}
          className="min-h-[180px] font-mono text-xs"
        />
      </div>
      <div>
        <label className="text-xs uppercase tracking-wider text-foreground/60 mb-1 block">
          User prompt template — variables : <code>{"{{prenom}}"}</code>, <code>{"{{astro_data}}"}</code>,{" "}
          <code>{"{{questionnaire_answers}}"}</code>, <code>{"{{analyse_astro}}"}</code>,{" "}
          <code>{"{{analyse_questionnaire}}"}</code>, <code>{"{{chapter_brief}}"}</code>,{" "}
          <code>{"{{previous_chapters_summary}}"}</code>, <code>{"{{offer_level}}"}</code>,{" "}
          <code>{"{{target_pages}}"}</code>
        </label>
        <Textarea
          value={userTemplate}
          onChange={(e) => setUserTemplate(e.target.value)}
          className="min-h-[260px] font-mono text-xs"
        />
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-foreground/50">~{tokenEstimate} tokens (estimation)</p>
        <button
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await onSave({ name, system_prompt: systemPrompt, user_prompt_template: userTemplate });
            } finally {
              setSaving(false);
            }
          }}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Enregistrer (nouvelle version)
        </button>
      </div>
    </div>
  );
}
