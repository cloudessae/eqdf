import React, { useState } from 'react';

// IMPORTANT: Replace this with your Google Apps Script Web App Deployment URL
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzkyxukkSY5YaYFTq7dc49bmgSDe-O1lsNaAwOyuqJIXEo_r0_vfNTXDaZLzYSzXui2AQ/exec';

export default function App() {
  // Navigation & Auth State
  const [view, setView] = useState('login'); // 'login' | 'otp' | 'form' | 'success'
  const [currentUser, setCurrentUser] = useState('');
  const [hasFullAccess, setHasFullAccess] = useState(false);
  
  // UI State
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [pdfData, setPdfData] = useState({ url: null, filename: '' });

  // Form States
  const [credentials, setCredentials] = useState({ username: '', password: '', otp: '' });
  const [sameDetails, setSameDetails] = useState(false);
  const [formData, setFormData] = useState({
    fgcode: '', accessory: '', serialNumber: '', equipmentId: '', 
    additionalRequirement: '', status: '',
    customerName: '', mailID: '', mobile: '', landline: '',
    customerAddress: '', customerCity: '', customerDistrict: '', customerState: '',
    installMailID: '', installMobile: '', installLandline: '',
    installAddress: '', installCity: '', installDistrict: '', installState: ''
  });

  // --- HANDLERS ---
  const handleCredsChange = (e) => setCredentials({ ...credentials, [e.target.name]: e.target.value });
  const handleFormChange = (e) => {
    const newForm = { ...formData, [e.target.name]: e.target.value };
    if (sameDetails) {
      // Auto-sync if checkbox is checked while typing customer details
      newForm.installAddress = newForm.customerAddress;
      newForm.installCity = newForm.customerCity;
      newForm.installDistrict = newForm.customerDistrict;
      newForm.installState = newForm.customerState;
      newForm.installLandline = newForm.landline;
      newForm.installMobile = newForm.mobile;
      newForm.installMailID = newForm.mailID;
    }
    setFormData(newForm);
  };

  const toggleSameDetails = (e) => {
    const isChecked = e.target.checked;
    setSameDetails(isChecked);
    if (isChecked) {
      setFormData(prev => ({
        ...prev,
        installAddress: prev.customerAddress,
        installCity: prev.customerCity,
        installDistrict: prev.customerDistrict,
        installState: prev.customerState,
        installLandline: prev.landline,
        installMobile: prev.mobile,
        installMailID: prev.mailID
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        installAddress: '', installCity: '', installDistrict: '', installState: '',
        installLandline: '', installMobile: '', installMailID: ''
      }));
    }
  };

  // --- API CALLS ---
  const sendRequest = async (payload) => {
    const res = await fetch(SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  };

  const requestOTP = async (e) => {
    e.preventDefault();
    if (!credentials.username || !credentials.password) {
      setMessage({ type: 'error', text: 'Please enter username and password.' });
      return;
    }
    setIsLoading(true);
    setMessage({ type: 'loading', text: 'Verifying credentials...' });

    try {
      const data = await sendRequest({ 
        action: 'generateAndSendOTP', 
        user: credentials.username, 
        pass: credentials.password 
      });

      if (data.success) {
        if (data.bypassOTP) {
          setCurrentUser(data.user);
          setHasFullAccess(data.fullAccess);
          setView('form');
          window.scrollTo(0, 0);
        } else {
          setView('otp');
          setMessage({ type: 'success', text: 'OTP Sent! Please check your email.' });
        }
      } else {
        setMessage({ type: 'error', text: data.message });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Connection Error: ' + err.message });
    } finally {
      setIsLoading(false);
    }
  };

  const verifyOTP = async (e) => {
    e.preventDefault();
    if (!credentials.otp) {
      setMessage({ type: 'error', text: 'Please enter the 6-digit OTP.' });
      return;
    }
    setIsLoading(true);
    setMessage({ type: 'loading', text: 'Verifying OTP...' });

    try {
      const data = await sendRequest({ 
        action: 'verifyLoginApp', 
        user: credentials.username, 
        pass: credentials.password,
        otp: credentials.otp
      });

      if (data.success) {
        setCurrentUser(data.user);
        setHasFullAccess(data.fullAccess);
        setView('form');
        window.scrollTo(0, 0);
      } else {
        setMessage({ type: 'error', text: data.message });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Connection Error: ' + err.message });
    } finally {
      setIsLoading(false);
    }
  };

  const submitData = async (docType) => {
    // Validation
    const fgRegex = /^[a-zA-Z0-9\-]{8,18}$/;
    if (!fgRegex.test(formData.fgcode)) {
      setMessage({ type: 'error', text: 'FG Code must be 8 to 18 characters. No spaces allowed.' });
      window.scrollTo(0, 0);
      return;
    }

    const combinedCustomerAddress = [formData.customerAddress, formData.customerCity, formData.customerDistrict, formData.customerState].filter(Boolean).join(', ');
    const combinedInstallAddress = [formData.installAddress, formData.installCity, formData.installDistrict, formData.installState].filter(Boolean).join(', ');

    setIsLoading(true);
    setMessage({ type: 'loading', text: `Writing to Sheets and Generating ${docType} PDF... Please wait.` });

    try {
      const data = await sendRequest({
        action: 'saveFormDataApp',
        args: [
          docType, currentUser, formData.fgcode, formData.accessory, formData.serialNumber, formData.equipmentId,
          formData.customerName || 'Customer', combinedCustomerAddress, formData.landline, formData.mobile, formData.mailID,
          combinedInstallAddress, formData.installLandline, formData.installMobile, formData.installMailID,
          formData.additionalRequirement, formData.status
        ]
      });

      if (data.error) throw new Error(data.error);
      if (!data.success || !data.base64) throw new Error('Unknown Error generating PDF.');

      // Convert Base64 to Blob
      const byteCharacters = atob(data.base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'application/octet-stream' });
      const url = window.URL.createObjectURL(blob);
      const filename = `${formData.customerName || 'Customer'}_${docType}_Form.pdf`;
      
      setPdfData({ url, filename });

      // Auto Download
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setView('success');
      window.scrollTo(0, 0);
    } catch (err) {
      setMessage({ type: 'error', text: 'System Error: ' + err.message });
    } finally {
      setIsLoading(false);
    }
  };

  const resetApp = () => {
    setCredentials({ username: '', password: '', otp: '' });
    setFormData({
      fgcode: '', accessory: '', serialNumber: '', equipmentId: '', additionalRequirement: '', status: '',
      customerName: '', mailID: '', mobile: '', landline: '', customerAddress: '', customerCity: '', customerDistrict: '', customerState: '',
      installMailID: '', installMobile: '', installLandline: '', installAddress: '', installCity: '', installDistrict: '', installState: ''
    });
    setSameDetails(false);
    setMessage({ type: '', text: '' });
    setPdfData({ url: null, filename: '' });
    setView('login');
    window.scrollTo(0, 0);
  };

  // --- RENDERERS ---
  const renderMessage = () => {
    if (!message.text) return null;
    const colors = { error: 'text-red-600', loading: 'text-yellow-600', success: 'text-green-600' };
    return <div className={`text-center font-bold mt-4 ${colors[message.type]}`}>{message.text}</div>;
  };

  if (view === 'login' || view === 'otp') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-md">
          <div className="text-center mb-6">
            <img src="https://www.essae.com/wp-content/uploads/2025/07/Essae-logo-1-scaled-1536x697.webp" alt="Essae Logo" className="mx-auto h-16" />
          </div>
          <h2 className="text-2xl text-blue-600 text-center font-semibold mb-6">Secure Login</h2>
          
          <div className="mb-4">
            <label className="block text-gray-700 font-semibold mb-2">Username</label>
            <input name="username" value={credentials.username} onChange={handleCredsChange} disabled={view === 'otp'} className="w-full border p-3 rounded-md outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
          </div>
          
          <div className="mb-4">
            <label className="block text-gray-700 font-semibold mb-2">Password</label>
            <input name="password" type={showPassword ? 'text' : 'password'} value={credentials.password} onChange={handleCredsChange} disabled={view === 'otp'} className="w-full border p-3 rounded-md outline-none focus:border-blue-500" />
            <div className="flex items-center mt-2">
              <input type="checkbox" id="showPw" checked={showPassword} onChange={() => setShowPassword(!showPassword)} className="mr-2" />
              <label htmlFor="showPw" className="text-gray-600 text-sm cursor-pointer">Show Password</label>
            </div>
          </div>

          {view === 'otp' && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <label className="block text-green-600 font-semibold mb-2 text-center">Enter OTP (Sent to Email)</label>
              <input name="otp" value={credentials.otp} onChange={handleCredsChange} maxLength="6" className="w-full border p-3 rounded-md text-center text-2xl tracking-widest font-bold outline-none focus:border-green-500" />
            </div>
          )}

          {view === 'login' ? (
            <button onClick={requestOTP} disabled={isLoading} className="w-full bg-blue-600 text-white font-bold py-3 rounded-md mt-4 hover:bg-blue-700 disabled:opacity-50">Login</button>
          ) : (
            <button onClick={verifyOTP} disabled={isLoading} className="w-full bg-green-600 text-white font-bold py-3 rounded-md mt-4 hover:bg-green-700 disabled:opacity-50">Verify & Login</button>
          )}

          {renderMessage()}
        </div>
      </div>
    );
  }

  if (view === 'success') {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-lg shadow-md w-full max-w-md text-center">
          <h2 className="text-2xl text-green-600 font-bold mb-4">Data Saved Successfully!</h2>
          <p className="text-gray-600 font-semibold mb-6">Your PDF is downloading directly to your device.</p>
          <p className="text-sm text-gray-500 mb-8">
            If the download didn't start automatically,<br/>
            <a href={pdfData.url} download={pdfData.filename} className="text-blue-600 font-bold hover:underline">click here to force download</a>.
          </p>
          <div className="border-t pt-6">
            <button onClick={resetApp} className="bg-gray-600 text-white font-bold py-3 px-6 rounded-md hover:bg-gray-700">売 Start New Entry</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto bg-white p-6 md:p-10 rounded-lg shadow-md">
        <div className="flex justify-between items-center mb-6 border-b pb-4">
          <h2 className="text-2xl text-blue-600 font-bold">Enter Data</h2>
          <button onClick={resetApp} className="text-sm text-red-600 hover:underline">Logout</button>
        </div>

        {/* Product Details */}
        <h3 className="text-lg font-bold text-blue-600 border-b pb-1 mb-4 mt-6">Product Details</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">FG Code (8-18 chars)</label><input name="fgcode" value={formData.fgcode} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">Accessory Code</label><input name="accessory" value={formData.accessory} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">Serial Number</label><input name="serialNumber" value={formData.serialNumber} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">Equipment ID</label><input name="equipmentId" value={formData.equipmentId} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">Additional Requirement</label><input name="additionalRequirement" value={formData.additionalRequirement} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">Status</label><input name="status" value={formData.status} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
        </div>

        {/* Customer Details */}
        <h3 className="text-lg font-bold text-blue-600 border-b pb-1 mb-4 mt-8">Customer Details</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div><label className="block text-gray-700 font-semibold mb-1 text-sm">Customer Name</label><input name="customerName" value={formData.customerName} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div><label className="block text-gray-700 font-semibold mb-1 text-sm">Mail ID</label><input name="mailID" value={formData.mailID} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div><label className="block text-gray-700 font-semibold mb-1 text-sm">Mobile</label><input name="mobile" value={formData.mobile} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div><label className="block text-gray-700 font-semibold mb-1 text-sm">Landline</label><input name="landline" value={formData.landline} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="lg:col-span-4"><label className="block text-gray-700 font-semibold mb-1 text-sm">Address</label><input name="customerAddress" value={formData.customerAddress} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          <div className="lg:col-span-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><label className="block text-gray-700 font-semibold mb-1 text-sm">City</label><input name="customerCity" value={formData.customerCity} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
            <div><label className="block text-gray-700 font-semibold mb-1 text-sm">District</label><input name="customerDistrict" value={formData.customerDistrict} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
            <div><label className="block text-gray-700 font-semibold mb-1 text-sm">State</label><input name="customerState" value={formData.customerState} onChange={handleFormChange} className="w-full border p-2 rounded outline-none focus:border-blue-500" /></div>
          </div>
        </div>

        {/* Sync Checkbox */}
        <div className="bg-gray-50 p-4 border rounded-md my-6 flex items-center">
          <input type="checkbox" id="sameDetails" checked={sameDetails} onChange={toggleSameDetails} className="mr-3 w-5 h-5 cursor-pointer" />
          <label htmlFor="sameDetails" className="text-gray-800 font-bold cursor-pointer">Installation Details same as above</label>
        </div>

        {/* Installation Details */}
        <h3 className="text-lg font-bold text-blue-600 border-b pb-1 mb-4 mt-6">Installation Location Details</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2"><label className="block text-gray-700 font-semibold mb-1 text-sm">User/Department Mail ID</label><input name="installMailID" value={formData.installMailID} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
          <div><label className="block text-gray-700 font-semibold mb-1 text-sm">Mobile</label><input name="installMobile" value={formData.installMobile} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
          <div><label className="block text-gray-700 font-semibold mb-1 text-sm">Landline</label><input name="installLandline" value={formData.installLandline} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
          <div className="lg:col-span-4"><label className="block text-gray-700 font-semibold mb-1 text-sm">Installation Address</label><input name="installAddress" value={formData.installAddress} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
          <div className="lg:col-span-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div><label className="block text-gray-700 font-semibold mb-1 text-sm">City</label><input name="installCity" value={formData.installCity} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
            <div><label className="block text-gray-700 font-semibold mb-1 text-sm">District</label><input name="installDistrict" value={formData.installDistrict} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
            <div><label className="block text-gray-700 font-semibold mb-1 text-sm">State</label><input name="installState" value={formData.installState} onChange={handleFormChange} readOnly={sameDetails} className={`w-full border p-2 rounded outline-none ${sameDetails ? 'bg-gray-200' : 'focus:border-blue-500'}`} /></div>
          </div>
        </div>

        {/* Action Buttons */}
        <h3 className="text-lg font-bold text-blue-600 border-b pb-1 mb-4 mt-8">Select Document to Generate</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button onClick={() => submitData('DQ')} disabled={isLoading} className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded shadow-md disabled:opacity-50">塘 Download DQ</button>
          <button onClick={() => submitData('IQ')} disabled={isLoading} className="bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-3 rounded shadow-md disabled:opacity-50">塘 Download IQ</button>
        </div>

        {hasFullAccess && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
            <button onClick={() => submitData('OQ')} disabled={isLoading} className="bg-purple-500 hover:bg-purple-600 text-white font-bold py-3 rounded shadow-md disabled:opacity-50">塘 Download OQ</button>
            <button onClick={() => submitData('PQ')} disabled={isLoading} className="bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 rounded shadow-md disabled:opacity-50">塘 Download PQ</button>
            <button onClick={() => submitData('Introduction')} disabled={isLoading} className="bg-teal-500 hover:bg-teal-600 text-white font-bold py-3 rounded shadow-md disabled:opacity-50">塘 Intro</button>
            <button onClick={() => submitData('Appendices')} disabled={isLoading} className="bg-slate-500 hover:bg-slate-600 text-white font-bold py-3 rounded shadow-md disabled:opacity-50">塘 Appendices</button>
          </div>
        )}

        {renderMessage()}
      </div>
    </div>
  );
}