// Talks to the Google Apps Script backend. URL comes from config.js
async function api(action, params) {
  var url = (window.MCH_CONFIG || {}).API_URL;
  if (!url || /PASTE_/.test(url)) throw { error: 'Set API_URL in config.js (your Apps Script /exec URL).' };
  bar(1);
  var controller = window.AbortController ? new AbortController() : null;
  var timeout = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
  try {
    // text/plain avoids a CORS preflight, which Apps Script does not answer
    var options = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: tok, action: action, params: params || {} }) };
    if (controller) options.signal = controller.signal;
    var res = await fetch(url, options);
    if (!res.ok) throw { error: 'The server returned HTTP ' + res.status + '.' };
    var j = await res.json();
    if (j.ok) {
      if (typeof window.apiConnectionRestored === 'function') window.apiConnectionRestored();
      return j.data;
    }
    if (j.expired) signOut(true);
    throw j;
  } catch (e) { throw e && e.error ? e : { error: 'Cannot reach the server. Check your connection and the API_URL.' }; }
  finally { if (timeout) clearTimeout(timeout); bar(-1); }
}
