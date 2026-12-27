export const ALL_PAGES = { mode: 'all', from: '', to: '' };

// The first and last page to export, or null for the whole document. Throws if the numbers are not usable
export const pageRange = (doc, choice = ALL_PAGES) => {
  if (choice.mode === 'all') return null;
  const from = Number(choice.from);
  const to = choice.mode === 'single' ? from : Number(choice.to);
  if (![from, to].every((page) => Number.isInteger(page) && page >= 1)) {
    throw new Error(choice.mode === 'single' ? `Enter the page number for ${doc}.` : `Enter the from and to pages for ${doc}.`);
  }
  if (from > to) throw new Error(`For ${doc}, the "from" page must not be after the "to" page.`);
  return [from, to];
};

export const pagesName = ([from, to]) => (from === to ? `Page_${from}` : `Pages_${from}-${to}`);

export const extractPages = async (bytes, doc, [from, to]) => {
  const { PDFDocument } = await import('pdf-lib');
  const source = await PDFDocument.load(bytes);
  const count = source.getPageCount();
  if (to > count) throw new Error(`${doc} has ${count} pages. Choose pages from 1 to ${count}.`);
  const pdf = await PDFDocument.create();
  const wanted = Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  for (const page of await pdf.copyPages(source, wanted)) pdf.addPage(page);
  return pdf.save();
};
