// Paste the deployed Apps Script web app URL here. Never put the admin key in this file.
const scriptUrl = '';
const staticSite = !scriptUrl;

async function requestClub(action, fields = {}) {
  if (!scriptUrl) throw new Error('The club service is not connected.');
  // A plain text body avoids a CORS preflight. Apps Script reads the JSON in doPost.
  const options = { credentials: 'omit', signal: AbortSignal.timeout(90000) };
  if (action !== 'events') {
    options.method = 'POST';
    options.body = JSON.stringify({ ...fields, action });
  }
  const response = await fetch(scriptUrl, options);
  if (!response.ok) throw new Error('Club service unavailable. Please retry.');
  const result = await response.json();
  if (result.error)
    throw Object.assign(new Error(result.error), { unauthorized: result.unauthorized });
  return result;
}

function readPdf(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read this PDF.'));
    reader.readAsDataURL(file);
  });
}
