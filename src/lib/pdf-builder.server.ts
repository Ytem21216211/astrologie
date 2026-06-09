/**
 * PDF assembly from report_chapters. No Claude calls — pure layout.
 * Server-only: uses pdf-lib which works in Worker runtime.
 */

export type ChapterRow = {
  chapter_index: number;
  chapter_title: string;
  chapter_content: string;
  status: string;
};

export async function buildPdfFromChapters(args: {
  identity: { firstName: string; lastName: string };
  birth: { date: string; time: string; place: string; latitude?: number; longitude?: number };
  chart: any;
  chapters: ChapterRow[];
  tierName: string;
}): Promise<string> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");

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
  drawLines("Theme astral", { font: fontItalic, size: 16, color: muted, align: "center", gapAfter: 6 });
  drawLines(args.tierName, { font: fontItalic, size: 12, color: muted, align: "center", gapAfter: 14 });
  drawLines(`${args.identity.firstName} ${args.identity.lastName}`, {
    font: fontBold, size: 30, color: ink, align: "center", gapAfter: 24,
  });
  drawLines(`Ne(e) le ${args.birth.date} a ${args.birth.time}`, {
    font: fontRegular, size: 12, color: muted, align: "center", gapAfter: 6,
  });
  drawLines(`${args.birth.place}`, { font: fontRegular, size: 12, color: muted, align: "center", gapAfter: 80 });
  drawLines("Zodiaque tropical - Domification Placidus", {
    font: fontItalic, size: 10, color: muted, align: "center",
  });
  newPage();

  // ----- Carte du ciel -----
  drawLines("Carte du ciel - synthese", { font: fontBold, size: 18, color: accent, gapAfter: 10 });
  drawLines("Voici les positions planetaires calculees pour votre instant et lieu de naissance.", {
    font: fontRegular, size: 11, color: ink, gapAfter: 14,
  });

  const colW = contentW / 3;
  const rowH = 18;
  const drawRow = (cells: string[], opts: { header?: boolean } = {}) => {
    if (y - rowH < marginY) newPage();
    const f = opts.header ? fontBold : fontRegular;
    const c = opts.header ? accent : ink;
    if (opts.header) {
      page.drawRectangle({
        x: marginX, y: y - rowH + 2, width: contentW, height: rowH,
        color: rgb(0.937, 0.906, 0.969),
      });
    }
    cells.forEach((cell, i) => {
      page.drawText(sanitize(cell), {
        x: marginX + i * colW + 6, y: y - 13, size: 10, font: f, color: c,
      });
    });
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
    drawRow([`${p.name}${p.retrograde ? " (R)" : ""}`, p.sign ?? "-", String(p.house ?? "-")]);
  }
  newPage();

  // ----- Chapitres -----
  const sorted = [...args.chapters].sort((a, b) => a.chapter_index - b.chapter_index);
  for (const ch of sorted) {
    drawLines(`Chapitre ${ch.chapter_index} - ${ch.chapter_title}`, {
      font: fontBold, size: 17, color: accent, gapBefore: 18, gapAfter: 12,
    });
    const body = ch.chapter_content || "(Contenu indisponible)";
    for (const para of body.split(/\n\s*\n/)) {
      if (para.trim()) {
        drawLines(para.trim(), { font: fontRegular, size: 11, color: ink, lineGap: 5, gapAfter: 8 });
      }
    }
    newPage();
  }

  const bytes = await pdf.save();
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
