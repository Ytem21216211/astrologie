/**
 * Server functions for the admin pipeline:
 * - listPromptTemplates / savePromptTemplate (versioned CRUD)
 * - getOrderDetail (submission + chapters + history + report inputs)
 * - editChapterWithAI (Claude rewrite of a single chapter)
 * - regeneratePdf (reassemble PDF from current report_chapters)
 *
 * All gated by an admin role check via has_role.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { callClaude, withRetry } from "./pipeline.server";
import { buildPdfFromChapters } from "./pdf-builder.server";


async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (error) throw new Error(`Role check failed: ${error.message}`);
  if (!data) throw new Error("Forbidden: admin role required");
}

// ---------------- Prompt CRUD ----------------

export const listPromptTemplates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("prompt_templates")
      .select("*")
      .order("step_type", { ascending: true })
      .order("offer_level", { ascending: true })
      .order("version", { ascending: false });
    if (error) throw new Error(error.message);
    return { templates: data ?? [] };
  });

const SaveSchema = z.object({
  id: z.string().uuid().optional(),
  step_type: z.string().min(1),
  offer_level: z.enum(["decouverte", "approfondie", "signature", "all"]),
  name: z.string().min(1),
  system_prompt: z.string(),
  user_prompt_template: z.string(),
});

/**
 * Versioning: every save creates a NEW row (version = max+1), marks
 * previous active rows for the same (step_type, offer_level) inactive.
 * Nothing is ever deleted — history is preserved.
 */
export const savePromptTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SaveSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { data: existing, error: vErr } = await supabaseAdmin
      .from("prompt_templates")
      .select("version")
      .eq("step_type", data.step_type as any)
      .eq("offer_level", data.offer_level as any)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (vErr) throw new Error(vErr.message);
    const nextVersion = (existing?.version ?? 0) + 1;

    // Deactivate previous active versions for this (step, level)
    const { error: deactErr } = await supabaseAdmin
      .from("prompt_templates")
      .update({ is_active: false })
      .eq("step_type", data.step_type as any)
      .eq("offer_level", data.offer_level as any)
      .eq("is_active", true);
    if (deactErr) throw new Error(deactErr.message);

    const { data: inserted, error: insErr } = await supabaseAdmin
      .from("prompt_templates")
      .insert({
        step_type: data.step_type as any,
        offer_level: data.offer_level as any,
        name: data.name,
        system_prompt: data.system_prompt,
        user_prompt_template: data.user_prompt_template,
        version: nextVersion,
        is_active: true,
        updated_by: context.userId,
      })
      .select()
      .single();
    if (insErr) throw new Error(insErr.message);

    return { template: inserted };
  });

// ---------------- Order detail ----------------

export const getOrderDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const [sub, chaps, inputs] = await Promise.all([
      supabaseAdmin.from("submissions").select("*").eq("id", data.id).maybeSingle(),
      supabaseAdmin
        .from("report_chapters")
        .select("*")
        .eq("submission_id", data.id)
        .order("chapter_index", { ascending: true }),
      supabaseAdmin
        .from("report_inputs")
        .select("*")
        .eq("submission_id", data.id)
        .maybeSingle(),
    ]);
    if (sub.error) throw new Error(sub.error.message);
    if (!sub.data) throw new Error("Submission not found");
    if (chaps.error) throw new Error(chaps.error.message);

    const chapterIds = (chaps.data ?? []).map((c) => c.id);
    let history: any[] = [];
    if (chapterIds.length) {
      const { data: h, error } = await supabaseAdmin
        .from("chapter_edit_history")
        .select("*")
        .in("chapter_id", chapterIds)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      history = h ?? [];
    }

    return {
      submission: sub.data,
      chapters: chaps.data ?? [],
      reportInputs: inputs.data ?? null,
      history,
    };
  });

// ---------------- AI chapter edit ----------------

const EditSchema = z.object({
  chapterId: z.string().uuid(),
  instruction: z.string().min(3).max(2000),
});

export const editChapterWithAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => EditSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const { data: chapter, error: cErr } = await supabaseAdmin
      .from("report_chapters")
      .select("*")
      .eq("id", data.chapterId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!chapter) throw new Error("Chapter not found");

    const previousContent = chapter.chapter_content ?? "";

    const system =
      "Tu es une astrologue sensible et précise. Tu réécris un chapitre déjà rédigé en suivant strictement les instructions de modification fournies, tout en gardant le ton, la profondeur et la cohérence du reste du document. Réponds UNIQUEMENT par le nouveau texte du chapitre, sans préambule ni titre.";

    const user = `Chapitre actuel (titre : "${chapter.chapter_title}") :

---
${previousContent}
---

Instruction de modification :
${data.instruction}

Réécris la version complète et finale du chapitre en intégrant cette instruction. Garde la même structure narrative et la même longueur approximative, sauf si l'instruction demande explicitement de changer cela.`;

    const newContent = await withRetry(() =>
      callClaude({ system, user, maxTokens: 4096 })
    );

    const { error: uErr } = await supabaseAdmin
      .from("report_chapters")
      .update({
        chapter_content: newContent,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.chapterId);
    if (uErr) throw new Error(uErr.message);

    await supabaseAdmin.from("chapter_edit_history").insert({
      chapter_id: data.chapterId,
      previous_content: previousContent,
      new_content: newContent,
      user_instruction: data.instruction,
      modified_by: "admin",
    });

    return { previousContent, newContent };
  });

// ---------------- PDF regeneration ----------------

export const regeneratePdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ submissionId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);

    const [sub, chaps, inputs] = await Promise.all([
      supabaseAdmin.from("submissions").select("*").eq("id", data.submissionId).maybeSingle(),
      supabaseAdmin
        .from("report_chapters")
        .select("*")
        .eq("submission_id", data.submissionId)
        .order("chapter_index", { ascending: true }),
      supabaseAdmin
        .from("report_inputs")
        .select("*")
        .eq("submission_id", data.submissionId)
        .maybeSingle(),
    ]);
    if (sub.error || !sub.data) throw new Error("Submission not found");
    if (chaps.error) throw new Error(chaps.error.message);

    const briefs = (inputs.data?.chapter_briefs as any) ?? {};
    const chart = briefs?.chart ?? { planets: [], houses: [], angles: [], aspects: [] };

    const tierLabel =
      sub.data.tier === "signature"
        ? "Signature"
        : sub.data.tier === "approfondie"
          ? "Approfondie"
          : "Découverte";

    const docxBase64 = await buildPdfFromChapters({
      identity: { firstName: sub.data.first_name, lastName: sub.data.last_name },
      birth: {
        date: sub.data.birth_date,
        time: sub.data.birth_time,
        place: sub.data.birth_place,
      },
      chart,
      chapters: (chaps.data ?? []) as any,
      tierName: tierLabel,
    });

    const filename = `Theme-Astral-${sub.data.first_name}-${sub.data.last_name}.pdf`;

    const { error: uErr } = await supabaseAdmin
      .from("submissions")
      .update({ docx_base64: docxBase64, filename })
      .eq("id", data.submissionId);
    if (uErr) throw new Error(uErr.message);

    return { ok: true, filename };
  });
