import crypto from "node:crypto";

/**
 * Pure-Node standards-compliant PDF 1.4 generator with multi-page text flow,
 * optional DRAFT diagonal watermark, and per-page footers (agreement/receipt number,
 * Page X of Y, short hash, verification URL). Zero native dependencies.
 */

function escapePdfText(str) {
  return String(str ?? "")
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === "\u20A6") return "NGN ";
      if (ch === "\u2014" || ch === "\u2013") return "-";
      if (ch === "\u2018" || ch === "\u2019") return "'";
      if (ch === "\u201C" || ch === "\u201D") return '"';
      if (ch === "\u2022" || ch === "\u00B7") return "*";
      return " ";
    })
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text, maxChars = 84) {
  const paragraphs = String(text ?? "").split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += " " + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Builds a multi-page PDF document buffer and returns { buffer, sha256, pageCount }.
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} [opts.subtitle]
 * @param {Array<{heading?: string, body: string|string[]}>} opts.sections
 * @param {string} [opts.docNumber]
 * @param {string} [opts.verifyUrl]
 * @param {boolean} [opts.watermarkDraft]
 * @param {string} [opts.footerNote]
 */
export function buildPdfDocument({
  title = "Lodale Document",
  subtitle = "",
  sections = [],
  docNumber = "",
  verifyUrl = "",
  watermarkDraft = false,
  footerNote = "",
}) {
  // Flatten into styled lines: { text, bold, size, gapBefore }
  const styledLines = [];
  styledLines.push({ text: title, bold: true, size: 15, gapBefore: 0 });
  if (subtitle) {
    for (const l of wrapText(subtitle, 84)) {
      styledLines.push({ text: l, bold: false, size: 9.5, gapBefore: 2 });
    }
  }
  styledLines.push({ text: "------------------------------------------------------------------------------------", bold: false, size: 9, gapBefore: 4 });

  for (const sec of sections) {
    if (sec.heading) {
      for (const hl of wrapText(sec.heading, 76)) {
        styledLines.push({ text: hl, bold: true, size: 11, gapBefore: 8 });
      }
    }
    const bodyArr = Array.isArray(sec.body) ? sec.body : [sec.body];
    for (const item of bodyArr) {
      for (const bl of wrapText(item, 88)) {
        styledLines.push({ text: bl, bold: false, size: 9.5, gapBefore: 0 });
      }
    }
  }

  // Deterministic pre-hash of content for short hash printed in footer
  const contentFingerprint = crypto
    .createHash("sha256")
    .update(JSON.stringify({ title, subtitle, sections, docNumber, watermarkDraft }))
    .digest("hex")
    .slice(0, 12);

  // Paginate onto A4 (595 x 842 pt)
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 48;
  const topY = 790;
  const bottomY = 64;

  const pages = [];
  let curPage = [];
  let y = topY;

  for (const line of styledLines) {
    const lineHeight = line.size + 4.5;
    const needed = lineHeight + (line.gapBefore || 0);
    if (y - needed < bottomY && curPage.length > 0) {
      pages.push(curPage);
      curPage = [];
      y = topY;
    }
    y -= line.gapBefore || 0;
    curPage.push({ ...line, y });
    y -= lineHeight;
  }
  if (curPage.length > 0 || pages.length === 0) {
    pages.push(curPage);
  }

  const totalPages = pages.length;

  // Assemble PDF objects
  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Font Helvetica (/F1)
  // Obj 4: Font Helvetica-Bold (/F2)
  // For each page i: Page obj (5 + 2*i), Content stream obj (6 + 2*i)
  const objects = [];
  const pageObjNums = [];
  for (let i = 0; i < totalPages; i++) {
    pageObjNums.push(5 + i * 2);
  }

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`);
  objects.push(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`);

  for (let i = 0; i < totalPages; i++) {
    const pageNum = 5 + i * 2;
    const contentNum = 6 + i * 2;
    const cmds = [];

    // Optional diagonal DRAFT watermark in light gray
    if (watermarkDraft) {
      cmds.push("q");
      cmds.push("0.88 0.88 0.88 rg");
      cmds.push("BT");
      cmds.push("/F2 72 Tf");
      cmds.push("0.707 0.707 -0.707 0.707 185 300 Tm");
      cmds.push("(DRAFT) Tj");
      cmds.push("ET");
      cmds.push("Q");
    }

    // Body text in black
    cmds.push("0 0 0 rg");
    for (const item of pages[i]) {
      if (!item.text) continue;
      cmds.push("BT");
      cmds.push(`${item.bold ? "/F2" : "/F1"} ${item.size} Tf`);
      cmds.push(`${marginX} ${item.y.toFixed(1)} Td`);
      cmds.push(`(${escapePdfText(item.text)}) Tj`);
      cmds.push("ET");
    }

    // Footer line + metadata on every page
    cmds.push("0.4 0.4 0.4 rg");
    const footerLeft = [
      docNumber || "LODALE",
      `Page ${i + 1} of ${totalPages}`,
      `Hash: ${contentFingerprint}`,
    ]
      .filter(Boolean)
      .join("  |  ");
    cmds.push("BT");
    cmds.push("/F1 8 Tf");
    cmds.push(`${marginX} 34 Td`);
    cmds.push(`(${escapePdfText(footerLeft)}) Tj`);
    cmds.push("ET");

    const footerLine2 = [verifyUrl ? `Verify: ${verifyUrl}` : "", footerNote].filter(Boolean).join("  |  ");
    if (footerLine2) {
      cmds.push("BT");
      cmds.push("/F1 7.5 Tf");
      cmds.push(`${marginX} 22 Td`);
      cmds.push(`(${escapePdfText(footerLine2)}) Tj`);
      cmds.push("ET");
    }

    const stream = cmds.join("\n") + "\n";
    const streamBytes = Buffer.byteLength(stream, "utf8");

    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    );
    objects.push(`${contentNum} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${stream}endstream\nendobj\n`);
  }

  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  const buffer = Buffer.from(pdf, "utf8");
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  return { buffer, sha256, pageCount: totalPages, contentFingerprint };
}
