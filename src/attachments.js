// Files attached to the certificate rows of the Appendices tab.
// Keep the places and limits in step with ATTACHMENT_PLACES in Code.gs
const PLACES = {
  material: '4. Material of Construction Certificates', conformity: '5. Declaration of Conformance',
  report: '8. Factory Calibration Test Report', weight: '9. Reference Weight Certificates',
  approval: '10. Legal Metrology Model Approval', firmware: '11. Firmware Update', iso: '12. ISO Certificate'
};
const MAX_FILE = 5 * 1024 * 1024;
const MAX_TOTAL = 10 * 1024 * 1024;
const PDF_TYPE = 'application/pdf';
const A4 = [595.28, 841.89];

const placeOf = (slot) => slot.replace(/\d+$/, '');
const placeLabel = (slot) => PLACES[placeOf(slot)] + (/\d$/.test(slot) ? `, row ${slot.match(/\d+$/)[0]}` : '');

// In the order of the document, whatever order they were chosen in
export const sortedAttachments = (attachments) => {
  const order = Object.keys(PLACES);
  return Object.entries(attachments).map(([slot, file]) => ({ slot, file }))
    .sort((a, b) => order.indexOf(placeOf(a.slot)) - order.indexOf(placeOf(b.slot)) || a.slot.localeCompare(b.slot));
};

// Photos are made smaller and turned upright, so that they load and send quickly
const imageToJpeg = async (file) => {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 2000 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  return new Uint8Array(await blob.arrayBuffer());
};

// Checks a chosen file and gets it ready; throws an Error with a message for the user
export const prepareAttachment = async (file, others) => {
  const isPdf = file.type === PDF_TYPE || /\.pdf$/i.test(file.name);
  if (!isPdf && !/^image\//.test(file.type)) throw new Error('Choose a PDF, JPG or PNG file.');
  let bytes;
  if (isPdf) {
    if (file.size > MAX_FILE) throw new Error('This file is larger than 5 MB. Choose a smaller one.');
    bytes = new Uint8Array(await file.arrayBuffer());
    const { PDFDocument } = await import('pdf-lib');
    let isEncrypted = false;
    try { (await PDFDocument.load(bytes)).getPageCount(); } // A damaged file can load but fails here
    catch (err) {
      isEncrypted = /encrypted/i.test(err.message);
      if (!isEncrypted) throw new Error('This PDF could not be read. It may be damaged.', { cause: err });
    }
    if (isEncrypted) throw new Error('This PDF is protected. Attach an unprotected copy or a photo of it.');
  } else {
    try { bytes = await imageToJpeg(file); }
    catch (err) { throw new Error('This picture could not be read. Choose a JPG, PNG or PDF file.', { cause: err }); }
    if (bytes.length > MAX_FILE) throw new Error('This picture is too large. Choose a smaller one.');
  }
  const total = others.reduce((sum, other) => sum + other.bytes.length, bytes.length);
  if (total > MAX_TOTAL) throw new Error('All attachments together can have at most 10 MB.');
  return { name: isPdf ? file.name : file.name.replace(/\.[^.]*$/, '') + '.jpg', type: isPdf ? PDF_TYPE : 'image/jpeg', bytes };
};

export const toBase64 = (bytes) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([bytes]));
});

// The Appendices PDF, then a list of the attachments, then the attachments themselves
export const addAttachments = async (documentBytes, attachments) => {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.load(documentBytes);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const list = pdf.addPage(A4);
  // The built-in PDF fonts only cover Western letters; anything else is shown as "?"
  const write = (text, x, y, font = regular, size = 10, width = 500) => {
    let line = text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
    if (font.widthOfTextAtSize(line, size) > width) {
      while (font.widthOfTextAtSize(line + '...', size) > width) line = line.slice(0, -1);
      line += '...';
    }
    list.drawText(line, { x, y, size, font, color: rgb(0, 0, 0) });
  };
  const rule = (y) => list.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.6, color: rgb(0.6, 0.6, 0.6) });

  write('ATTACHMENTS', 40, 780, bold, 14);
  write('Certificates and documents attached to the Appendices.', 40, 762);
  write('SECTION', 40, 730, bold); write('FILE NAME', 285, 730, bold); write('PAGE', 520, 730, bold);
  rule(722);

  let y = 704;
  for (const { slot, file } of attachments) {
    write(placeLabel(slot), 40, y, regular, 10, 235);
    write(file.name, 285, y, regular, 10, 225);
    write(String(pdf.getPageCount() + 1), 520, y);
    rule(y - 9);
    y -= 27;
    if (file.type === PDF_TYPE) {
      const source = await PDFDocument.load(file.bytes);
      for (const page of await pdf.copyPages(source, source.getPageIndices())) pdf.addPage(page);
    } else {
      const picture = await pdf.embedJpg(file.bytes);
      const page = pdf.addPage(picture.width > picture.height ? [A4[1], A4[0]] : A4);
      const { width, height } = picture.scaleToFit(page.getWidth() - 50, page.getHeight() - 50);
      page.drawImage(picture, { x: (page.getWidth() - width) / 2, y: (page.getHeight() - height) / 2, width, height });
    }
  }
  return pdf.save();
};
