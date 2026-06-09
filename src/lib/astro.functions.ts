import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runPipeline } from "./pipeline.server";
import { buildPdfFromChapters } from "./pdf-builder.server";

const InputSchema = z.object({
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  birth: z.object({
    date: z.string(),       // YYYY-MM-DD
    time: z.string(),       // HH:mm
    place: z.string(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    timezoneOffset: z.number().optional(), // hours (e.g. 1 for UTC+1)
  }),
  identity: z.object({
    firstName: z.string(),
    lastName: z.string(),
    email: z.string().email(),
  }),
  tier: z.enum(["decouverte", "approfondie", "signature"]).optional().default("decouverte"),
});

export type Tier = "decouverte" | "approfondie" | "signature";

const TIER_NAME: Record<Tier, string> = {
  decouverte: "Découverte",
  approfondie: "Approfondie",
  signature: "Signature",
};

export const generateAstralTheme = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }) => {
    // 1) Geocode if lat/lon not provided
    let { latitude, longitude, timezoneOffset } = data.birth;
    let countryCode: string | undefined;
    if (latitude === undefined || longitude === undefined) {
      const geo = await geocode(data.birth.place);
      latitude = geo.latitude;
      longitude = geo.longitude;
      countryCode = geo.countryCode;
    }
    if (timezoneOffset === undefined) {
      const tz = resolveTimezoneOffset({
        date: data.birth.date,
        time: data.birth.time,
        latitude: latitude!,
        longitude: longitude!,
        countryCode,
      });
      timezoneOffset = tz.offsetHours;
    }

    // 2) Compute astral chart
    const chart = await computeChart({
      date: data.birth.date,
      time: data.birth.time,
      latitude: latitude!,
      longitude: longitude!,
      timezoneOffset: timezoneOffset!,
    });

    const filename = `Theme-Astral-${data.identity.firstName}-${data.identity.lastName}.pdf`;

    // 3) Create submission row first so the pipeline can attach status & chapters
    const { data: inserted, error: insErr } = await supabaseAdmin
      .from("submissions")
      .insert({
        first_name: data.identity.firstName,
        last_name: data.identity.lastName,
        email: data.identity.email,
        birth_date: data.birth.date,
        birth_time: data.birth.time,
        birth_place: data.birth.place,
        answers: data.answers as any,
        filename,
        docx_base64: "",
        tier: data.tier,
        pipeline_status: "pending",
      })
      .select("id")
      .single();
    if (insErr || !inserted) throw new Error(`Submission insert failed: ${insErr?.message ?? "?"}`);
    const submissionId = inserted.id;

    // 4) Run chapter-by-chapter pipeline (3 prep calls + chapter loop)
    try {
      await runPipeline({
        submissionId,
        tier: data.tier as Tier,
        firstName: data.identity.firstName,
        chart,
        answers: data.answers,
      });
    } catch (e: any) {
      await supabaseAdmin
        .from("submissions")
        .update({ pipeline_status: "failed", error_message: e?.message ?? "Pipeline error" })
        .eq("id", submissionId);
      throw e;
    }

    // 5) Build PDF from persisted chapters
    const { data: chapters, error: chErr } = await supabaseAdmin
      .from("report_chapters")
      .select("chapter_index, chapter_title, chapter_content, status")
      .eq("submission_id", submissionId)
      .order("chapter_index", { ascending: true });
    if (chErr) throw new Error(chErr.message);

    const docxBase64 = await buildPdfFromChapters({
      identity: data.identity,
      birth: { date: data.birth.date, time: data.birth.time, place: data.birth.place, latitude, longitude },
      chart,
      chapters: (chapters ?? []) as any,
      tierName: TIER_NAME[data.tier as Tier],
    });

    // 6) Finalize submission
    await supabaseAdmin
      .from("submissions")
      .update({ docx_base64: docxBase64, pipeline_status: "completed", error_message: null })
      .eq("id", submissionId);

    return JSON.parse(
      JSON.stringify({ docxBase64, filename, submissionId })
    ) as { docxBase64: string; filename: string; submissionId: string };
  });



// ----------------- Helpers -----------------

// Major countries → IANA timezone (single-zone). Multi-zone countries fall back to longitude.
const COUNTRY_TZ: Record<string, string> = {
  fr: "Europe/Paris", be: "Europe/Brussels", lu: "Europe/Luxembourg", ch: "Europe/Zurich",
  mc: "Europe/Monaco", it: "Europe/Rome", es: "Europe/Madrid", pt: "Europe/Lisbon",
  de: "Europe/Berlin", at: "Europe/Vienna", nl: "Europe/Amsterdam", dk: "Europe/Copenhagen",
  se: "Europe/Stockholm", no: "Europe/Oslo", fi: "Europe/Helsinki", ie: "Europe/Dublin",
  gb: "Europe/London", is: "Atlantic/Reykjavik", pl: "Europe/Warsaw", cz: "Europe/Prague",
  sk: "Europe/Bratislava", hu: "Europe/Budapest", ro: "Europe/Bucharest", bg: "Europe/Sofia",
  gr: "Europe/Athens", tr: "Europe/Istanbul", hr: "Europe/Zagreb", si: "Europe/Ljubljana",
  rs: "Europe/Belgrade", ba: "Europe/Sarajevo", al: "Europe/Tirane", mk: "Europe/Skopje",
  ee: "Europe/Tallinn", lv: "Europe/Riga", lt: "Europe/Vilnius", ua: "Europe/Kyiv",
  by: "Europe/Minsk", md: "Europe/Chisinau", ma: "Africa/Casablanca", dz: "Africa/Algiers",
  tn: "Africa/Tunis", ly: "Africa/Tripoli", eg: "Africa/Cairo", sn: "Africa/Dakar",
  ci: "Africa/Abidjan", ml: "Africa/Bamako", bf: "Africa/Ouagadougou", ne: "Africa/Niamey",
  cm: "Africa/Douala", ga: "Africa/Libreville", cg: "Africa/Brazzaville", cd: "Africa/Kinshasa",
  rw: "Africa/Kigali", bi: "Africa/Bujumbura", ke: "Africa/Nairobi", tz: "Africa/Dar_es_Salaam",
  ug: "Africa/Kampala", et: "Africa/Addis_Ababa", za: "Africa/Johannesburg", ng: "Africa/Lagos",
  gh: "Africa/Accra", mg: "Indian/Antananarivo", mu: "Indian/Mauritius", re: "Indian/Reunion",
  jp: "Asia/Tokyo", kr: "Asia/Seoul", tw: "Asia/Taipei", hk: "Asia/Hong_Kong",
  sg: "Asia/Singapore", my: "Asia/Kuala_Lumpur", th: "Asia/Bangkok", vn: "Asia/Ho_Chi_Minh",
  ph: "Asia/Manila", id: "Asia/Jakarta", in: "Asia/Kolkata", pk: "Asia/Karachi",
  bd: "Asia/Dhaka", lk: "Asia/Colombo", np: "Asia/Kathmandu", ir: "Asia/Tehran",
  iq: "Asia/Baghdad", sa: "Asia/Riyadh", ae: "Asia/Dubai", il: "Asia/Jerusalem",
  jo: "Asia/Amman", lb: "Asia/Beirut", sy: "Asia/Damascus", qa: "Asia/Qatar",
  kw: "Asia/Kuwait", om: "Asia/Muscat", ye: "Asia/Aden", af: "Asia/Kabul",
  nz: "Pacific/Auckland", pf: "Pacific/Tahiti", nc: "Pacific/Noumea", mx: "America/Mexico_City",
  cu: "America/Havana", do: "America/Santo_Domingo", ht: "America/Port-au-Prince",
  pr: "America/Puerto_Rico", jm: "America/Jamaica", co: "America/Bogota", ve: "America/Caracas",
  pe: "America/Lima", ec: "America/Guayaquil", bo: "America/La_Paz", py: "America/Asuncion",
  uy: "America/Montevideo", gt: "America/Guatemala", hn: "America/Tegucigalpa",
  sv: "America/El_Salvador", ni: "America/Managua", cr: "America/Costa_Rica", pa: "America/Panama",
};

// Multi-zone countries: rough longitude-based picker
function pickMultiZone(cc: string, lon: number): string | null {
  if (cc === "us") {
    if (lon < -130) return "America/Anchorage";
    if (lon < -114) return "America/Los_Angeles";
    if (lon < -100) return "America/Denver";
    if (lon < -85) return "America/Chicago";
    return "America/New_York";
  }
  if (cc === "ca") {
    if (lon < -120) return "America/Vancouver";
    if (lon < -100) return "America/Edmonton";
    if (lon < -80) return "America/Toronto";
    return "America/Halifax";
  }
  if (cc === "ru") {
    if (lon < 45) return "Europe/Moscow";
    if (lon < 75) return "Asia/Yekaterinburg";
    if (lon < 105) return "Asia/Krasnoyarsk";
    if (lon < 135) return "Asia/Irkutsk";
    return "Asia/Vladivostok";
  }
  if (cc === "cn") return "Asia/Shanghai";
  if (cc === "au") {
    if (lon < 125) return "Australia/Perth";
    if (lon < 140) return "Australia/Adelaide";
    return "Australia/Sydney";
  }
  if (cc === "br") {
    if (lon < -55) return "America/Manaus";
    return "America/Sao_Paulo";
  }
  if (cc === "ar") return "America/Argentina/Buenos_Aires";
  if (cc === "cl") return "America/Santiago";
  return null;
}

// Compute UTC offset (in hours, with DST) for an IANA timezone at a given date/time
function offsetForZone(isoLocal: string, tz: string): number | null {
  try {
    // Build a UTC date that has the same "wall clock" as isoLocal, then read what that UTC instant
    // looks like in the target zone — the difference is the offset.
    const asUtc = new Date(isoLocal + "Z").getTime();
    const dtf = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    });
    const parts = dtf.formatToParts(new Date(asUtc));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
    const y = +get("year"), mo = +get("month"), d = +get("day");
    const h = +get("hour") % 24, mi = +get("minute"), s = +get("second");
    const asTz = Date.UTC(y, mo - 1, d, h, mi, s);
    return (asTz - asUtc) / 3600000;
  } catch {
    return null;
  }
}

async function geocode(place: string): Promise<{
  latitude: number; longitude: number; timezoneOffset: number; countryCode?: string; tz?: string;
}> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(place)}`;
  const res = await fetch(url, { headers: { "User-Agent": "AstralTheme/1.0" } });
  if (!res.ok) throw new Error(`Géocodage impossible pour ${place}`);
  const arr = (await res.json()) as Array<{ lat: string; lon: string; address?: { country_code?: string } }>;
  if (!arr.length) throw new Error(`Lieu introuvable: ${place}`);
  const latitude = parseFloat(arr[0].lat);
  const longitude = parseFloat(arr[0].lon);
  const cc = arr[0].address?.country_code?.toLowerCase();
  return { latitude, longitude, timezoneOffset: Math.round(longitude / 15), countryCode: cc };
}

function resolveTimezoneOffset(opts: {
  date: string; time: string; latitude: number; longitude: number; countryCode?: string;
}): { offsetHours: number; tz: string | null } {
  const cc = opts.countryCode;
  let tz: string | null = null;
  if (cc) tz = COUNTRY_TZ[cc] || pickMultiZone(cc, opts.longitude);
  if (tz) {
    const off = offsetForZone(`${opts.date}T${opts.time}:00`, tz);
    if (off !== null) return { offsetHours: off, tz };
  }
  // Fallback: longitude-based estimate
  return { offsetHours: Math.round(opts.longitude / 15), tz: null };
}

// Sign label translations (English → French)
const SIGN_FR: Record<string, string> = {
  Aries: "Bélier", Taurus: "Taureau", Gemini: "Gémeaux", Cancer: "Cancer",
  Leo: "Lion", Virgo: "Vierge", Libra: "Balance", Scorpio: "Scorpion",
  Sagittarius: "Sagittaire", Capricorn: "Capricorne", Aquarius: "Verseau", Pisces: "Poissons",
};
const PLANET_FR: Record<string, string> = {
  Sun: "Soleil", Moon: "Lune", Mercury: "Mercure", Venus: "Vénus", Mars: "Mars",
  Jupiter: "Jupiter", Saturn: "Saturne", Uranus: "Uranus", Neptune: "Neptune", Pluto: "Pluton",
  Chiron: "Chiron", "North Node": "Nœud Nord", "South Node": "Nœud Sud",
};
const ANGLE_FR: Record<string, string> = {
  ascendant: "Ascendant", midheaven: "Milieu du Ciel", descendant: "Descendant", imumCoeli: "Fond du Ciel",
};
const fr = (m: Record<string, string>, k?: string) => (k ? (m[k] ?? k) : "—");

async function computeChart(opts: {
  date: string; time: string; latitude: number; longitude: number; timezoneOffset: number;
}) {
  const mod: any = await import("circular-natal-horoscope-js/dist/index.js");
  const lib: any = mod.default ?? mod;
  const Origin = lib.Origin;
  const Horoscope = lib.Horoscope;
  if (typeof Origin !== "function" || typeof Horoscope !== "function") {
    throw new Error("Bibliothèque astrale indisponible (Origin/Horoscope)");
  }

  // The library treats hour/minute as local at lat/lon and converts to UT using longitude/15.
  // To get the *real* UT we want, we shift the input clock by (lonOffset - realOffset).
  const [year, month, day] = opts.date.split("-").map(Number);
  const [hour, minute] = opts.time.split(":").map(Number);
  const lonOffset = opts.longitude / 15;
  const shiftHours = lonOffset - opts.timezoneOffset;
  const baseMs = Date.UTC(year, month - 1, day, hour, minute) + shiftHours * 3600000;
  const adj = new Date(baseMs);

  const origin = new Origin({
    year: adj.getUTCFullYear(),
    month: adj.getUTCMonth(),
    date: adj.getUTCDate(),
    hour: adj.getUTCHours(),
    minute: adj.getUTCMinutes(),
    latitude: opts.latitude,
    longitude: opts.longitude,
  });

  const h = new Horoscope({
    origin,
    houseSystem: "placidus",
    zodiac: "tropical",
    aspectPoints: ["bodies", "points", "angles"],
    aspectWithPoints: ["bodies", "points", "angles"],
    aspectTypes: ["major"],
    customOrbs: {},
    language: "en",
  });

  const planets = (h.CelestialBodies?.all ?? []).map((p: any) => ({
    name: fr(PLANET_FR, p.label),
    sign: fr(SIGN_FR, p.Sign?.label),
    degree: p.ChartPosition?.Ecliptic?.DecimalDegrees,
    house: p.House?.id,
    retrograde: p.isRetrograde,
  }));

  const houses = (h.Houses ?? []).map((house: any, i: number) => ({
    house: i + 1,
    sign: fr(SIGN_FR, house.Sign?.label),
    degree: house.ChartPosition?.StartPosition?.Ecliptic?.DecimalDegrees,
  }));

  const angles = ["ascendant", "midheaven", "descendant", "imumCoeli"]
    .map((k) => {
      const a = (h as any)[k.charAt(0).toUpperCase() + k.slice(1)] || (h.Angles as any)?.[k];
      return a ? { name: fr(ANGLE_FR, k), sign: fr(SIGN_FR, a.Sign?.label), degree: a.ChartPosition?.Ecliptic?.DecimalDegrees } : null;
    })
    .filter(Boolean);

  const aspects = (h.Aspects?.all ?? []).map((a: any) => ({
    a: fr(PLANET_FR, a.point1Label) || a.point1Label,
    b: fr(PLANET_FR, a.point2Label) || a.point2Label,
    type: a.aspectKey,
    orb: a.orb,
  }));

  return { planets, houses, angles, aspects };
}

async function generateText(args: any): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY manquante");

  const tier: Tier = (args.tier as Tier) || "decouverte";

  // Tier-specific tone & depth instruction layered on top of the same questions/data.
  const TIER_PROMPT: Record<Tier, string> = {
    decouverte: `OFFRE : "Découverte" (140 €) — une belle analyse introspective.
Ton : sensible, chaleureux, accessible. Profondeur : pose les bases, donne une vue d'ensemble vivante de la carte du ciel et de ses thèmes principaux. Reste contemplatif et inspirant, sans aller dans le plan d'action.`,
    approfondie: `OFFRE : "Approfondie" (197 €) — analyse approfondie + clés concrètes pour vous aligner et débloquer.
Ton : sensible mais plus engagé, plus précis. Profondeur : creuse les nuances, croise plusieurs configurations entre elles, et termine chaque grand axe par 2 à 3 clés concrètes et actionnables ("voici ce que tu peux observer, ajuster, expérimenter") pour aider la personne à s'aligner et lever ses blocages.`,
    signature: `OFFRE : "Signature" (333 €) — lecture ultra précise des schémas et aspects dominants + plan clair et concret pour transformer.
Ton : haut de gamme, chirurgical, lucide et incarné. Profondeur maximale. Identifie explicitement les schémas dominants, les aspects clés, les tensions structurantes. Pour chaque grand thème, propose un véritable plan de transformation : étapes claires, leviers, rituels ou pratiques, indicateurs de progression. C'est une lecture "signature", la plus haute qualité d'analyse.`,
  };

  const sections = [
    { id: "intro", title: "Introduction & invitation au voyage", words: 600 },
    { id: "soleil", title: "Le Soleil — votre essence", words: 800 },
    { id: "lune", title: "La Lune — votre monde intérieur", words: 800 },
    { id: "ascendant", title: "L'Ascendant — votre porte sur le monde", words: 700 },
    { id: "mercure", title: "Mercure — votre pensée et communication", words: 600 },
    { id: "venus", title: "Vénus — amour, plaisir et valeurs", words: 700 },
    { id: "mars", title: "Mars — désir, action et énergie vitale", words: 600 },
    { id: "jupiter", title: "Jupiter — votre expansion et confiance", words: 600 },
    { id: "saturne", title: "Saturne — vos défis structurants", words: 600 },
    { id: "transpersonnels", title: "Uranus, Neptune, Pluton — votre génération et au-delà", words: 700 },
    { id: "maisons", title: "Vos maisons clés — les terrains de votre vie", words: 900 },
    { id: "aspects", title: "Aspects majeurs — la trame intérieure", words: 800 },
    { id: "personnalite", title: "Votre personnalité, vos forces, vos zones de croissance", words: 800 },
    { id: "amour", title: "Amour et relations", words: 700 },
    { id: "carriere", title: "Carrière, mission et accomplissement", words: 700 },
    { id: "spiritualite", title: "Spiritualité, intuition et mission de vie", words: 600 },
    { id: "transitions", title: "Cycles, transitions et schémas à transformer", words: 700 },
    { id: "conclusion", title: "Conclusion — votre chemin de lumière", words: 500 },
  ];

  const out: string[] = [];

  const baseContext = `
Tu es une astrologue sensible, narrative, introspective. Tu rédiges en français, à la deuxième personne du singulier (tu).
Style : profond, poétique mais clair, jamais cliché. Pas de jargon non expliqué. Pas de listes à puces.

${TIER_PROMPT[tier]}

Personne : ${args.identity.firstName} ${args.identity.lastName}.
Naissance : ${args.birth.date} à ${args.birth.time}, ${args.birth.place} (lat ${args.birth.latitude?.toFixed(2)}, lon ${args.birth.longitude?.toFixed(2)}).


Données astrologiques (zodiaque tropical, maisons Placidus) :
PLANÈTES :
${args.chart.planets.map((p: any) => `- ${p.name} en ${p.sign} (maison ${p.house}${p.retrograde ? ", rétrograde" : ""})`).join("\n")}

ANGLES :
${args.chart.angles.map((a: any) => `- ${a.name} en ${a.sign}`).join("\n")}

MAISONS :
${args.chart.houses.map((h: any) => `- Maison ${h.house} en ${h.sign}`).join("\n")}

ASPECTS MAJEURS :
${args.chart.aspects.slice(0, 30).map((a: any) => `- ${a.a} ${a.type} ${a.b} (orbe ${Number(a.orb).toFixed(1)}°)`).join("\n")}

QUESTIONNAIRE CLIENT :
${Object.entries(args.answers)
  .filter(([, v]) => v && (Array.isArray(v) ? v.length : String(v).trim()))
  .map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
  .join("\n")}
`;

  async function generateSection(s: { title: string; words: number }) {
    const prompt = `${baseContext}

Rédige UNIQUEMENT la section "${s.title}".
Longueur cible : environ ${s.words} mots. Texte fluide, paragraphes (pas de titres ni de listes).
Croise systématiquement les données astrologiques avec ce que la personne a partagé dans le questionnaire, sans recopier ses mots.
Commence directement par le contenu, sans répéter le titre.`;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey!,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: Math.min(4096, Math.round(s.words * 3)),
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Anthropic erreur ${res.status}: ${errText}`);
    }
    const json = (await res.json()) as any;
    const content = (json.content ?? []).map((c: any) => c.text ?? "").join("").trim();
    return `§§${s.title}§§\n${content}`;
  }

  // Full parallel execution to fit within Worker timeout (~100s).
  const results = await Promise.all(sections.map(generateSection));
  out.push(...results);

  return out.join("\n\n");
}

async function buildPdf(args: any): Promise<string> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");

  // Replace characters not supported by WinAnsi (StandardFonts)
  const sanitize = (s: string) =>
    String(s ?? "")
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/[\u201C\u201D\u2033]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\u2026/g, "...")
      .replace(/\u00A0/g, " ")
      .replace(/\u2192/g, "->")
      .replace(/\u2022/g, "-")
      .replace(/\u2728|\u2727|\u2726|\u2605|\u2606|\u2734|\u272F|\u2736/g, "*")
      .replace(/\u211E/g, "(R)")
      .replace(/[^\x00-\xFF]/g, "");

  const pdf = await PDFDocument.create();
  pdf.setTitle(sanitize(`Theme astral de ${args.identity.firstName} ${args.identity.lastName}`));
  pdf.setCreator("Theme Astral");

  const fontRegular = await pdf.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const fontItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);

  const accent = rgb(0.482, 0.357, 0.651);
  const ink = rgb(0.102, 0.106, 0.227);
  const muted = rgb(0.333, 0.341, 0.427);

  // A4 in points (pdf-lib default)
  const pageW = 595.28;
  const pageH = 841.89;
  const marginX = 56;
  const marginY = 64;
  const contentW = pageW - marginX * 2;

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - marginY;

  const newPage = () => {
    page = pdf.addPage([pageW, pageH]);
    y = pageH - marginY;
  };

  const wrap = (text: string, font: any, size: number, maxW: number): string[] => {
    const lines: string[] = [];
    for (const rawLine of text.split("\n")) {
      const words = rawLine.split(/\s+/);
      let line = "";
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(test, size) > maxW && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      }
      lines.push(line);
    }
    return lines;
  };

  const drawLines = (
    text: string,
    opts: { font?: any; size?: number; color?: any; lineGap?: number; align?: "left" | "center"; gapBefore?: number; gapAfter?: number } = {}
  ) => {
    const font = opts.font ?? fontRegular;
    const size = opts.size ?? 11;
    const color = opts.color ?? ink;
    const lineGap = opts.lineGap ?? 4;
    const lineH = size + lineGap;
    if (opts.gapBefore) y -= opts.gapBefore;
    const lines = wrap(sanitize(text), font, size, contentW);
    for (const line of lines) {
      if (y - lineH < marginY) newPage();
      const w = font.widthOfTextAtSize(line, size);
      const x = opts.align === "center" ? (pageW - w) / 2 : marginX;
      page.drawText(line, { x, y: y - size, size, font, color });
      y -= lineH;
    }
    if (opts.gapAfter) y -= opts.gapAfter;
  };

  // ----- Cover page -----
  y = pageH - 200;
  drawLines("*", { font: fontBold, size: 36, color: accent, align: "center", gapAfter: 18 });
  drawLines("Theme astral", { font: fontItalic, size: 16, color: muted, align: "center", gapAfter: 14 });
  drawLines(`${args.identity.firstName} ${args.identity.lastName}`, {
    font: fontBold,
    size: 30,
    color: ink,
    align: "center",
    gapAfter: 24,
  });
  drawLines(`Ne(e) le ${args.birth.date} a ${args.birth.time}`, {
    font: fontRegular,
    size: 12,
    color: muted,
    align: "center",
    gapAfter: 6,
  });
  drawLines(`${args.birth.place}`, { font: fontRegular, size: 12, color: muted, align: "center", gapAfter: 80 });
  drawLines("Zodiaque tropical - Domification Placidus", {
    font: fontItalic,
    size: 10,
    color: muted,
    align: "center",
  });
  newPage();

  // ----- Carte du ciel -----
  drawLines("Carte du ciel - synthese", { font: fontBold, size: 18, color: accent, gapAfter: 10 });
  drawLines("Voici les positions planetaires calculees pour votre instant et lieu de naissance.", {
    font: fontRegular,
    size: 11,
    color: ink,
    gapAfter: 14,
  });

  // Simple "table" rows
  const colW = contentW / 3;
  const rowH = 18;
  const drawRow = (cells: string[], opts: { header?: boolean } = {}) => {
    if (y - rowH < marginY) newPage();
    const f = opts.header ? fontBold : fontRegular;
    const c = opts.header ? accent : ink;
    if (opts.header) {
      page.drawRectangle({
        x: marginX,
        y: y - rowH + 2,
        width: contentW,
        height: rowH,
        color: rgb(0.937, 0.906, 0.969),
      });
    }
    cells.forEach((cell, i) => {
      page.drawText(sanitize(cell), {
        x: marginX + i * colW + 6,
        y: y - 13,
        size: 10,
        font: f,
        color: c,
      });
    });
    // bottom border
    page.drawLine({
      start: { x: marginX, y: y - rowH + 2 },
      end: { x: marginX + contentW, y: y - rowH + 2 },
      thickness: 0.5,
      color: rgb(0.867, 0.839, 0.941),
    });
    y -= rowH;
  };

  drawRow(["Planete", "Signe", "Maison"], { header: true });
  for (const p of args.chart.planets) {
    drawRow([
      `${p.name}${p.retrograde ? " (R)" : ""}`,
      p.sign ?? "-",
      String(p.house ?? "-"),
    ]);
  }
  newPage();

  // ----- Body sections -----
  const sections = String(args.content).split(/§§(.+?)§§/g).filter(Boolean);
  for (let i = 0; i < sections.length; i += 2) {
    const heading = sections[i].trim();
    const body = (sections[i + 1] || "").trim();
    drawLines(heading, { font: fontBold, size: 15, color: accent, gapBefore: 14, gapAfter: 8 });
    for (const para of body.split(/\n\s*\n/)) {
      if (para.trim()) {
        drawLines(para.trim(), { font: fontRegular, size: 11, color: ink, lineGap: 5, gapAfter: 8 });
      }
    }
  }

  const bytes = await pdf.save();
  // Convert to base64 (Worker-safe)
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
