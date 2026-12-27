import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

const SHEET = [841.89, 595.28]; // A4 landscape, in points
const MARGIN = 10;
const INK = rgb(0.1, 0.1, 0.12);
const LINE = rgb(0.45, 0.47, 0.5);

// The built-in PDF fonts only cover Western letters; anything else is shown as "?"
const plain = (text) => String(text || '').replace(/\s+/g, ' ').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?').trim();

const fit = (text, font, size, width) => {
  let result = plain(text);
  if (font.widthOfTextAtSize(result, size) <= width) return result;
  while (result && font.widthOfTextAtSize(result + '...', size) > width) result = result.slice(0, -1);
  return result + '...';
};

// Diagonal "Specimen" centred on a point
const drawWatermark = (page, font, centerX, centerY, size) => {
  const angle = 52;
  const radians = (angle * Math.PI) / 180;
  const halfWidth = font.widthOfTextAtSize('Specimen', size) / 2;
  const halfHeight = size * 0.35;
  page.drawText('Specimen', {
    x: centerX - halfWidth * Math.cos(radians) + halfHeight * Math.sin(radians),
    y: centerY - halfWidth * Math.sin(radians) - halfHeight * Math.cos(radians),
    size, font, rotate: degrees(angle), color: rgb(0.78, 0.06, 0.18), opacity: 0.2
  });
};

const drawSignOffPage = (pdf, fonts, details) => {
  const page = pdf.addPage(SHEET);
  const [width, height] = SHEET;
  const left = 50;
  const right = width - 50;
  const text = (value, x, y, size = 12, font = fonts.regular) => page.drawText(value, { x, y, size, font, color: INK });
  const rule = (x1, x2, y) => page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: 0.7, color: LINE });

  text('Equipment Qualification Documents - Draft Copy', left, height - 60, 18, fonts.bold);
  text(`Customer: ${fit(details.customerName, fonts.regular, 12, 370)}`, left, height - 84);
  text(`Serial Number: ${fit(details.serialNumber, fonts.regular, 12, 190)}`, 510, height - 84);

  text('Remarks, if any:', left, height - 125, 13, fonts.bold);
  for (let i = 0; i < 7; i++) rule(left, right, height - 155 - i * 27);

  const boxWidth = (right - left - 30) / 2;
  [['Demonstrated', '(Essae Authorised)'], ['Accepted', '(Customer Signature)']].forEach(([title, note], i) => {
    const x = left + i * (boxWidth + 30);
    page.drawRectangle({ x, y: 45, width: boxWidth, height: 190, borderColor: LINE, borderWidth: 0.9 });
    text(title, x + 16, 208, 14, fonts.bold);
    text(note, x + 16, 191, 11);
    ['Signature', 'Name', 'Date'].forEach((label, row) => {
      const y = [130, 95, 65][row];
      text(label, x + 16, y);
      rule(x + 80, x + boxWidth - 16, y - 3);
    });
  });
};

// Joins the given PDFs into one: two pages side by side on each A4 landscape sheet,
// each document starting on a new sheet,
// "Specimen" across every document page, and a clean sign-off sheet at the end.
export async function createDraftPdf(files, details) {
  const pdf = await PDFDocument.create();
  const fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };

  const halfWidth = SHEET[0] / 2;
  for (const bytes of files) {
    const source = await PDFDocument.load(bytes);
    const pages = await pdf.embedPdf(source, source.getPageIndices());
    let sheet;
    pages.forEach((embedded, i) => {
      if (i % 2 === 0) sheet = pdf.addPage(SHEET); // Also puts each document's first page on a new sheet
      // Attached certificates can be turned pages, which an embedded page does not show by itself
      const turn = ((source.getPage(i).getRotation().angle % 360) + 360) % 360;
      const [pageWidth, pageHeight] = turn % 180 ? [embedded.height, embedded.width] : [embedded.width, embedded.height];
      const scale = Math.min((halfWidth - 2 * MARGIN) / pageWidth, (SHEET[1] - 2 * MARGIN) / pageHeight);
      const centerX = halfWidth * (i % 2) + halfWidth / 2;
      const centerY = SHEET[1] / 2;
      const x = centerX - (pageWidth * scale) / 2 + (turn === 180 || turn === 270 ? pageWidth * scale : 0);
      const y = centerY - (pageHeight * scale) / 2 + (turn === 90 || turn === 180 ? pageHeight * scale : 0);
      sheet.drawPage(embedded, { x, y, xScale: scale, yScale: scale, rotate: degrees(-turn) });
      drawWatermark(sheet, fonts.bold, centerX, centerY, 96);
    });
  }

  drawSignOffPage(pdf, fonts, details);
  pdf.setTitle('EQDF Draft Copy - Specimen');
  return pdf.save();
}
