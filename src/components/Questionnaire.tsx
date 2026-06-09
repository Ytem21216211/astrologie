import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Sparkles, Check, Download, Loader2 } from "lucide-react";
import { STEPS, type Answers, type Field, type Step } from "@/lib/questions";
import { generateAstralTheme } from "@/lib/astro.functions";
import { toast } from "sonner";

function isFieldFilled(field: Field, value: Answers[string] | undefined) {
  if (field.type === "checkboxes") {
    return Array.isArray(value) && value.some((item) => item.trim().length > 0);
  }

  if (typeof value !== "string") {
    return false;
  }

  if (field.type === "date" || field.type === "time") {
    return value.length > 0;
  }

  return value.trim().length > 0;
}

function getMissingRequiredFields(step: Step, answers: Answers) {
  if (step.id === "birth") {
    const birthFieldIds = new Set(["birthDate", "birthTime", "birthPlace"]);
    return step.fields.filter((field) => birthFieldIds.has(field.id) && !isFieldFilled(field, answers[field.id]));
  }

  return step.fields.filter((field) => field.required && !isFieldFilled(field, answers[field.id]));
}

export function Questionnaire({ tier = "decouverte" }: { tier?: "decouverte" | "approfondie" | "signature" } = {}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ filename: string; base64: string } | null>(null);
  const generate = useServerFn(generateAstralTheme);


  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;
  const progress = ((stepIdx + 1) / STEPS.length) * 100;

  const missingFields = getMissingRequiredFields(step, answers);
  const valid = missingFields.length === 0;

  function setField(id: string, value: string | string[]) {
    setAnswers((a) => ({ ...a, [id]: value }));
  }

  async function onSubmit() {
    setLoading(true);
    try {
      const res = await generate({
        data: {
          answers,
          birth: {
            date: String(answers.birthDate || ""),
            time: String(answers.birthTime || ""),
            place: String(answers.birthPlace || ""),
          },
          identity: {
            firstName: String(answers.firstName || ""),
            lastName: String(answers.lastName || ""),
            email: String(answers.email || ""),
          },
          tier,
        },
      });

      setDone({ filename: res.filename, base64: res.docxBase64 });
      toast.success("Votre thème astral est prêt ✨");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Une erreur est survenue lors de la génération");
    } finally {
      setLoading(false);
    }
  }

  function downloadDoc() {
    if (!done) return;
    const bin = atob(done.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = done.filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (done) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-strong rounded-2xl p-10 md:p-14 text-center shadow-elevated max-w-2xl mx-auto"
      >
        <div className="mx-auto w-16 h-16 rounded-full bg-aurora flex items-center justify-center shadow-glow mb-6">
          <Check className="w-8 h-8 text-primary-foreground" strokeWidth={2.5} />
        </div>
        <h2 className="text-4xl md:text-5xl font-display mb-4">Votre thème est prêt</h2>
        <p className="text-muted-foreground mb-10 text-lg leading-relaxed">
          Une exploration sensible, écrite pour vous. Téléchargez votre document Word et plongez dans votre carte du ciel.
        </p>
        <button
          onClick={downloadDoc}
          className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition-all hover:scale-[1.02]"
        >
          <Download className="w-5 h-5" />
          Télécharger mon thème
        </button>
      </motion.div>
    );
  }

  if (loading) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="glass-strong rounded-2xl p-12 md:p-16 text-center shadow-elevated max-w-2xl mx-auto"
      >
        <div className="relative mx-auto w-24 h-24 mb-8">
          <div className="absolute inset-0 rounded-full bg-aurora opacity-30 animate-ping" />
          <div className="relative w-24 h-24 rounded-full bg-aurora flex items-center justify-center shadow-glow">
            <Sparkles className="w-10 h-10 text-primary-foreground animate-pulse" />
          </div>
        </div>
        <h2 className="text-3xl md:text-4xl font-display mb-4">L'univers s'aligne…</h2>
        <p className="text-muted-foreground text-lg leading-relaxed mb-2">
          Nous calculons votre carte du ciel, puis nous tissons votre analyse, chapitre par chapitre.
        </p>
        <p className="text-sm text-muted-foreground/70">Cela peut prendre 1 à 3 minutes — l'attente en vaut la peine.</p>
        <div className="mt-8 h-1 w-full overflow-hidden rounded-full bg-white/5">
          <div className="h-full w-1/3 bg-aurora animate-shimmer" />
        </div>
      </motion.div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      {/* Progress */}
      <div className="flex items-center justify-between mb-3 px-1 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <span>Étape {stepIdx + 1} / {STEPS.length}</span>
        <span>{Math.round(progress)}%</span>
      </div>
      <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/5 mb-10">
        <motion.div
          className="h-full bg-aurora"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step.id}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -18 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="glass-strong rounded-2xl p-8 md:p-12 shadow-elevated"
        >
          <h2 className="text-3xl md:text-4xl font-display mb-2">{step.title}</h2>
          {step.subtitle && <p className="text-muted-foreground mb-8">{step.subtitle}</p>}

          <div className="space-y-6">
            {step.fields.map((f) => (
              <FieldInput key={f.id} field={f} value={answers[f.id]} onChange={(v) => setField(f.id, v)} />
            ))}
          </div>

          <AnimatePresence initial={false}>
            {!valid && (
              <motion.div
                key="missing"
                initial={{ opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, y: -6, height: 0 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="mt-8 overflow-hidden"
                aria-live="polite"
              >
                <div className="rounded-xl border border-rose/30 bg-rose/10 px-5 py-4">
                  <p className="text-sm font-medium text-rose mb-2">
                    Pour continuer, veuillez compléter {missingFields.length} champ{missingFields.length > 1 ? "s" : ""} :
                  </p>
                  <ul className="space-y-1">
                    {missingFields.map((f) => (
                      <li key={f.id} className="text-sm text-foreground/85 flex items-start gap-2">
                        <span className="text-rose mt-0.5">•</span>
                        <span>{f.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center justify-between gap-3 mt-6 flex-wrap">
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              disabled={stepIdx === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full glass text-foreground/80 hover:text-foreground transition disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-4 h-4" />
              Retour
            </button>

            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => i + 1)}
                disabled={!valid}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition-all hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                Continuer
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!valid || loading}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-aurora text-primary-foreground font-medium shadow-glow hover:shadow-elevated transition-all hover:scale-[1.02] disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                Générer mon thème
              </button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function FieldInput({ field, value, onChange }: { field: Field; value: any; onChange: (v: string | string[]) => void }) {
  const baseClasses =
    "w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/40 transition";

  const handleStringValue = (nextValue: string) => {
    onChange(nextValue);
  };

  return (
    <div>
      <label className="block text-sm font-medium text-foreground/90 mb-2">
        {field.label}
        {field.required && <span className="text-rose ml-1">*</span>}
      </label>
      {field.hint && <p className="text-xs text-muted-foreground mb-2 italic">{field.hint}</p>}

      {field.type === "textarea" ? (
        <textarea
          rows={4}
          value={(value as string) || ""}
          placeholder={field.placeholder}
          onChange={(e) => handleStringValue(e.target.value)}
          onInput={(e) => handleStringValue((e.target as HTMLTextAreaElement).value)}
          className={baseClasses + " resize-none"}
        />
      ) : field.type === "checkboxes" ? (
        <div className="flex flex-wrap gap-2">
          {field.options?.map((opt) => {
            const arr = (value as string[]) || [];
            const active = arr.includes(opt);
            return (
              <button
                type="button"
                key={opt}
                onClick={() => onChange(active ? arr.filter((x) => x !== opt) : [...arr, opt])}
                className={
                  "px-4 py-2 rounded-full text-sm transition border " +
                  (active
                    ? "bg-aurora text-primary-foreground border-transparent shadow-glow"
                    : "bg-white/5 text-foreground/80 border-white/10 hover:bg-white/10")
                }
              >
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <input
          type={field.type}
          value={(value as string) || ""}
          placeholder={field.placeholder}
          onChange={(e) => handleStringValue(e.target.value)}
          onInput={(e) => handleStringValue((e.target as HTMLInputElement).value)}
          className={baseClasses}
        />
      )}
    </div>
  );
}
