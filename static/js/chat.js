/* ---------- CONFIG ---------- */
const API_BASE = 'http://127.0.0.1:8000';   // e.g. 'https://api.yourdomain.com' (empty = same origin)
const TOKEN_KEY = 'token';        // same key the login page saves to
const LOGIN_PAGE = 'auth.html';

if (!localStorage.getItem(TOKEN_KEY)) location.replace(LOGIN_PAGE);

// Request bodies: change field names here if your Pydantic models differ
const bodyAsk      = (question, cid) => ({ question, conversation_id: cid });
const bodyUpload   = file => ({ filename: file.name });
const bodyFeedback = (id, up) => ({ message_id: id, rating: up ? 1 : -1 });

const $ = s => document.querySelector(s);
const state = { cid: null, busy: false };

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function toast(text, type){
  if (type === true) type = 'error';          // purani calls: toast(msg, true)
  type = type || 'success';
  const icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="8 12.5 11 15.5 16 9"/></svg>',
    error:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="45" y2="15"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
  };
  const t = $('#toast');
  t.innerHTML = icons[type] + '<span>' + esc(text) + '</span>';
  t.className = 'show ' + type;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.className = '', 3500);
}

async function api(path, { method = 'GET', body } = {}){
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(API_BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401){ location.href = LOGIN_PAGE; throw new Error('Please log in again.'); }
  if (!res.ok){
    const d = data && data.detail;
    throw new Error((typeof d === 'string' ? d : data && data.message) || 'Request failed (' + res.status + ')');
  }
  return data;
}

/* ---------- chat thread ---------- */
function thread(){
  let inner = $('#thread .inner');
  if (!inner){
    $('#welcome')?.remove();
    inner = document.createElement('div'); inner.className = 'inner';
    $('#thread').appendChild(inner);
  }
  return inner;
}
function scrollDown(){ const t = $('#thread'); t.scrollTop = t.scrollHeight; }

function srcLabel(s){
  if (typeof s === 'string') return s;
  const n = s.filename || s.document || s.title || s.source || 'Source';
  return s.page ? `${n} · p.${s.page}` : n;
}

function addMsg(role, text, { sources = [], id = null, error = false } = {}){
  const el = document.createElement('div');
  el.className = 'msg ' + (role === 'user' ? 'user' : 'bot') + (error ? ' err' : '');
  el.innerHTML = `<div class="bubble">${esc(text)}</div>`;
  if (role !== 'user' && !error){
    const ex = document.createElement('div'); ex.className = 'extras';
    if (sources.length) ex.innerHTML = '<span class="src-label">Sources:</span>' + sources.map(s => `<span class="chip">${esc(srcLabel(s))}</span>`).join('');
    if (id){
      const fb = document.createElement('span'); fb.className = 'fb';
      fb.innerHTML = '<button class="btn sm" data-v="1" type="button"> 👍 </button><button class="btn sm" data-v="-1" type="button"> 👎 </button>';
      fb.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return;
        fb.querySelectorAll('button').forEach(x => x.disabled = true);
        try{ await api('/api/feedback', { method: 'POST', body: bodyFeedback(id, b.dataset.v) }); fb.innerHTML = '<span class="done">Thanks for the feedback</span>'; }
        catch(err){ toast(err.message, true); fb.querySelectorAll('button').forEach(x => x.disabled = false); }
      };
      ex.appendChild(fb);
    }
    if (ex.children.length) el.appendChild(ex);
  }
  thread().appendChild(el); scrollDown();
  return el;
}

function resetThread(){
  $('#thread').innerHTML = `<div class="welcome" id="welcome"><h1>Ask your documents</h1><p>Type a question below. Every answer shows the files it came from.</p><p class="muted">No documents yet? Open <b>My documents</b> and upload one first.</p></div>`;
}

/* 4. ask */
$('#askForm').onsubmit = async e => {
  e.preventDefault();
  const q = $('#q').value.trim();
  if (!q || state.busy) return;
  state.busy = true; $('#send').disabled = true;
  $('#q').value = ''; autoGrow();
  addMsg('user', q);
  const wait = addMsg('bot', '');
  wait.querySelector('.bubble').innerHTML = '<span class="dots"><span></span><span></span><span></span></span>';
  try{
    const r = await api('/api/chat', { method: 'POST', body: bodyAsk(q, state.cid) });
    wait.remove();
    const isNew = !state.cid && r.conversation_id;
    addMsg('bot', r.answer || r.response || r.text || '(No answer returned)', { sources: r.sources || r.citations || [], id: r.message_id });
    if (r.conversation_id) state.cid = r.conversation_id;
    if (isNew){ $('#chatTitle').textContent = q.slice(0, 60); loadSessions(); }
  }catch(err){
    wait.remove(); addMsg('bot', err.message, { error: true });
  }finally{
    state.busy = false; $('#send').disabled = false; $('#q').focus();
  }
};

const autoGrow = () => { const t = $('#q'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 144) + 'px'; };
$('#q').addEventListener('input', autoGrow);
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); $('#askForm').requestSubmit(); } });

/* 5. sessions list */
async function loadSessions(){
  try{
    const data = await api('/api/chat/sessions');
    const list = Array.isArray(data) ? data : (data.sessions || []);
    $('#sessions').innerHTML = list.length ? list.map(s => {
      const id = s.id || s.conversation_id || s.session_id;
      return `<li><button type="button" data-id="${esc(id)}" class="${id === state.cid ? 'active' : ''}">${esc(s.title || s.name || 'Untitled chat')}</button></li>`;
    }).join('') : '<li class="none">No chats yet</li>';
  }catch(err){ toast(err.message, true); }
}

/* 6. open one session */
$('#sessions').onclick = async e => {
  const b = e.target.closest('button[data-id]'); if (!b) return;
  try{
    const data = await api(`/api/chat/sessions/${encodeURIComponent(b.dataset.id)}/messages`);
    state.cid = data.conversation_id || b.dataset.id;
    $('#chatTitle').textContent = b.textContent;
    resetThread();
    (data.messages || []).forEach(m => {
      const role = (m.role || '').toLowerCase() === 'user' ? 'user' : 'bot';
      addMsg(role, m.content || m.text || m.answer || m.question || '', { sources: m.sources || m.citations || [], id: m.id || m.message_id });
    });
    loadSessions(); $('#side').classList.remove('open');
  }catch(err){ toast(err.message, true); }
};

$('#newChat').onclick = () => { state.cid = null; $('#chatTitle').textContent = 'New chat'; resetThread(); loadSessions(); $('#side').classList.remove('open'); $('#q').focus(); };
$('#menu').onclick = () => $('#side').classList.toggle('open');

/* ---------- documents dialog ---------- */
const stepEl = () => $('#upStep');
function step(text){ stepEl().hidden = !text; stepEl().textContent = text || ''; }

/* 3. list documents */
async function loadDocs(){
  try{
    const data = await api('/api/documents');
    const docs = data.documents || [];
    $('#docList').innerHTML = docs.length ? docs.map(d => {
      const id = d.id || d.document_id, st = (d.status || '').toLowerCase();
      return `<li><span class="name" title="${esc(d.filename || d.title || d.name)}">${esc(d.filename || d.title || d.name || 'Untitled')}</span>
        ${st ? `<span class="badge ${esc(st)}">${esc(st)}</span>` : ''}
        <button class="btn sm" data-del="${esc(id)}" type="button">Delete</button></li>`;
    }).join('') : '<li class="muted">No documents yet. Upload your first file above.</li>';
  }catch(err){ $('#docList').innerHTML = '<li class="muted">Could not load documents.</li>'; toast(err.message, true); }
}

$('#btnDocs').onclick = () => { $('#dlgDocs').showModal(); step(); loadDocs(); };
$('#closeDocs').onclick = () => $('#dlgDocs').close();

/* 1 + 2. upload -> signed PUT -> complete */
$('#upForm').onsubmit = async e => {
  e.preventDefault();
  const file = $('#upFile').files[0]; if (!file) return;
  const btn = e.target.querySelector('button'); btn.disabled = true;
  try{
    step('Preparing upload…');
    const r = await api('/api/documents/uploads', { method: 'POST', body: bodyUpload(file) });
    step('Uploading file…');
    const put = await fetch(r.upload_url, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
    if (!put.ok) throw new Error('File upload failed (' + put.status + ').');
    step('Processing…');
    await api('/api/documents/complete', { method: 'POST', body: { document_id: r.document_id } });
    e.target.reset(); step(); toast('Document uploaded.'); loadDocs();
  }catch(err){ step(); toast(err.message, true); }
  finally{ btn.disabled = false; }
};


/* 8. delete document */
let current = null;

$('#docList').onclick = e => {
  const b = e.target.closest('button[data-del]'); if (!b) return;
  current = b.dataset.del;
  $('#dlgDelete').showModal();
};

$('#cancelDelete').onclick = () => { current = null; $('#dlgDelete').close(); };

$('#formDelete').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#confirmDelete');
  btn.disabled = true;
  try{
    await api(`/api/delete/documents/${encodeURIComponent(current)}`, { method: 'DELETE' });
    $('#dlgDelete').close();
    $('#docList').querySelector(`button[data-del="${current}"]`)?.closest('li, tr, .doc-item, .doc-row')?.remove();
    toast('Deleting document...');
    setTimeout(loadDocs, 2000);
  }catch(err){
    toast(err.message, true);
  }finally{
    btn.disabled = false;
    current = null;
  }
};

$('#logout').onclick = () => { localStorage.removeItem(TOKEN_KEY); location.href = LOGIN_PAGE; };

loadSessions();