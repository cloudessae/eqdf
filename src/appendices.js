// Entries of the Appendices tab and the most characters each can have. Keep in step with APPENDIX_TABLES in Code.gs
const numbered = (count, limits) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
  Object.entries(limits).map(([name, limit]) => [name.replace('#', i + 1), limit])).flat());

export const APPENDIX_LIMITS = {
  recordedBy: 30, cfrName: 34, cfrDesignation: 34,
  ...numbered(5, { 'material#For': 60, 'material#Certificate': 42 }),
  ...numbered(5, { 'conformity#Model': 22, 'conformity#Reference': 58 }),
  ...numbered(3, { 'weight#Class': 22, 'weight#Certificate': 58 }),
  reportReference: 58, approvalReference: 60, approvalEquipment: 38, firmwareReference: 50,
  isoType: 30, isoScope: 40, isoIssued: 10, isoExpires: 10
};

export const EMPTY_APPENDIX = Object.fromEntries(Object.keys(APPENDIX_LIMITS).map((name) => [name, '']));

// Dates are printed as DD-MM-YYYY
export const appendixDetails = (form) => Object.fromEntries(Object.keys(APPENDIX_LIMITS).map((name) =>
  [name, /^iso(Issued|Expires)$/.test(name) ? form[name].split('-').reverse().join('-') : form[name]]));
