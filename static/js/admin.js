/* ---------- CONFIG ---------- */

const API_BASE = 'http://127.0.0.1:8000';                 // e.g. 'https://api.yourdomain.com' (empty = same origin)
const TOKEN_KEY = 'token';           // same key the login page saves to
const LOGIN_PAGE = 'auth.html';

(async function guard(){
  if (!localStorage.getItem(TOKEN_KEY)) return location.replace(LOGIN_PAGE);
  try{
    const me = await api('/auth/api/me');
    if (me.role !== 'admin') location.replace('chat.html');   // user ko chat par bhejo
  }catch(e){}
})();

const $ = s => document.querySelector(s);
const state = { limit: 50, offset: 0, status: '', group: '', docs: [] };

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const parseGroups = v => v.split(',').map(g => g.trim()).filter(Boolean);
const docId = d => d.id || d.document_id;
const docName = d => d.filename || d.title || d.name || '(untitled)';

function toast(text, type){
  if (type === true) type = 'error';          // purani calls: toast(msg, true)
  type = type || 'success';
  const icons = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="8 12.5 11 15.5 16 9"/></svg>',
    error:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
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
  if (res.status === 403) throw new Error('Admin access required.');
  if (!res.ok){
    const d = data && data.detail;
    throw new Error((typeof d === 'string' ? d : data && data.message) || 'Request failed (' + res.status + ')');
  }
  return data;
}

// Uploads the raw file to the signed URL returned by the backend
async function putToSigned(url, file){
  const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  if (!res.ok) throw new Error('File upload failed (' + res.status + ').');
}

function busy(form, on){ form.querySelectorAll('button').forEach(b => b.disabled = on); }
function step(el, text){ el.hidden = !text; el.textContent = text || ''; }

/* ---------- 3. list documents ---------- */
async function load(){
  $('#rows').innerHTML = '<tr><td colspan="6" class="empty">Loading…</td></tr>';
  const q = new URLSearchParams({ limit: state.limit, offset: state.offset });
  if (state.status) q.set('status', state.status);
  if (state.group)  q.set('group', state.group);
  try{
    const data = await api('/admin/api/admin/documents?' + q);
    state.docs = data.docs || [];
    render();
  }catch(e){
    $('#rows').innerHTML = '<tr><td colspan="6" class="empty">Could not load documents.</td></tr>';
    toast(e.message, true);
  }
}

function render(){
  const rows = state.docs;
  $('#rows').innerHTML = rows.length ? rows.map(d => {
    const id = docId(d), groups = d.allowed_groups || [];
    const st = (d.status || 'unknown').toLowerCase();
    const when = d.updated_at || d.created_at;
    return `<tr>
      <td><span class="doc-name">${esc(docName(d))}</span><span class="doc-id">${esc(id)}</span></td>
      <td><span class="badge ${esc(st)}">${esc(st)}</span></td>
      <td>${groups.length ? groups.map(g => `<span class="chip">${esc(g)}</span>`).join('') : '<span class="muted">Everyone</span>'}</td>
      <td>${esc(d.current_version ?? d.version ?? '—')}</td>
      <td>${when ? esc(new Date(when).toLocaleString()) : '—'}</td>
      <td class="r">
        <button class="btn sm" data-act="replace" data-id="${esc(id)}">Replace</button>
        <button class="btn sm" data-act="groups" data-id="${esc(id)}">Groups</button>
        <button class="btn sm danger" data-act="delete" data-id="${esc(id)}">Delete</button>
      </td></tr>`;
  }).join('') : '<tr><td colspan="6" class="empty">No documents found.</td></tr>';

  const from = rows.length ? state.offset + 1 : 0;
  $('#pageInfo').textContent = rows.length ? `Showing ${from}–${state.offset + rows.length}` : '';
  $('#prev').disabled = state.offset === 0;
  $('#next').disabled = rows.length < state.limit;
}

/* ---------- filters + pagination ---------- */
$('#btnApply').onclick = () => {
  state.status = $('#fStatus').value;
  state.group = $('#fGroup').value.trim();
  state.limit = +$('#fLimit').value;
  state.offset = 0;
  load();
};
$('#btnReset').onclick = () => {
  $('#fStatus').value = ''; $('#fGroup').value = ''; $('#fLimit').value = '50';
  $('#btnApply').click();
};
$('#prev').onclick = () => { state.offset = Math.max(0, state.offset - state.limit); load(); };
$('#next').onclick = () => { state.offset += state.limit; load(); };


/* ---------- dialogs ---------- */
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

/* ---------- groups selection ---------- */
const GROUPS = ['hr', 'finance', 'engineer', 'sales', 'developer', 'manager']; // apne departments yahan likho

function renderGroups(box, selected = []) {
  // document mein koi aur group pehle se ho, to wo bhi dikhega (save par gayab nahi hoga)
  const all = [...new Set([...GROUPS, ...selected])];
  box.replaceChildren(...all.map(name => {
    const label = document.createElement('label');
    label.className = 'chip';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = name;
    input.checked = selected.includes(name);
    const text = document.createElement('span');
    text.textContent = name;
    label.append(input, text);
    return label;
  }));
}

const getGroups = box => [...box.querySelectorAll('input:checked')].map(i => i.value);


/* find doc from table button */
const byId = id => state.docs.find(d => String(docId(d)) === id);
let current = null;


$('#rows').onclick = e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  current = byId(b.dataset.id);
  if (!current) return;
  const name = docName(current);
  if (b.dataset.act === 'replace'){ $('#formReplace').reset(); step($('#rpStep')); $('#rpName').textContent = name; $('#dlgReplace').showModal(); }
  if (b.dataset.act === 'groups'){ $('#gpName').textContent = name; renderGroups($('#gpChips'), current.allowed_groups || []); $('#dlgGroups').showModal(); }
  if (b.dataset.act === 'delete'){ $('#dlName').textContent = name; $('#dlgDelete').showModal(); }
};


/* 1 + 2. upload -> signed PUT -> complete */
$('#btnUpload').onclick = () => {
  $('#formUpload').reset();
  renderGroups($('#upChips'));
  step($('#upStep'));
  $('#dlgUpload').showModal();
};

$('#formUpload').onsubmit = async e => {
  e.preventDefault();
  const form = e.target, file = $('#upFile').files[0];
  if (!file) return;
  busy(form, true);
  try{
    step($('#upStep'), 'Preparing upload…');
    const res = await api('/admin/api/admin/documents/uploads', { method: 'POST', body: {
      filename: file.name, content_type: file.type || 'application/octet-stream',
      size_bytes: file.size, allowed_groups: getGroups($('#upChips'))
    }});
    step($('#upStep'), 'Uploading file…');
    await putToSigned(res.upload_url, file);
    step($('#upStep'), 'Finishing…');
    await api('/admin/api/admin/documents/complete', { method: 'POST', body: { document_id: res.document_id } });
    $('#dlgUpload').close();
    toast('Document uploaded.');
    load();
  }catch(err){ toast(err.message, true); step($('#upStep')); }
  finally{ busy(form, false); }
};



/* 4. replace -> signed PUT -> complete */
$('#formReplace').onsubmit = async e => {
  e.preventDefault();
  const form = e.target, file = $('#rpFile').files[0], id = docId(current);
  if (!file) return;
  busy(form, true);
  try{
    step($('#rpStep'), 'Preparing upload…');
    const res = await api(`/admin/api/admin/documents/${encodeURIComponent(id)}/replace`, { method: 'PUT', body: {
      filename: file.name, content_type: file.type || 'application/octet-stream', size_bytes: file.size
    }});
    step($('#rpStep'), 'Uploading file…');
    await putToSigned(res.upload_url, file);
    step($('#rpStep'), 'Finishing…');
    await api('/admin/api/admin/documents/complete', { method: 'POST', body: { document_id: res.document_id } });
    $('#dlgReplace').close();
    toast('Replaced. Now at version ' + res.version + '.');
    load();
  }catch(err){ toast(err.message, true); step($('#rpStep')); }
  finally{ busy(form, false); }
};

/* 5. update groups */
$('#formGroups').onsubmit = async e => {
  e.preventDefault();
  busy(e.target, true);
  try{
    await api(`/admin/api/admin/documents/${encodeURIComponent(docId(current))}/groups`, { method: 'PATCH', body: { allowed_groups: getGroups($('#gpChips')) } });
    $('#dlgGroups').close();
    toast('Groups updated.');
    load();
  }catch(err){ toast(err.message, true); }
  finally{ busy(e.target, false); }
};

/* 6. delete */
$('#formDelete').onsubmit = async e => {
  e.preventDefault();
  busy(e.target, true);
  try{
    const res = await api(`/admin/api/admin/documents/${encodeURIComponent(docId(current))}/delete`, { method: 'DELETE' });
    $('#dlgDelete').close();
    toast(res.message || 'Document deleted.');
    if (state.docs.length === 1 && state.offset > 0) state.offset = Math.max(0, state.offset - state.limit);
    load();
  }catch(err){ toast(err.message, true); }
  finally{ busy(e.target, false); }
};

$('#logout').onclick = () => { localStorage.removeItem(TOKEN_KEY); location.href = LOGIN_PAGE; };

load();