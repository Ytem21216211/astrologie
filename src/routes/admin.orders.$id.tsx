import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Toaster, toast } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { ArrowLeft, Loader2, Sparkles, FileText, Check, X, Clock, RefreshCcw, Download } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { diffWords } from "diff";
import { getOrderDetail, editChapterWithAI, regeneratePdf } from "@/lib/pipeline.functions";

export const Route = createFileRoute("/admin/orders/$id")({
  head: () => ({ meta: [{ title: "Commande · Admin" }] }),
  component: OrderDetailPage,
});

type Submission = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  filename: string;
  docx_base64: string;
  pipeline_status: string;
  error_message: string | null;
  tier: string;
  created_at: string;
};
type Chapter = {
  id: string;
  chapter_index: number;
  chapter_title: string;
  chapter_content: string;
  status: string;
  updated_at: string;
};
type HistoryRow = {
  id: string;
  chapter_id: string;
  previous_content: string;
  new_content: string;
  user_instruction: string;
  modified_by: string;
  created_at: string;
};

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-foreground/10 text-foreground/70 border-foreground/20",
  analyzing: "bg-sky-500/20 text-sky-300 border-sky-400/30",
  briefing: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  writing: "bg-violet-500/20 text-violet-300 border-violet-400/30",
  completed: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
  failed: "bg-red-500/20 text-red-300 border-red-400/30",
};

function OrderDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const getDetail = useServerFn(getOrderDetail);
  const editFn = useServerFn(editChapterWithAI);
  const regenFn = useServerFn(regeneratePdf);

  const [loading, setLoading] = useState(true);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [instruction, setInstruction] = useState("");
  const [editing, setEditing] = useState(false);
  const [pendingDiff, setPendingDiff] = useState<{ prev: string; next: string } | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  async function reload() {
    try {
      const res = await getDetail({ data: { id } });
      setSubmission(res.submission as Submission);
      setChapters(res.chapters as Chapter[]);
      setHistory(res.history as HistoryRow[]);
      if (!selectedChapter && res.chapters.length) {
        setSelectedChapter((res.chapters[0] as Chapter).id);
      }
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
        navigate({ to: "/login" });
        return;
      }
      await reload();
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, navigate]);

  const pdfUrl = useMemo(() => {
    if (!submission?.docx_base64) return null;
    try {
      const bin = atob(submission.docx_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/pdf" });
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }, [submission?.docx_base64]);

  const currentChapter = chapters.find((c) => c.id === selectedChapter) ?? null;
  const chapterHistory = history.filter((h) => h.chapter_id === selectedChapter);

  async function applyEdit() {
    if (!currentChapter || !instruction.trim()) return;
    setEditing(true);
    try {
      const res = await editFn({ data: { chapterId: currentChapter.id, instruction: instruction.trim() } });
      setPendingDiff({ prev: res.previousContent, next: res.newContent });
      setInstruction("");
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur édition IA");
    } finally {
      setEditing(false);
    }
  }

  async function doRegenerate() {
    setRegenerating(true);
    const t = toast.loading("Reconstruction du PDF…");
    try {
      await regenFn({ data: { submissionId: id } });
      toast.success("PDF régénéré", { id: t });
      await reload();
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur régénération", { id: t });
    } finally {
      setRegenerating(false);
    }
  }

  if (loading || !submission) {
    return (
      <div className="relative min-h-screen flex items-center justify-center">
        <StarsBackground />
        <Loader2 className="w-8 h-8 animate-spin text-foreground/60" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen">
      <StarsBackground />
      <Toaster theme="dark" position="top-center" />

      <header className="relative px-6 pt-8 pb-4 border-b border-white/5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 flex-wrap">
          <div>
            <Link to="/dashboard" className="inline-flex items-center gap-1 text-xs text-foreground/50 hover:text-foreground mb-2">
              <ArrowLeft className="w-3 h-3" /> Dashboard
            </Link>
            <h1 className="text-2xl md:text-3xl font-display">
              {submission.first_name} {submission.last_name}
            </h1>
            <p className="text-xs text-foreground/50 mt-1">{submission.email} · {submission.tier}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs uppercase tracking-wider px-3 py-1 rounded-full border ${STATUS_BADGE[submission.pipeline_status] ?? STATUS_BADGE.pending}`}>
              {submission.pipeline_status}
            </span>
            <button
              onClick={doRegenerate}
              disabled={regenerating}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-xs hover:text-foreground disabled:opacity-60"
            >
              {regenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCcw className="w-3.5 h-3.5" />}
              Régénérer le PDF
            </button>
            {pdfUrl && (
              <a
                href={pdfUrl}
                download={submission.filename || "theme.pdf"}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-aurora text-primary-foreground text-xs font-medium shadow-glow"
              >
                <Download className="w-3.5 h-3.5" /> .pdf
              </a>
            )}
          </div>
        </div>
        {submission.error_message && (
          <div className="max-w-7xl mx-auto mt-3 text-xs text-red-300 bg-red-500/10 border border-red-400/30 rounded-lg px-3 py-2">
            {submission.error_message}
          </div>
        )}
      </header>

      <main className="relative px-6 pt-6 pb-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6">
          {/* PDF viewer */}
          <div className="glass-strong rounded-2xl overflow-hidden flex flex-col" style={{ minHeight: 720 }}>
            <div className="px-4 py-2 border-b border-white/5 flex items-center gap-2 text-xs text-foreground/60">
              <FileText className="w-3.5 h-3.5" /> Aperçu du document
            </div>
            {pdfUrl ? (
              <iframe src={pdfUrl} title="PDF" className="w-full flex-1 bg-white" />
            ) : (
              <div className="flex-1 flex items-center justify-center text-foreground/50 text-sm">
                Aucun PDF disponible (pipeline en cours ou échoué).
              </div>
            )}
          </div>

          {/* Edition panel */}
          <div className="space-y-4">
            <div className="glass-strong rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-display flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-violet-300" /> Édition par chapitre
              </h2>
              <select
                value={selectedChapter ?? ""}
                onChange={(e) => {
                  setSelectedChapter(e.target.value);
                  setPendingDiff(null);
                }}
                className="w-full bg-background/40 border border-white/10 rounded-lg px-3 py-2 text-sm"
              >
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Chapitre {c.chapter_index} — {c.chapter_title} · {c.status}
                  </option>
                ))}
              </select>

              {currentChapter && (
                <>
                  <Textarea
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder="Que voulez-vous modifier ? Ex : « Rends ce chapitre plus chaleureux » · « Ajoute un paragraphe sur la relation à la mère » · « Raccourcis de 30% »"
                    className="min-h-[110px] text-sm"
                  />
                  <button
                    onClick={applyEdit}
                    disabled={editing || !instruction.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow disabled:opacity-60"
                  >
                    {editing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Modifier avec l'IA
                  </button>
                </>
              )}
            </div>

            {pendingDiff && (
              <div className="glass-strong rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-display">Diff de la modification</h3>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPendingDiff(null)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full glass text-xs"
                    >
                      <Check className="w-3 h-3" /> Garder
                    </button>
                    <button
                      onClick={async () => {
                        // Rollback: re-apply previous content via a fake edit with explicit instruction
                        if (!currentChapter) return;
                        const { error } = await supabase
                          .from("report_chapters")
                          .update({ chapter_content: pendingDiff.prev })
                          .eq("id", currentChapter.id);
                        if (error) toast.error(error.message);
                        else {
                          toast.success("Modification annulée");
                          setPendingDiff(null);
                          await reload();
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full glass text-xs"
                    >
                      <X className="w-3 h-3" /> Annuler
                    </button>
                  </div>
                </div>
                <div className="text-xs leading-relaxed max-h-[260px] overflow-y-auto whitespace-pre-wrap bg-background/40 rounded-lg p-3">
                  {diffWords(pendingDiff.prev, pendingDiff.next).map((part, i) =>
                    part.added ? (
                      <span key={i} className="bg-emerald-500/30 text-emerald-100">{part.value}</span>
                    ) : part.removed ? (
                      <span key={i} className="bg-red-500/30 text-red-100 line-through">{part.value}</span>
                    ) : (
                      <span key={i} className="text-foreground/70">{part.value}</span>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="glass-strong rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-display flex items-center gap-2">
                <Clock className="w-4 h-4" /> Historique du chapitre
              </h3>
              {chapterHistory.length === 0 && (
                <p className="text-xs text-foreground/50">Aucune modification.</p>
              )}
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {chapterHistory.map((h) => (
                  <div key={h.id} className="bg-background/30 rounded-lg p-3 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-foreground/60">{new Date(h.created_at).toLocaleString("fr-FR")}</span>
                      <span className="text-[10px] uppercase tracking-wider text-foreground/40">{h.modified_by}</span>
                    </div>
                    <p className="text-foreground/80 italic">"{h.user_instruction}"</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
