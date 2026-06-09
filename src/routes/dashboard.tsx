import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Toaster, toast } from "sonner";
import { StarsBackground } from "@/components/StarsBackground";
import { Download, LogOut, Loader2, FileText, Mail, MapPin, Calendar, Clock, ChevronDown, ChevronUp, FlaskConical, Copy, ExternalLink } from "lucide-react";
import { generateAstralTheme } from "@/lib/astro.functions";
import { STEPS } from "@/lib/questions";
import { TIERS, TIER_BY_ID, type TierId } from "@/lib/tiers";


const HIDDEN_IDS = new Set(["firstName", "lastName", "email", "instagram", "birthDate", "birthTime", "birthPlace"]);
const QUESTION_FIELDS = STEPS.flatMap((s) => s.fields).filter((f) => !HIDDEN_IDS.has(f.id));
const LABELS: Record<string, string> = Object.fromEntries(
  STEPS.flatMap((s) => s.fields).map((f) => [f.id, f.label])
);

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard · Soumissions" },
      { name: "description", content: "Documents générés par les clients." },
    ],
  }),
  component: DashboardPage,
});

type Submission = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  birth_date: string;
  birth_time: string;
  birth_place: string;
  answers: Record<string, any>;
  filename: string;
  docx_base64: string;
  created_at: string;
  tier?: TierId;
  pipeline_status?: string;
  error_message?: string | null;
};

const TIER_BADGE: Record<TierId, string> = {
  decouverte: "bg-sky-500/15 text-sky-300 border-sky-400/30",
  approfondie: "bg-violet-500/15 text-violet-300 border-violet-400/30",
  signature: "bg-amber-500/15 text-amber-300 border-amber-400/30",
};

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-foreground/10 text-foreground/60 border-foreground/20",
  analyzing: "bg-sky-500/20 text-sky-300 border-sky-400/30",
  briefing: "bg-amber-500/20 text-amber-300 border-amber-400/30",
  writing: "bg-violet-500/20 text-violet-300 border-violet-400/30",
  completed: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
  failed: "bg-red-500/20 text-red-300 border-red-400/30",
};

function copyToClipboard(text: string) {
  try {
    navigator.clipboard.writeText(text);
    toast.success("Lien copié");
  } catch {
    toast.error("Copie impossible");
  }
}

function emailSubmission(s: Submission) {
  const tierLabel = s.tier ? TIER_BY_ID[s.tier].name : "";
  const subject = encodeURIComponent(`Votre thème astral${tierLabel ? ` (${tierLabel})` : ""}`);
  const body = encodeURIComponent(
    `Bonjour ${s.first_name},\n\nVoici votre thème astral personnalisé en pièce jointe.\n\nN'oubliez pas d'attacher le fichier "${s.filename}" téléchargé depuis le dashboard.\n\nBelle lecture ✦`
  );
  window.location.href = `mailto:${s.email}?subject=${subject}&body=${body}`;
}


function DashboardPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [items, setItems] = useState<Submission[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const testingRef = useRef(false);

  async function reloadItems() {
    const { data, error } = await supabase
      .from("submissions")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setItems((data as Submission[]) || []);
  }

  async function runTest() {
    if (testingRef.current) return; // hard guard against double-fire / StrictMode
    testingRef.current = true;
    setTesting(true);
    const t = toast.loading("Génération d'un thème de test en cours…");
    try {
      const stamp = new Date().toISOString().slice(11, 19);
      await generateAstralTheme({
        data: {
          identity: {
            firstName: "Test",
            lastName: stamp,
            email: `test+${Date.now()}@example.com`,
          },
          birth: {
            date: "1990-06-15",
            time: "14:30",
            place: "Paris, France",
          },
          answers: {
            "Comment vous décririez-vous ?": "Curieux, sensible, en quête de sens.",
            "Vos passions": ["Lecture", "Voyage", "Musique"],
            "Un défi actuel": "Trouver l'équilibre entre carrière et vie personnelle.",
            "Ce que vous attendez de ce thème": "Mieux me connaître et clarifier ma direction.",
          },
        },
      });
      toast.success("Thème de test généré ✨", { id: t });
      await reloadItems();
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la génération de test", { id: t });
    } finally {
      setTesting(false);
      testingRef.current = false;
    }
  }

  useEffect(() => {
    let mounted = true;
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
        toast.error("Accès refusé : vous n'êtes pas administrateur.");
        await supabase.auth.signOut();
        navigate({ to: "/login" });
        return;
      }
      if (!mounted) return;
      setAuthorized(true);
      await reloadItems();
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, [navigate]);

  function downloadDoc(s: Submission) {
    try {
      if (!s.docx_base64) {
        toast.error("Fichier vide ou non généré.");
        return;
      }
      const bin = atob(s.docx_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const isPdf = (s.filename || "").toLowerCase().endsWith(".pdf");
      const blob = new Blob([bytes], {
        type: isPdf
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = s.filename || (isPdf ? "theme.pdf" : "theme.docx");
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (e: any) {
      console.error("download error", e);
      toast.error("Téléchargement impossible : " + (e?.message ?? "erreur inconnue"));
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    navigate({ to: "/login" });
  }

  if (loading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center">
        <StarsBackground />
        <Loader2 className="w-8 h-8 animate-spin text-foreground/60" />
      </div>
    );
  }

  if (!authorized) return null;

  return (
    <div className="relative min-h-screen pb-24">
      <StarsBackground />
      <Toaster theme="dark" position="top-center" />

      <header className="relative px-6 pt-10 pb-8 border-b border-white/5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-foreground/50 mb-1">Dashboard</p>
            <h1 className="text-3xl md:text-4xl font-display">Thèmes générés</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {items.length} soumission{items.length > 1 ? "s" : ""}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-sm"
            >
              Questionnaire
            </Link>
            <Link
              to="/admin/prompts"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-sm"
            >
              Prompts
            </Link>
            <button
              onClick={runTest}
              disabled={testing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition text-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
              {testing ? "Génération…" : "Test"}
            </button>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-sm"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </div>
      </header>

      <main className="relative px-6 pt-10">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Liens des 3 formulaires */}
          <section>
            <h2 className="text-xs uppercase tracking-[0.25em] text-foreground/50 mb-4">Formulaires</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TIERS.map((t) => {
                const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${t.path}` : t.path;
                return (
                  <div key={t.id} className="glass-strong rounded-2xl p-5 shadow-elevated flex flex-col">
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <h3 className="text-lg font-display">{t.name}</h3>
                      <span className="text-sm font-medium text-foreground/80">{t.price}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-4 leading-relaxed flex-1">{t.tagline}</p>
                    <p className="text-[11px] font-mono text-foreground/40 truncate mb-3" title={fullUrl}>
                      {fullUrl}
                    </p>
                    <div className="flex gap-2">
                      <Link
                        to={t.path}
                        target="_blank"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-aurora text-primary-foreground text-xs font-medium shadow-glow hover:shadow-elevated transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Ouvrir
                      </Link>
                      <button
                        onClick={() => copyToClipboard(fullUrl)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-xs"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Lien
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Soumissions */}
          <section className="space-y-4">
            <h2 className="text-xs uppercase tracking-[0.25em] text-foreground/50">Soumissions</h2>
            {items.length === 0 && (
              <div className="glass-strong rounded-2xl p-12 text-center text-muted-foreground">
                Aucune soumission pour le moment.
              </div>
            )}

            {items.map((s) => {
              const open = openId === s.id;
              const tierMeta = s.tier ? TIER_BY_ID[s.tier] : null;
              return (
                <div key={s.id} className="glass-strong rounded-2xl p-6 shadow-elevated">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h3 className="text-xl font-display">
                          {s.first_name} {s.last_name}
                        </h3>
                        {tierMeta && (
                          <span className={`text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-full border ${TIER_BADGE[tierMeta.id]}`}>
                            {tierMeta.name} · {tierMeta.price}
                          </span>
                        )}
                        {s.pipeline_status && (
                          <span className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-full border ${STATUS_BADGE[s.pipeline_status] ?? STATUS_BADGE.pending}`}>
                            {s.pipeline_status}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" /> {s.email}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" /> {s.birth_date}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" /> {s.birth_time}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" /> {s.birth_place}
                        </span>
                      </div>
                      <p className="text-xs text-foreground/40 mt-2">
                        {new Date(s.created_at).toLocaleString("fr-FR")}
                      </p>
                    </div>

                    <div className="flex gap-2 flex-wrap">
                      <Link
                        to="/admin/orders/$id"
                        params={{ id: s.id }}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-sm"
                      >
                        <FileText className="w-4 h-4" />
                        Voir le détail
                      </Link>
                      <button
                        onClick={() => setOpenId(open ? null : s.id)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-sm"
                      >
                        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        Réponses
                      </button>
                      <button
                        onClick={() => emailSubmission(s)}
                        title="Ouvre votre client mail avec le destinataire pré-rempli. Pensez à joindre le PDF téléchargé."
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-foreground/80 hover:text-foreground transition text-sm"
                      >
                        <Mail className="w-4 h-4" />
                        Envoyer par mail
                      </button>
                      <button
                        onClick={() => downloadDoc(s)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition text-sm"
                      >
                        <Download className="w-4 h-4" />
                        <FileText className="w-4 h-4" />
                        .pdf
                      </button>
                    </div>
                  </div>


                {open && (
                  <div className="mt-5 pt-5 border-t border-white/10 space-y-3">
                    {QUESTION_FIELDS.map((f) => {
                      const v = (s.answers || {})[f.id] ?? (s.answers || {})[f.label];
                      const isEmpty = v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === "");
                      return (
                        <div key={f.id}>
                          <p className="text-xs uppercase tracking-wider text-foreground/50 mb-1">{f.label}</p>
                          <p className={`text-sm whitespace-pre-wrap ${isEmpty ? "text-foreground/30 italic" : "text-foreground/90"}`}>
                            {isEmpty ? "— pas de réponse —" : Array.isArray(v) ? v.join(", ") : String(v)}
                          </p>
                        </div>
                      );
                    })}
                    {/* Fallback: any extra keys saved that aren't in current STEPS */}
                    {Object.entries(s.answers || {})
                      .filter(([k]) => !LABELS[k] && !HIDDEN_IDS.has(k) && !QUESTION_FIELDS.some((f) => f.label === k))
                      .map(([k, v]) => (
                        <div key={k}>
                          <p className="text-xs uppercase tracking-wider text-foreground/50 mb-1">{k}</p>
                          <p className="text-sm text-foreground/90 whitespace-pre-wrap">
                            {Array.isArray(v) ? v.join(", ") : String(v ?? "")}
                          </p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
          </section>
        </div>
      </main>

    </div>
  );
}
