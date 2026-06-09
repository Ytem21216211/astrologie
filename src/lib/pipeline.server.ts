/**
 * Pipeline server-only helpers (Claude calls, prompt resolution, PDF assembly).
 * MUST NOT be imported from client code — *.server.ts is bundler-blocked client-side.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type Tier = "decouverte" | "approfondie" | "signature";

/** Number of chapters per tier. */
export const TIER_CHAPTERS: Record<Tier, number[]> = {
  decouverte: [1, 2, 3, 4],
  approfondie: [1, 2, 3, 4, 5, 6],
  signature: [1, 2, 3, 4, 5, 6, 7],
};

export const CHAPTER_TITLES: Record<number, string> = {
  1: "Portrait astrologique fondamental",
  2: "Schémas émotionnels & relationnels",
  3: "Mission de vie & expression créatrice",
  4: "Défis karmiques & zones de croissance",
  5: "Cycles actuels & fenêtres d'opportunité",
  6: "Clés concrètes d'alignement & plan d'action",
  7: "Lecture des aspects dominants & architecture du destin",
};

const TIER_TARGET_PAGES: Record<Tier, string> = {
  decouverte: "3-4",
  approfondie: "4-5",
  signature: "5-6",
};

const MAX_TOKENS_BY_STEP: Record<string, number> = {
  astro_analysis: 3500,
  questionnaire_analysis: 2500,
  summary_brief: 4000,
  chapter: 4096,
};

/** Call Claude messages API. */
export async function callClaude(args: {
  system: string;
  user: string;
  maxTokens?: number;
  model?: string;
}): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY manquante");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: args.model ?? "claude-haiku-4-5",
      max_tokens: args.maxTokens ?? 4096,
      system: args.system,
      messages: [{ role: "user", content: args.user }],
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Claude ${res.status}: ${t.slice(0, 500)}`);
  }
  const json = (await res.json()) as any;
  return (json.content ?? []).map((c: any) => c.text ?? "").join("").trim();
}

/** Retry wrapper with exponential backoff. */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: any;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 500 * Math.pow(2, i)));
    }
  }
  throw lastErr;
}

/** Resolve active prompt for (step_type, tier) with fallback to "all". */
export async function resolvePrompt(stepType: string, tier: Tier) {
  const { data, error } = await supabaseAdmin
    .from("prompt_templates")
    .select("id, system_prompt, user_prompt_template")
    .eq("step_type", stepType as any)
    .in("offer_level", [tier, "all"] as any)
    .eq("is_active", true)
    .order("offer_level", { ascending: false }) // tier-specific wins over "all"
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Prompt resolution failed: ${error.message}`);
  if (!data) throw new Error(`No active prompt for step=${stepType} tier=${tier}`);
  return data as { id: string; system_prompt: string; user_prompt_template: string };
}

/** Interpolate {{var}} placeholders. */
export function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
}

/** Format chart as text for Claude consumption. */
export function formatChartData(chart: any): string {
  const planets = chart.planets
    .map((p: any) => `- ${p.name} en ${p.sign} (maison ${p.house}${p.retrograde ? ", rétrograde" : ""})`)
    .join("\n");
  const angles = chart.angles.map((a: any) => `- ${a.name} en ${a.sign}`).join("\n");
  const houses = chart.houses.map((h: any) => `- Maison ${h.house} en ${h.sign}`).join("\n");
  const aspects = chart.aspects
    .slice(0, 30)
    .map((a: any) => `- ${a.a} ${a.type} ${a.b} (orbe ${Number(a.orb).toFixed(1)}°)`)
    .join("\n");
  return `PLANÈTES:\n${planets}\n\nANGLES:\n${angles}\n\nMAISONS:\n${houses}\n\nASPECTS MAJEURS:\n${aspects}`;
}

export function formatAnswers(answers: Record<string, any>): string {
  return Object.entries(answers)
    .filter(([, v]) => v && (Array.isArray(v) ? v.length : String(v).trim()))
    .map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
    .join("\n");
}

/** Build short summary of already-written chapters (title + 2 sentences). */
export function buildPreviousSummary(chapters: { chapter_index: number; chapter_title: string; chapter_content: string }[]): string {
  if (!chapters.length) return "(Aucun chapitre encore rédigé.)";
  return chapters
    .sort((a, b) => a.chapter_index - b.chapter_index)
    .map((c) => {
      const sentences = c.chapter_content
        .split(/(?<=[.!?])\s+/)
        .slice(0, 2)
        .join(" ");
      return `Chapitre ${c.chapter_index} — ${c.chapter_title}: ${sentences}`;
    })
    .join("\n");
}

/**
 * Run the full pipeline for a submission.
 * Chapters are generated in PARALLEL (concession to Worker timeout).
 * Each chapter is persisted immediately. Failures don't block siblings.
 */
export async function runPipeline(args: {
  submissionId: string;
  tier: Tier;
  firstName: string;
  chart: any;
  answers: Record<string, any>;
}): Promise<{ ok: boolean; failedChapters: number[] }> {
  const { submissionId, tier, firstName, chart, answers } = args;
  const astroData = formatChartData(chart);
  const questionnaireAnswers = formatAnswers(answers);
  const targetPages = TIER_TARGET_PAGES[tier];

  // --- Phase 1: 3 preparatory calls (sequential, they depend on each other) ---
  await supabaseAdmin.from("submissions").update({ pipeline_status: "analyzing" }).eq("id", submissionId);

  const astroPrompt = await resolvePrompt("astro_analysis", tier);
  const astroAnalysis = await withRetry(() =>
    callClaude({
      system: astroPrompt.system_prompt,
      user: interpolate(astroPrompt.user_prompt_template, {
        astro_data: astroData,
        prenom: firstName,
        offer_level: tier,
      }),
      maxTokens: MAX_TOKENS_BY_STEP.astro_analysis,
    })
  );

  const qPrompt = await resolvePrompt("questionnaire_analysis", tier);
  const questionnaireAnalysis = await withRetry(() =>
    callClaude({
      system: qPrompt.system_prompt,
      user: interpolate(qPrompt.user_prompt_template, {
        analyse_astro: astroAnalysis,
        questionnaire_answers: questionnaireAnswers,
        prenom: firstName,
        offer_level: tier,
      }),
      maxTokens: MAX_TOKENS_BY_STEP.questionnaire_analysis,
    })
  );

  await supabaseAdmin.from("submissions").update({ pipeline_status: "briefing" }).eq("id", submissionId);

  const briefPrompt = await resolvePrompt("summary_brief", tier);
  const briefRaw = await withRetry(() =>
    callClaude({
      system: briefPrompt.system_prompt,
      user: interpolate(briefPrompt.user_prompt_template, {
        analyse_astro: astroAnalysis,
        analyse_questionnaire: questionnaireAnalysis,
        prenom: firstName,
        offer_level: tier,
      }),
      maxTokens: MAX_TOKENS_BY_STEP.summary_brief,
    })
  );

  // Parse JSON brief (Claude sometimes wraps in ```json)
  let briefJson: { chapters: any[] } = { chapters: [] };
  try {
    const cleaned = briefRaw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    briefJson = JSON.parse(cleaned);
  } catch {
    // Fallback: stub briefs so chapters still generate
    briefJson = {
      chapters: TIER_CHAPTERS[tier].map((i) => ({
        index: i,
        title: CHAPTER_TITLES[i],
        narrative_angle: "Analyse personnalisée de ce chapitre.",
        astro_elements: [],
        questionnaire_elements: [],
        transformational_thread: "",
      })),
    };
  }

  await supabaseAdmin.from("report_inputs").upsert(
    {
      submission_id: submissionId,
      astro_analysis: astroAnalysis,
      questionnaire_analysis: questionnaireAnalysis,
      // Stash the chart alongside the briefs so regeneratePdf can reuse it.
      chapter_briefs: { ...briefJson, chart } as any,
    },
    { onConflict: "submission_id" }
  );

  // --- Phase 2: chapters in PARALLEL ---
  await supabaseAdmin.from("submissions").update({ pipeline_status: "writing" }).eq("id", submissionId);

  const chapterIndices = TIER_CHAPTERS[tier];

  // Pre-seed chapter rows with "generating" status
  await supabaseAdmin.from("report_chapters").upsert(
    chapterIndices.map((i) => ({
      submission_id: submissionId,
      chapter_index: i,
      chapter_title: CHAPTER_TITLES[i],
      status: "generating" as const,
      chapter_brief: (briefJson.chapters.find((c: any) => c.index === i) ?? null) as any,
    })),
    { onConflict: "submission_id,chapter_index" }
  );

  const failedChapters: number[] = [];

  await Promise.all(
    chapterIndices.map(async (idx) => {
      const brief = briefJson.chapters.find((c: any) => c.index === idx) ?? { title: CHAPTER_TITLES[idx] };
      try {
        const tmpl = await resolvePrompt(`chapter_${idx}`, tier);
        const content = await withRetry(() =>
          callClaude({
            system: tmpl.system_prompt,
            user: interpolate(tmpl.user_prompt_template, {
              prenom: firstName,
              chapter_brief: JSON.stringify(brief, null, 2),
              previous_chapters_summary:
                "(Génération parallèle — pas de résumé inter-chapitres dans cette version.)",
              offer_level: tier,
              target_pages: targetPages,
            }),
            maxTokens: MAX_TOKENS_BY_STEP.chapter,
          })
        );
        await supabaseAdmin
          .from("report_chapters")
          .update({
            chapter_content: content,
            prompt_template_id: tmpl.id,
            status: "completed",
            generated_at: new Date().toISOString(),
          })
          .eq("submission_id", submissionId)
          .eq("chapter_index", idx);
      } catch (e: any) {
        failedChapters.push(idx);
        await supabaseAdmin
          .from("report_chapters")
          .update({ status: "failed", chapter_content: `[Erreur génération: ${e?.message ?? "inconnue"}]` })
          .eq("submission_id", submissionId)
          .eq("chapter_index", idx);
      }
    })
  );

  return { ok: failedChapters.length === 0, failedChapters };
}
