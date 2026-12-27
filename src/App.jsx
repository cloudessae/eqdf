import { Fragment, Suspense, lazy, useLayoutEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import AccountMenu from './AccountMenu';
import AppendicesFields from './AppendicesFields';
import InvoiceLookup from './InvoiceLookup';
import PageChoice from './PageChoice';
import PasswordPage from './PasswordPage';
import UsersPage from './UsersPage';
import { focusRing, card, inputStyle, labelStyle, primaryButton, secondaryButton, checkboxStyle, Logo, Field, SelectField, TextAreaField, Section } from './ui';
import { appendixDetails, EMPTY_APPENDIX } from './appendices';
import { useInstall } from './install';
import { addAttachments, sortedAttachments, toBase64 } from './attachments';
import { ALL_PAGES, extractPages, pageRange, pagesName } from './pages';
import { savedTheme } from './themes';

// Loaded when Help is opened. If that fails, the entries on the form must not be lost.
const HelpPage = lazy(() => import('./HelpPage').catch(() => ({ default: HelpUnavailable })));
const HelpUnavailable = ({ onBack }) => (
  <main className="max-w-md mx-auto px-4 py-6 md:py-10">
    <Section title="Help could not be loaded" note="Check your internet connection. If it still does not open, reload the page after you have downloaded your documents.">
      <button type="button" onClick={onBack} className={primaryButton}>Back</button>
    </Section>
  </main>
);

const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwklIql4P0YU24uXOPMQnpSCxwCARCR_eZ-ZfM5OOzhWfcUpjS32gwOmcjkyiV4-cY6GQ/exec'; // <-- Update this!

const base64ToBytes = (base64) => {
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

// Build a standards-compliant ZIP using the uncompressed "store" method.
const createZip = (files) => {
  const encoder = new TextEncoder();
  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (bytes) => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  };
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const write16 = (view, pos, value) => view.setUint16(pos, value, true);
  const write32 = (view, pos, value) => view.setUint32(pos, value, true);

  for (const file of files) {
    const name = encoder.encode(file.name);
    const checksum = crc32(file.bytes);
    const local = new Uint8Array(30 + name.length);
    const localView = new DataView(local.buffer);
    write32(localView, 0, 0x04034b50); write16(localView, 4, 20); write16(localView, 6, 0x0800);
    write16(localView, 8, 0); write32(localView, 14, checksum); write32(localView, 18, file.bytes.length);
    write32(localView, 22, file.bytes.length); write16(localView, 26, name.length); local.set(name, 30);
    localParts.push(local, file.bytes);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    write32(centralView, 0, 0x02014b50); write16(centralView, 4, 20); write16(centralView, 6, 20);
    write16(centralView, 8, 0x0800); write16(centralView, 10, 0); write32(centralView, 16, checksum);
    write32(centralView, 20, file.bytes.length); write32(centralView, 24, file.bytes.length);
    write16(centralView, 28, name.length); write32(centralView, 42, offset); central.set(name, 46);
    centralParts.push(central);
    offset += local.length + file.bytes.length;
  }

  const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50); write16(endView, 8, files.length); write16(endView, 10, files.length);
  write32(endView, 12, centralSize); write32(endView, 16, offset);
  const result = new Uint8Array(offset + centralSize + end.length);
  let position = 0;
  for (const part of [...localParts, ...centralParts, end]) { result.set(part, position); position += part.length; }
  return result;
};

// Which roles may use each login option. Keep in step with LOGIN_ROLES in Code.gs
const LOGIN_ROLES = { BU: ['Branch'], MFG: ['QA', 'Production'], HO: ['Engineering', 'CSC'] };

// Draft copy for BU and HO logins, in this order. Keep in step with DRAFT_DOCS in Code.gs
const DRAFT_DOCS = ['Introduction', 'DQ', 'IQ', 'OQ', 'PQ', 'Appendices'];

const DOC_NAMES = {
  DQ: 'Design Qualification', IQ: 'Installation Qualification', OQ: 'Operational Qualification',
  PQ: 'Performance Qualification', Introduction: 'Introduction section', Appendices: 'Supporting appendices'
};

const ThemeButton = ({ isDark, onClick }) => (
  <button type="button" onClick={onClick} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'} className={`p-2.5 rounded-lg border border-line bg-surface text-ink hover:bg-subtle transition-colors ${focusRing}`}>
    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
      {isDark
        ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
        : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
    </svg>
  </button>
);

// Approval names that can differ between documents, e.g. "OQpreparedByName"
const APPROVAL_DOCS = ['OQ', 'PQ'];
const APPROVERS = [['Prepared By', 'preparedBy', 'Essae'], ['Reviewed By', 'reviewedBy', 'Customer'], ['Approved By', 'approvedBy', 'Customer']];

const TAB_NOTES = {
  DQ: 'Extra details for the Design Qualification.',
  IQ: 'Extra details for the Installation Qualification.'
};

const EMPTY_FORM = {
  invoiceNumber: '', fgcode: '', accessory: '', serialNumber: '', equipmentId: '', additionalRequirement: '', status: '',
  poNumber: '', quotationNumber: '', preparedByName: '', preparedByDesignation: '',
  customerName: '', mailID: '', mobile: '', landline: '', customerAddress: '', customerCity: '', customerDistrict: '', customerState: '', customerPin: '',
  reviewedByName: '', reviewedByDesignation: '', approvedByName: '', approvedByDesignation: '',
  installMailID: '', installMobile: '', installLandline: '', installDepartment: '', installAddress: '', installCity: '', installDistrict: '', installState: '', installPin: '',
  temperature: '', humidity: '',
  equipmentType: '', equipmentModel: '', firmwareVersion: '',
  accessory1Manufacturer: '', accessory1Model: '', accessory1Description: '', accessory1Serial: '', accessory1Firmware: '',
  accessory2Manufacturer: '', accessory2Model: '', accessory2Description: '', accessory2Serial: '', accessory2Firmware: '',
  sopTitle: '', sopReference: '', comments: '', ...EMPTY_APPENDIX,
  ...Object.fromEntries(APPROVAL_DOCS.flatMap((doc) => APPROVERS.flatMap(([, person]) => [[`${doc}${person}Name`, ''], [`${doc}${person}Designation`, '']])))
};

// Details sent together after the fixed ones; the names match EXTRA_FIELDS in Code.gs
const EXTRA_FIELDS = [
  'poNumber', 'quotationNumber', 'preparedByName', 'preparedByDesignation', 'reviewedByName', 'reviewedByDesignation',
  'approvedByName', 'approvedByDesignation', 'temperature', 'humidity', 'equipmentType', 'equipmentModel', 'firmwareVersion',
  'accessory1Manufacturer', 'accessory1Model', 'accessory1Description', 'accessory1Serial', 'accessory1Firmware',
  'accessory2Manufacturer', 'accessory2Model', 'accessory2Description', 'accessory2Serial', 'accessory2Firmware',
  'sopTitle', 'sopReference', 'comments'
];

const EQUIPMENT_TYPES = ['Electronic Weighing Scale', 'Electronic Weighing Balance', 'Analytical Balance', 'Semi Micro Balance', 'Crane Scale'];
const EQUIPMENT_MODELS = ['AX', 'DX', 'DS', 'DF', 'DC', 'JX', 'SI', 'DP', 'AJ', 'HT', 'LF', 'MX'].map((name) => `${name} Series`);
const ACCESSORY_DETAILS = [['Manufacturer', 'Manufacturer'], ['Model', 'Model'], ['Description', 'Description'], ['Serial Number', 'Serial'], ['Firmware Number', 'Firmware']];

// Installation details that "Same as customer details" copies, and where each comes from
const SAME_AS_CUSTOMER = {
  installAddress: 'customerAddress', installCity: 'customerCity', installDistrict: 'customerDistrict', installState: 'customerState', installPin: 'customerPin',
  installLandline: 'landline', installMobile: 'mobile', installMailID: 'mailID'
};
const copyCustomerDetails = (form) => ({ ...form, ...Object.fromEntries(Object.entries(SAME_AS_CUSTOMER).map(([to, from]) => [to, form[from]])) });

// A person entered in the document's own tab replaces the one from Review and Approval, name and designation together
const approvalsFor = (docType, form) => Object.fromEntries((APPROVAL_DOCS.includes(docType) ? APPROVERS : []).flatMap(([, person]) => {
  const own = [form[`${docType}${person}Name`], form[`${docType}${person}Designation`]];
  return own.some((text) => text.trim()) ? [[`${person}Name`, own[0]], [`${person}Designation`, own[1]]] : [];
}));

export default function App() {
  const install = useInstall();
  const [view, setView] = useState('login'); 
  const [currentUser, setCurrentUser] = useState('');
  const [userRole, setUserRole] = useState('');
  const [rights, setRights] = useState(null); // From the Users tab in the sheet; without it the role decides
  const [theme, setTheme] = useState(savedTheme);
  
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [messageArea, setMessageArea] = useState('documents'); // Which form section shows the message
  const [showPassword, setShowPassword] = useState(false);
  const [loginType, setLoginType] = useState('BU');
  const [loginMethod, setLoginMethod] = useState('otp'); // 'otp' | 'password'
  
  // NEW: State for multi-document selection
  const [selectedDocs, setSelectedDocs] = useState([]);

  const [sessionToken, setSessionToken] = useState('');
  const [ownPassword, setOwnPassword] = useState({ allowed: false, exists: false }); // Allowed only after an OTP login
  const [helpReturn, setHelpReturn] = useState('form'); // Screen to go back to from Help
  const [passwordReturn, setPasswordReturn] = useState('form'); // Screen to go back to from the password screen
  const [emailDocs, setEmailDocs] = useState({ names: [], fileIds: [] });
  const [email, setEmail] = useState({ to: '', subject: '', message: '' });
  const [emailStep, setEmailStep] = useState('edit'); // 'edit' | 'confirm' | 'sent'

  const [credentials, setCredentials] = useState({ email: '', password: '', otp: '' });
  const [sameDetails, setSameDetails] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [attachments, setAttachments] = useState({}); // Files of the Appendices tab, by place
  const [pageChoices, setPageChoices] = useState({}); // HO only: which pages of each document to export
  const [tab, setTab] = useState('Customer Data');

  const handleCredsChange = (e) => setCredentials({ ...credentials, [e.target.name]: e.target.value });
  const handleFormChange = (e) => {
    const newForm = { ...formData, [e.target.name]: e.target.value };
    setFormData(sameDetails ? copyCustomerDetails(newForm) : newForm);
  };

  // Replaces the product details with those of the invoice, so nothing stays from another machine
  const fillFromInvoice = (machine) => setFormData((prev) => ({
    ...prev, fgcode: machine.fgcode, serialNumber: machine.machineNumber,
    accessory: [machine.accessory1, machine.accessory2].filter(Boolean).join(', '),
    customerName: machine.customerName || prev.customerName
  }));

  const toggleSameDetails = (e) => {
    const isChecked = e.target.checked;
    setSameDetails(isChecked);
    setFormData(prev => isChecked
      ? copyCustomerDetails(prev)
      : { ...prev, ...Object.fromEntries(Object.keys(SAME_AS_CUSTOMER).map(name => [name, ''])) });
  };

  const sendRequest = async (payload) => {
    const res = await fetch(SCRIPT_URL, { 
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    const textData = await res.text();
    let data;
    try { data = JSON.parse(textData); }
    catch { throw new Error("Server configuration error. Verify Google Apps Script permissions."); }
    if (data.authError) {
      const sessionError = new Error(data.message);
      sessionError.sessionExpired = true;
      throw sessionError;
    }
    return data;
  };

  // Back to login, keeping what was typed in the form
  const handleSessionExpired = (text) => {
    setSessionToken(''); setSelectedDocs([]);
    setCredentials({ email: '', password: '', otp: '' });
    setView('login'); setMessage({ type: 'error', text }); window.scrollTo(0, 0);
  };

  const completeLogin = (data) => {
    if (!LOGIN_ROLES[loginType].includes(data.role)) {
      const correctType = Object.keys(LOGIN_ROLES).find((type) => LOGIN_ROLES[type].includes(data.role));
      if (data.token) sendRequest({ action: 'logout', token: data.token }).catch(() => {});
      setCredentials({ ...credentials, otp: '' }); setView('login');
      setMessage({ type: 'error', text: correctType ? `This account must use ${correctType} Login.` : 'This account cannot use this login.' });
      return;
    }
    // After an expired session only the same user gets back what was typed
    if (data.user !== currentUser) { setFormData(EMPTY_FORM); setAttachments({}); setPageChoices({}); setSameDetails(false); setTab('Customer Data'); }
    setCurrentUser(data.user); setUserRole(data.role); setRights(data.rights || null); setSessionToken(data.token || ''); setMessage({ type: '', text: '' });
    setOwnPassword({ allowed: !!data.canSetPassword, exists: !!data.hasOwnPassword });
    // Offer it once per device; after that it stays available in the account menu
    const offerPassword = data.canSetPassword && !data.hasOwnPassword && !localStorage.getItem(`eqdf-password-offered-${data.user}`);
    if (offerPassword) localStorage.setItem(`eqdf-password-offered-${data.user}`, '1');
    setPasswordReturn('form'); setView(offerPassword ? 'password' : 'form'); window.scrollTo(0, 0);
  };

  const runLogin = async (loadingText, payload, onSuccess) => {
    setIsLoading(true); setMessage({ type: 'loading', text: loadingText });
    try {
      const data = await sendRequest({ ...payload, email: credentials.email.trim(), loginType });
      if (data.success) onSuccess(data);
      else setMessage({ type: 'error', text: data.message || data.error });
    } catch (err) { setMessage({ type: 'error', text: 'Connection Error: ' + err.message }); }
    finally { setIsLoading(false); }
  };

  const requestOTP = () => {
    if (!credentials.email.trim()) return setMessage({ type: 'error', text: 'Please enter your mail ID.' });
    return runLogin('Sending OTP...', { action: 'requestMailOtp' }, () => {
      setCredentials((prev) => ({ ...prev, otp: '' })); setView('otp');
      setMessage({ type: 'success', text: 'OTP sent. Please check your email.' });
    });
  };

  const verifyOTP = () => {
    if (!credentials.otp.trim()) return setMessage({ type: 'error', text: 'Enter the 6-digit OTP.' });
    return runLogin('Verifying OTP...', { action: 'verifyMailOtp', otp: credentials.otp.trim() }, completeLogin);
  };

  const loginWithPassword = () => {
    if (!credentials.email.trim() || !credentials.password) return setMessage({ type: 'error', text: 'Please enter your mail ID and password.' });
    return runLogin('Logging in...', { action: 'passwordLogin', pass: credentials.password }, completeLogin);
  };

  const submitLogin = (e) => {
    e.preventDefault();
    if (view === 'otp') return verifyOTP();
    return loginMethod === 'password' ? loginWithPassword() : requestOTP();
  };

  const switchLogin = (method) => {
    setLoginMethod(method); setView('login'); setShowPassword(false);
    setCredentials({ ...credentials, password: '', otp: '' }); setMessage({ type: '', text: '' });
  };

  // --- NEW: Sequential Document Generator & Native Saver ---
  const isFgCodeValid = () => {
    if (/^[a-zA-Z0-9-]{8,18}$/.test(formData.fgcode)) return true;
    setTab('Customer Data'); setMessageArea('fgcode'); window.scrollTo(0, 0);
    setMessage({ type: 'error', text: 'Check the FG Code. It must be 8 to 18 characters, without spaces.' });
    return false;
  };

  const documentArgs = (docType) => {
    const joinAddress = (...parts) => parts.filter(Boolean).join(', ');
    return [
      docType, currentUser, formData.fgcode, formData.accessory, formData.serialNumber, formData.equipmentId,
      formData.customerName || 'Customer', joinAddress(formData.customerAddress, formData.customerCity, formData.customerDistrict, formData.customerState, formData.customerPin),
      formData.landline, formData.mobile, formData.mailID,
      joinAddress(formData.installDepartment, formData.installAddress, formData.installCity, formData.installDistrict, formData.installState, formData.installPin),
      formData.installLandline, formData.installMobile, formData.installMailID, formData.additionalRequirement, formData.status,
      { ...Object.fromEntries(EXTRA_FIELDS.map((name) => [name, formData[name]])), ...approvalsFor(docType, formData), ...(docType === 'Appendices' ? appendixDetails(formData) : {}) }
    ];
  };

  const safeCustomerName = () => (formData.customerName || 'Customer').replace(/[\\/:*?"<>|]/g, '_');

  const saveToDevice = async (name, bytes, type) => {
    if (Capacitor.isNativePlatform()) {
      const data = await toBase64(bytes);
      // Android can refuse the Documents folder, for example for a file of the same name from an earlier install
      const savedFile = await Filesystem.writeFile({ path: name, data, directory: Directory.Documents })
        .catch(() => Filesystem.writeFile({ path: name, data, directory: Directory.Cache }));
      try { await Share.share({ title: name, url: savedFile.uri }); }
      catch (err) { if (!/cancel/i.test(err.message)) throw err; } // Closing the share screen is not an error
      return;
    }
    const url = window.URL.createObjectURL(new Blob([bytes], { type }));
    const link = document.createElement('a');
    link.href = url; link.download = name;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  // BU and HO only: every document in one "Specimen" PDF
  const handleDownloadDraft = async () => {
    setMessageArea('draft');
    if (!isFgCodeValid()) return;
    setIsLoading(true);
    try {
      const files = [];
      for (const [i, docType] of DRAFT_DOCS.entries()) {
        setMessage({ type: 'loading', text: `Preparing ${docType} (${i + 1} of ${DRAFT_DOCS.length})...` });
        const data = await sendRequest({ action: 'draftDocument', token: sessionToken, args: documentArgs(docType) });
        if (!data.success) throw new Error(data.error || data.message);
        const bytes = base64ToBytes(data.base64);
        const attached = docType === 'Appendices' ? sortedAttachments(attachments) : [];
        files.push(attached.length ? await addAttachments(bytes, attached) : bytes);
      }
      setMessage({ type: 'loading', text: 'Creating the draft copy...' });
      const { createDraftPdf } = await import('./draftPdf');
      const bytes = await createDraftPdf(files, { customerName: formData.customerName, serialNumber: formData.serialNumber });
      await saveToDevice(`${safeCustomerName()}_Draft_Specimen.pdf`, bytes, 'application/pdf');
      setMessage({ type: 'success', text: 'Draft copy downloaded.' });
    } catch (err) {
      if (err.sessionExpired) handleSessionExpired(err.message);
      else setMessage({ type: 'error', text: 'Draft copy could not be created: ' + err.message });
    } finally { setIsLoading(false); }
  };

  // Saves every attached file, then the Appendices PDF with all of them behind it
  const saveWithAttachments = async (data, attached) => {
    const attachmentIds = [];
    for (const [i, { slot, file }] of attached.entries()) {
      setMessage({ type: 'loading', text: `Saving attachment ${i + 1} of ${attached.length}...` });
      const saved = await sendRequest({ action: 'uploadAttachment', token: sessionToken, slot, name: file.name, type: file.type, base64: await toBase64(file.bytes) });
      if (!saved.success) throw new Error(saved.message || saved.error);
      attachmentIds.push(saved.id);
    }
    setMessage({ type: 'loading', text: 'Adding the attachments to the Appendices...' });
    const bytes = await addAttachments(base64ToBytes(data.base64), attached);
    const finished = await sendRequest({
      action: 'finishAppendices', token: sessionToken, fileId: data.fileId, attachmentIds, base64: await toBase64(bytes),
      customerName: formData.customerName, fgcode: formData.fgcode, serialNumber: formData.serialNumber, equipmentId: formData.equipmentId
    });
    if (!finished.success) throw new Error(finished.message || finished.error);
    return { bytes, fileId: finished.fileId };
  };

  const changeAttachment = (slot, file) => setAttachments((current) => {
    const next = { ...current };
    if (file) next[slot] = file; else delete next[slot];
    return next;
  });

  const handleDownloadSelected = async () => {
    setMessageArea('documents');
    if (selectedDocs.length === 0) {
      setMessage({ type: 'error', text: 'Please select at least one document.' });
      return;
    }

    if (!isFgCodeValid()) return;

    let ranges; // By document; null means all pages
    try { ranges = Object.fromEntries(selectedDocs.map((doc) => [doc, LOGIN_ROLES.HO.includes(userRole) ? pageRange(doc, pageChoices[doc]) : null])); }
    catch (err) { return setMessage({ type: 'error', text: err.message }); }

    setIsLoading(true);
    const generatedFiles = [];
    const fileIds = [];

    try {
      for (let i = 0; i < selectedDocs.length; i++) {
        const docType = selectedDocs[i];
        setMessage({ type: 'loading', text: `Generating ${docType} (${i + 1} of ${selectedDocs.length})...` });

        const data = await sendRequest({ action: 'saveFormDataApp', token: sessionToken, args: documentArgs(docType) });

        if (data.error) throw new Error(data.error);

        const attached = docType === 'Appendices' ? sortedAttachments(attachments) : [];
        const finished = attached.length ? await saveWithAttachments(data, attached) : { bytes: base64ToBytes(data.base64), fileId: data.fileId };
        const range = ranges[docType];
        if (range) {
          finished.bytes = await extractPages(finished.bytes, docType, range);
          // Emailing sends the server's copy, so it needs one with just these pages
          if (finished.fileId) {
            const saved = await sendRequest({ action: 'savePages', token: sessionToken, fileId: finished.fileId, pages: pagesName(range), base64: await toBase64(finished.bytes) });
            if (!saved.success) throw new Error(saved.message || saved.error);
            finished.fileId = saved.fileId;
          }
        }
        generatedFiles.push({ name: `${safeCustomerName()}_${docType}_${range ? pagesName(range) : 'Form'}.pdf`, bytes: finished.bytes });
        fileIds.push(finished.fileId);
      }

      const isMultiple = generatedFiles.length > 1;
      const outputName = isMultiple
        ? `${safeCustomerName()}_Documents.zip`
        : generatedFiles[0].name;
      const outputBytes = isMultiple ? createZip(generatedFiles) : generatedFiles[0].bytes;
      await saveToDevice(outputName, outputBytes, isMultiple ? 'application/zip' : 'application/pdf');

      // Emailing needs the server's copy of every document
      setEmailDocs({ names: [...selectedDocs], fileIds: fileIds.every(Boolean) ? fileIds : [] });
      setEmail({
        to: formData.mailID.trim(),
        subject: `Essae ${selectedDocs.join(', ')} documents - ${formData.customerName || 'Customer'}`,
        message: `Dear ${formData.customerName || 'Customer'},\n\nPlease find attached the following documents: ${selectedDocs.join(', ')}.\n\nRegards,\nEssae-Teraoka`
      });
      setEmailStep('edit'); setMessage({ type: '', text: '' });
      setView('success'); 
      window.scrollTo(0, 0);
    } catch (err) { 
      if (err.sessionExpired) handleSessionExpired(err.message);
      else setMessage({ type: 'error', text: 'System Error: ' + err.message }); 
    } finally { 
      setIsLoading(false); 
    }
  };

  const reviewEmail = () => {
    const recipients = email.to.split(/[,;]/).map((a) => a.trim()).filter(Boolean);
    if (recipients.length === 0) return setMessage({ type: 'error', text: 'Enter at least one email address.' });
    if (recipients.length > 5) return setMessage({ type: 'error', text: 'You can send to at most 5 addresses at once.' });
    const invalid = recipients.find((a) => !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(a));
    if (invalid) return setMessage({ type: 'error', text: `Invalid email address: ${invalid}` });
    setEmail({ ...email, to: recipients.join(', ') });
    setMessage({ type: '', text: '' }); setEmailStep('confirm');
  };

  const sendEmail = async () => {
    setIsLoading(true); setMessage({ type: 'loading', text: 'Sending email...' });
    try {
      const data = await sendRequest({ action: 'emailDocuments', token: sessionToken, ...email, fileIds: emailDocs.fileIds });
      if (data.success) { setEmailStep('sent'); setMessage({ type: 'success', text: data.message }); }
      else { setEmailStep('edit'); setMessage({ type: 'error', text: data.message || data.error }); }
    } catch (err) {
      if (err.sessionExpired) handleSessionExpired(err.message);
      else { setEmailStep('edit'); setMessage({ type: 'error', text: 'The connection failed, so the email may or may not have been sent: ' + err.message }); }
    } finally { setIsLoading(false); }
  };

  const resetApp = () => {
    if (sessionToken) sendRequest({ action: 'logout', token: sessionToken }).catch(() => {});
    setSessionToken(''); setEmailDocs({ names: [], fileIds: [] }); setEmailStep('edit');
    setCredentials({ email: '', password: '', otp: '' });
    setFormData(EMPTY_FORM); setAttachments({}); setPageChoices({}); setTab('Customer Data');
    setSameDetails(false); setSelectedDocs([]); setMessage({ type: '', text: '' });
    setView('login'); setUserRole(''); setRights(null); window.scrollTo(0, 0);
  };

  // Identify which documents are available to the current user
  const getAvailableDocs = () => {
    if (rights) return ['DQ', 'IQ', 'OQ', 'PQ', 'Introduction', 'Appendices'].filter((doc) => rights.docs.includes(doc));
    let docs = [];
    if (['Branch', 'Engineering', 'CSC'].includes(userRole)) docs.push('DQ', 'IQ');
    if (['QA', 'Production', 'Engineering', 'CSC'].includes(userRole)) docs.push('OQ', 'PQ', 'Introduction', 'Appendices');
    return docs;
  };
  
  const toggleDocSelection = (doc) => {
    setSelectedDocs(prev => prev.includes(doc) ? prev.filter(d => d !== doc) : [...prev, doc]);
  };

  const renderMessage = () => {
    if (!message.text) return null;
    const colors = { error: 'text-bad', loading: 'text-busy', success: 'text-ok' };
    return <p role={message.type === 'error' ? 'alert' : 'status'} className={`text-sm font-medium break-words ${colors[message.type]}`}>{message.text}</p>;
  };

  const isDark = theme === 'dark' || theme === 'midnight';
  const changeTheme = (name) => { localStorage.setItem('eqdf-theme', name); setTheme(name); };
  const toggleTheme = () => changeTheme(isDark ? 'light' : 'dark');
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  // ================= LOGIN SCREEN =================
  if (view === 'login' || view === 'otp') {
    const isOtp = view === 'otp';
    const usePassword = !isOtp && loginMethod === 'password';
    const textButton = `text-sm font-semibold text-brand-ink hover:underline disabled:opacity-50 rounded ${focusRing}`;
    return (
      <div className="relative min-h-dvh flex flex-col bg-surface text-ink border-t-4 border-brand">
        {/* On a phone held sideways there is only room for the icons, one below the other */}
        <div className="absolute top-4 right-4 flex side:max-md:flex-col-reverse gap-2">
          {install && (
            <button type="button" onClick={install} aria-label="Install as an app" title="Install as an app" className={`flex items-center gap-2 p-2.5 rounded-lg border border-line bg-surface text-ink text-sm font-semibold hover:bg-subtle transition-colors ${focusRing}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>
              <span className="side:max-md:hidden">Install as an app</span>
            </button>
          )}
          <ThemeButton isDark={isDark} onClick={toggleTheme} />
        </div>
        <main className="flex-1 flex flex-col side:grid side:grid-cols-[1fr_1.4fr] side:md:grid-cols-2">
          <div className="grow flex flex-col items-center justify-end side:justify-center side:items-end px-4 pt-18 pb-3 side:py-6 side:pr-8 side:md:pr-12 side:lg:pr-16">
            <Logo className="h-12 side:md:h-24 side:lg:h-32" />
          </div>
          <div className="grow flex justify-center items-start side:items-center px-4 pt-3 pb-18 side:py-6 side:max-md:py-3 side:max-md:pr-16 side:md:justify-start side:lg:pl-8">
            <div className="w-full max-w-sm">
            <h1 className="text-2xl side:max-md:text-xl font-semibold text-center mb-4 side:max-md:mb-2">EQDF Portal Login</h1>
            <form onSubmit={submitLogin} noValidate className={`${card} p-6 side:max-md:p-4 space-y-4 side:max-md:space-y-3`}>
              <div role="group" aria-label="Login type" className="grid grid-cols-3 gap-1 bg-subtle border border-line rounded-lg p-1">
                {Object.keys(LOGIN_ROLES).map((type) => (
                  <button key={type} type="button" aria-pressed={loginType === type} onClick={() => { setLoginType(type); setMessage({ type: '', text: '' }); }} disabled={isOtp || isLoading}
                    className={`rounded-md px-1 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${focusRing} ${loginType === type ? 'bg-brand text-white' : 'text-muted hover:text-ink disabled:opacity-50'}`}>
                    {type} Login
                  </button>
                ))}
              </div>
              <Field label="Mail ID" name="email" type="email" value={credentials.email} onChange={handleCredsChange} disabled={isOtp} autoComplete="email" placeholder="name@essae.com" />
              {usePassword && (
                <>
                  <Field label="Password" name="password" type={showPassword ? 'text' : 'password'} value={credentials.password} onChange={handleCredsChange} autoComplete="current-password" />
                  <label className="flex items-center gap-2.5 text-sm text-muted cursor-pointer select-none">
                    <input type="checkbox" checked={showPassword} onChange={() => setShowPassword(!showPassword)} className={checkboxStyle} />
                    Show password
                  </label>
                </>
              )}
              {isOtp && (
                <div>
                  <label htmlFor="otp" className={labelStyle}>OTP sent to your email</label>
                  <input id="otp" name="otp" value={credentials.otp} onChange={handleCredsChange} maxLength="6" inputMode="numeric" autoComplete="one-time-code" autoFocus className={`${inputStyle} text-center !text-2xl tracking-[0.4em] font-semibold`} />
                </div>
              )}
              <button type="submit" disabled={isLoading} className={primaryButton}>{isOtp ? 'Verify & Login' : usePassword ? 'Login' : 'Send OTP'}</button>
              {isOtp && (
                <div className="flex justify-between">
                  <button type="button" onClick={() => switchLogin('otp')} disabled={isLoading} className={textButton}>Change mail ID</button>
                  <button type="button" onClick={requestOTP} disabled={isLoading} className={textButton}>Resend OTP</button>
                </div>
              )}
              <div className="text-center border-t border-line pt-4">
                <button type="button" onClick={() => switchLogin(usePassword ? 'otp' : 'password')} disabled={isLoading} className={textButton}>
                  {usePassword ? 'Login using OTP' : 'Login using password'}
                </button>
              </div>
              {renderMessage()}
            </form>
            </div>
          </div>
        </main>
        {/* On a phone held sideways it goes under the logo, so that the form still fits */}
        <footer className="text-center text-sm text-muted py-4 side:max-md:absolute side:max-md:bottom-2 side:max-md:left-0 side:max-md:w-[41.6%] side:max-md:py-0">
          <a href="https://www.essae.com" target="_blank" rel="noreferrer" className={`font-semibold hover:underline rounded ${focusRing}`}>www.essae.com</a>
        </footer>
      </div>
    );
  }

  const openPassword = () => {
    if (view !== 'password') setPasswordReturn(view);
    setMessage({ type: '', text: '' }); setView('password'); window.scrollTo(0, 0);
  };

  const openHelp = () => {
    setHelpReturn(view); setMessage({ type: '', text: '' }); setView('help'); window.scrollTo(0, 0);
  };

  const header = (
    <header className="bg-surface border-t-4 border-t-brand border-b border-b-line">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Logo className="h-8 md:h-9" />
          <div className="min-w-0">
            <p className="font-semibold leading-tight">EQDF Portal</p>
            <p className="text-xs md:text-sm text-muted truncate">{loginType} Login · {currentUser}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {LOGIN_ROLES.HO.includes(userRole) && view === 'form' && (
            <button onClick={() => { setMessage({ type: '', text: '' }); setView('users'); window.scrollTo(0, 0); }} disabled={isLoading} aria-label="Users" className={`flex items-center gap-2 p-2.5 md:px-3.5 rounded-lg border border-line bg-surface hover:bg-subtle text-sm font-semibold transition-colors disabled:opacity-50 ${focusRing}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.5a6.5 6.5 0 0 1 3 5.5" /></svg>
              <span className="hidden md:inline">Users</span>
            </button>
          )}
          {view !== 'help' && view !== 'password' && (
            <button type="button" onClick={openHelp} disabled={isLoading} aria-label="Help" className={`flex items-center gap-2 p-2.5 md:px-3.5 rounded-lg border border-line bg-surface hover:bg-subtle text-sm font-semibold transition-colors disabled:opacity-50 ${focusRing}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M9.2 9.2a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.4-2.8 4M12 17.5v.01" /></svg>
              <span className="hidden md:inline">Help</span>
            </button>
          )}
          <AccountMenu name={currentUser} role={userRole} email={credentials.email.trim()} theme={theme} onTheme={changeTheme}
            password={ownPassword} onPassword={openPassword} onLogout={resetApp} disabled={isLoading} />
        </div>
      </div>
    </header>
  );

  const request = async (payload) => {
    try { return await sendRequest({ ...payload, token: sessionToken }); }
    catch (err) {
      if (err.sessionExpired) handleSessionExpired(err.message);
      throw err;
    }
  };

  // ================= PASSWORD SCREEN (OTP LOGINS ONLY) =================
  if (view === 'password') {
    return (
      <div className="min-h-screen bg-page text-ink">
        {header}
        <PasswordPage request={request} userName={credentials.email.trim()} hasPassword={ownPassword.exists}
          onSaved={() => setOwnPassword({ allowed: true, exists: true })} onBack={() => { setView(passwordReturn); window.scrollTo(0, 0); }} />
      </div>
    );
  }

  // ================= HELP SCREEN (FOR THIS LOGIN) =================
  if (view === 'help') {
    return (
      <div className="min-h-screen bg-page text-ink">
        {header}
        <Suspense fallback={<p className="text-sm text-muted text-center py-10">Loading help...</p>}>
          <HelpPage login={loginType} saveFile={saveToDevice} onBack={() => { setView(helpReturn); window.scrollTo(0, 0); }} />
        </Suspense>
      </div>
    );
  }

  // ================= USERS SCREEN (HO ONLY) =================
  if (view === 'users') {
    return (
      <div className="min-h-screen bg-page text-ink">
        {header}
        <UsersPage request={request} onBack={() => { setView('form'); window.scrollTo(0, 0); }} />
      </div>
    );
  }

  // ================= SUCCESS SCREEN =================
  if (view === 'success') {
    return (
      <div className="min-h-screen bg-page text-ink">
        {header}
        <main className="max-w-xl mx-auto px-4 py-6 md:py-10 space-y-4">
          <div className={`${card} p-5 md:p-6 flex items-start gap-4`}>
            <svg className="w-8 h-8 text-ok shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M8 12.5l2.7 2.7L16 9.8" /></svg>
            <div>
              <h1 className="text-lg font-semibold">Documents Saved Successfully</h1>
              <p className="text-sm text-muted mt-1">Generated and downloaded: {emailDocs.names.join(', ')}</p>
            </div>
          </div>

          <Section title="Email Documents">
            {emailDocs.fileIds.length === 0 ? (
              <p className="text-sm text-muted">Emailing is not available for these documents. Please send the downloaded file yourself.</p>
            ) : emailStep === 'edit' ? (
              <div className="space-y-4">
                <Field label="To (separate addresses with commas)" name="emailTo" inputMode="email" value={email.to} onChange={(e) => setEmail({ ...email, to: e.target.value })} placeholder="customer@example.com" />
                <Field label="Subject" name="emailSubject" value={email.subject} onChange={(e) => setEmail({ ...email, subject: e.target.value })} />
                <div>
                  <label htmlFor="emailMessage" className={labelStyle}>Message</label>
                  <textarea id="emailMessage" rows="7" value={email.message} onChange={(e) => setEmail({ ...email, message: e.target.value })} className={inputStyle} />
                </div>
                <button onClick={reviewEmail} className={primaryButton}>Review Email</button>
              </div>
            ) : emailStep === 'confirm' ? (
              <div className="space-y-3">
                <dl className="text-sm bg-subtle border border-line rounded-lg p-4 space-y-2 break-words">
                  <div><dt className="text-muted">To</dt><dd className="font-medium">{email.to}</dd></div>
                  <div><dt className="text-muted">Subject</dt><dd className="font-medium">{email.subject}</dd></div>
                  <div><dt className="text-muted">Attachments</dt><dd className="font-medium">{emailDocs.names.join(', ')}</dd></div>
                </dl>
                <button onClick={sendEmail} disabled={isLoading} className={primaryButton}>{isLoading ? 'Sending...' : 'Send Now'}</button>
                <button onClick={() => { setEmailStep('edit'); setMessage({ type: '', text: '' }); }} disabled={isLoading} className={secondaryButton}>Back to Edit</button>
              </div>
            ) : (
              <button onClick={() => { setEmailStep('edit'); setMessage({ type: '', text: '' }); }} className={secondaryButton}>Send to Another Address</button>
            )}
            <div className="mt-3">{renderMessage()}</div>
          </Section>

          <button onClick={resetApp} disabled={isLoading} className={secondaryButton}>Start New Entry</button>
        </main>
      </div>
    );
  }

  // ================= DATA FORM SCREEN =================
  const field = (label, name, props) => <Field label={label} name={name} value={formData[name]} onChange={handleFormChange} {...props} />;

  // Tabs for the documents this login can produce, then the draft copy
  const canDraft = rights ? rights.draft : !LOGIN_ROLES.MFG.includes(userRole);
  // HO has every tab, with the equipment and accessories in Machine Details as for MFG.
  // MFG enters only customer and machine details and the appendices; OQ, PQ and Introduction are filled in from those
  const isMfg = LOGIN_ROLES.MFG.includes(userRole);
  const tabs = [
    'Customer Data',
    ...(LOGIN_ROLES.BU.includes(userRole) ? [] : ['Machine Details']),
    ...(isMfg ? [ ...getAvailableDocs().filter((doc) => ['DQ', 'IQ', 'Appendices'].includes(doc))] : [...getAvailableDocs(), 'Review and Approval']),
    ...(canDraft ? ['Draft'] : [])
  ];
  const hasMachineTab = tabs.includes('Machine Details');
  const tabId = (name) => `tab-${name.replaceAll(' ', '-')}`;
  const moveTab = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    setTab(next); document.getElementById(tabId(next)).focus();
  };

  // In a document's tab, the people from Review and Approval show as hints until one is entered there
  const approvalFields = (doc) => {
    const hint = (person, part) => (doc && !(`${person}Name` in approvalsFor(doc, formData)) ? formData[person + part] : '');
    return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {APPROVERS.map(([label, person, side]) => (
        <Fragment key={person}>
          {field(`${label} (${side})`, `${doc}${person}Name`, { maxLength: 60, placeholder: hint(person, 'Name') })}
          {field(`${label} Designation`, `${doc}${person}Designation`, { maxLength: 60, placeholder: hint(person, 'Designation') })}
        </Fragment>
      ))}
    </div>
    );
  };

  const machineFields = (
    <>
      <h3 className="text-sm font-semibold mb-3">Identification of Equipment</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <SelectField label="Equipment Type" name="equipmentType" options={EQUIPMENT_TYPES} value={formData.equipmentType} onChange={handleFormChange} />
        <SelectField label="Model" name="equipmentModel" options={EQUIPMENT_MODELS} value={formData.equipmentModel} onChange={handleFormChange} />
        {field('Firmware Version', 'firmwareVersion', { maxLength: 60 })}
      </div>
      <p className="text-sm text-muted mt-3">Serial Number and Equipment ID come from Customer Data.</p>

      <h3 className="text-sm font-semibold mt-6 mb-3">Identification of Accessory Equipment</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[1, 2].map((number) => (
          <fieldset key={number} className="space-y-4">
            <legend className="text-sm text-muted mb-3">Accessory Equipment {number}</legend>
            {ACCESSORY_DETAILS.map(([label, detail]) => <Fragment key={detail}>{field(label, `accessory${number}${detail}`, { maxLength: 38 })}</Fragment>)}
          </fieldset>
        ))}
      </div>
    </>
  );

  // DQ prints these too, so they are in the DQ tab for logins without an Introduction tab
  const introductionFields = (
    <Section title={hasMachineTab ? 'SOP Reference and Comments' : 'Equipment, Accessory and SOP Details'} note="Printed in the DQ and Introduction documents.">
      {!hasMachineTab && machineFields}

      <h3 className={`text-sm font-semibold mb-3 ${hasMachineTab ? '' : 'mt-6'}`}>SOP Reference</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {field('SOP Title', 'sopTitle', { maxLength: 200 })}
        {field('SOP Reference Number', 'sopReference', { maxLength: 200 })}
        <TextAreaField label="Comments" name="comments" rows={4} maxLength={400} className="md:col-span-2" value={formData.comments} onChange={handleFormChange} />
      </div>
    </Section>
  );

  return (
    <div className="min-h-screen bg-page text-ink">
      {header}
      <main className="max-w-6xl mx-auto px-4 py-5 md:py-8 space-y-4 md:space-y-5">
        <h1 className="text-xl md:text-2xl font-semibold">New document entry</h1>

        <div role="tablist" aria-label="Entry sections" onKeyDown={moveTab} className="flex gap-1 overflow-x-auto bg-surface border border-line rounded-xl p-1">
          {tabs.map((name) => (
            <button key={name} type="button" role="tab" id={tabId(name)} aria-selected={tab === name} aria-controls="tab-panel" tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)} disabled={isLoading}
              className={`grow disabled:opacity-50 shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${focusRing} ${tab === name ? 'bg-brand text-white' : 'text-muted hover:text-ink hover:bg-subtle'}`}>
              {name}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="tab-panel" aria-labelledby={tabId(tab)} className="space-y-4 md:space-y-5">
          {tab === 'Customer Data' && (
            <>
              <Section title="Product Details" note="Used in every document.">
                {!LOGIN_ROLES.BU.includes(userRole) && <InvoiceLookup value={formData.invoiceNumber} onChange={handleFormChange} request={request} onFound={fillFromInvoice} disabled={isLoading} />}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {field('FG Code', 'fgcode')}
                  {field('Serial Number', 'serialNumber')}
                  {field('Equipment ID', 'equipmentId')}
                </div>
                {messageArea === 'fgcode' && message.text && <div className="mt-3">{renderMessage()}</div>}
              </Section>

            <Section title="Customer Details">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {field('Customer Name', 'customerName', { className: 'md:col-span-3' })}
                {field('Mail ID', 'mailID', { inputMode: 'email' })}
                {field('Mobile', 'mobile', { inputMode: 'tel' })}
                {field('Landline', 'landline', { inputMode: 'tel' })}
                {field('Address', 'customerAddress', { className: 'md:col-span-3' })}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                {field('City', 'customerCity')}
                {field('District', 'customerDistrict')}
                {field('State', 'customerState')}
                {field('PIN Code', 'customerPin', { inputMode: 'numeric', maxLength: 10 })}
              </div>
            </Section>

            <Section title="Installation Location Details">
              <label className="flex items-center gap-3 bg-subtle border border-line rounded-lg p-3 mb-4 text-sm font-medium cursor-pointer select-none">
                <input type="checkbox" id="sameDetails" checked={sameDetails} onChange={toggleSameDetails} className={checkboxStyle} />
                Same as customer details
              </label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {field('User/Department Mail ID', 'installMailID', { readOnly: sameDetails, inputMode: 'email' })}
                {field('Mobile', 'installMobile', { readOnly: sameDetails, inputMode: 'tel' })}
                {field('Landline', 'installLandline', { readOnly: sameDetails, inputMode: 'tel' })}
                {field('Installation Address', 'installAddress', { readOnly: sameDetails, className: 'md:col-span-3' })}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                {field('City', 'installCity', { readOnly: sameDetails })}
                {field('District', 'installDistrict', { readOnly: sameDetails })}
                {field('State', 'installState', { readOnly: sameDetails })}
                {field('PIN Code', 'installPin', { readOnly: sameDetails, inputMode: 'numeric', maxLength: 10 })}
                {field('Department / Room', 'installDepartment', { maxLength: 60 })}
              </div>
            </Section>
            </>
          )}

          {tab === 'Machine Details' && <Section title="Machine Details" note={isMfg ? 'Printed in the Introduction document.' : 'Printed in the DQ and Introduction documents.'}>{machineFields}</Section>}

          {tab === 'DQ' && (
            <Section title={DOC_NAMES.DQ} note={TAB_NOTES.DQ}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {field('Accessory Code', 'accessory')}
                {field('Additional Requirement', 'additionalRequirement')}
                {field('Status', 'status')}
                {field('Purchase Order Number', 'poNumber', { maxLength: 22 })}
                {field('Quotation Number', 'quotationNumber', { maxLength: 22 })}
              </div>
              {tabs.includes('Introduction') && <p className="text-sm text-muted mt-3">DQ also prints the equipment and accessories from Machine Details, and the SOP and comments from Introduction.</p>}
            </Section>
          )}

          {tab === 'DQ' && !isMfg && !tabs.includes('Introduction') && introductionFields}

          {tab === 'IQ' && (
            <Section title={DOC_NAMES.IQ} note={TAB_NOTES.IQ}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {field('Site Temperature (°C)', 'temperature', { inputMode: 'decimal', maxLength: 10 })}
                {field('Site Humidity (%RH)', 'humidity', { inputMode: 'decimal', maxLength: 10 })}
              </div>
            </Section>
          )}

          {APPROVAL_DOCS.includes(tab) && (
            <Section title={`${tab} Review and Approval`} note="Leave a person empty to use the one from the Review and Approval tab.">
              {approvalFields(tab)}
            </Section>
          )}

          {tab === 'Introduction' && introductionFields}

          {tab === 'Appendices' && <AppendicesFields form={formData} onChange={handleFormChange} machineTab="Machine Details" attachments={attachments} onAttach={changeAttachment} />}

          {tab === 'Review and Approval' && (
            <Section title="Review and Approval" note="Printed in DQ, IQ, OQ and PQ.">
              {approvalFields('')}
            </Section>
          )}

          {tab === 'Draft' && (
            <Section title="Draft Copy" note="All six documents in one PDF marked “Specimen”, two pages on each A4 landscape sheet, with a remarks and signature page at the end. This can take a minute or two.">
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <button onClick={handleDownloadDraft} disabled={isLoading} className={`${primaryButton} md:w-auto md:min-w-64`}>Download Draft Copy</button>
                {messageArea === 'draft' && renderMessage()}
              </div>
            </Section>
          )}
        </div>

        {tab !== 'Draft' && (
          <Section title="Select Documents to Generate" note="Each document downloads as a PDF. Two or more download together as a ZIP file.">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {getAvailableDocs().map((doc) => {
                const isSelected = selectedDocs.includes(doc);
                return (
                  <button key={doc} type="button" aria-pressed={isSelected} onClick={() => toggleDocSelection(doc)} disabled={isLoading}
                    className={`flex items-start justify-between gap-2 text-left border rounded-lg p-3 md:p-4 transition-colors disabled:opacity-50 ${focusRing} ${isSelected ? 'bg-brand-soft border-brand-ink' : 'bg-surface border-line hover:bg-subtle'}`}>
                    <span className="min-w-0">
                      <span className={`block font-semibold ${isSelected ? 'text-brand-ink' : 'text-ink'}`}>{doc}</span>
                      <span className="block text-xs md:text-sm text-muted">{DOC_NAMES[doc]}</span>
                    </span>
                    <svg className={`w-5 h-5 shrink-0 text-brand-ink ${isSelected ? '' : 'invisible'}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>
                  </button>
                );
              })}
            </div>
            {LOGIN_ROLES.HO.includes(userRole) && selectedDocs.length > 0 && (
              <div className="mt-5">
                <h3 className="text-sm font-semibold">Pages to export</h3>
                {selectedDocs.map((doc) => (
                  <PageChoice key={doc} doc={doc} choice={pageChoices[doc] || ALL_PAGES} disabled={isLoading} onChange={(choice) => setPageChoices((current) => ({ ...current, [doc]: choice }))} />
                ))}
              </div>
            )}
            <div className="mt-5 flex flex-col md:flex-row md:items-center gap-3">
              <button onClick={handleDownloadSelected} disabled={isLoading || selectedDocs.length === 0} className={`${primaryButton} md:w-auto md:min-w-64`}>
                {isLoading ? 'Processing...' : `Download Selected (${selectedDocs.length})`}
              </button>
              {messageArea === 'documents' && renderMessage()}
            </div>
          </Section>
        )}
      </main>
    </div>
  );
}
