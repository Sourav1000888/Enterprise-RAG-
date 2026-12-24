
/* ---------- CONFIG: change these to your RAG backend routes ---------- */
const API = {
  login:  'http://127.0.0.1:8000/auth/login',   // POST {email, password}
  signup: 'http://127.0.0.1:8000/auth/register',  // POST {name, email, password}
  me:     'http://127.0.0.1:8000/auth/api/me',       // where to go after login/signup
  adminPage: 'admin.html',
  userPage:  'chat.html'
};

const $ = id => document.getElementById(id);
const loginForm = $('login-form'), signupForm = $('signup-form'), msg = $('msg');
const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/* Tabs */
function showTab(which){
  const isLogin = which === 'login';
  loginForm.classList.toggle('hidden', !isLogin);
  signupForm.classList.toggle('hidden', isLogin);
  $('tab-login').setAttribute('aria-selected', isLogin);
  $('tab-signup').setAttribute('aria-selected', !isLogin);
  msg.classList.add('hidden');
  document.title = (isLogin ? 'Log in' : 'Sign up') + ' – DocuAsk';
}
$('tab-login').onclick  = () => showTab('login');
$('tab-signup').onclick = () => showTab('signup');

/* Show / hide password */
document.querySelectorAll('.pw-toggle').forEach(b => b.onclick = () => {
  const input = $(b.dataset.target), show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  b.textContent = show ? 'Hide' : 'Show';
});

/* Validation helpers */
function mark(input, ok, errEl){
  input.classList.toggle('is-invalid', !ok);
  if (errEl) errEl.classList.toggle('hidden', ok);
  return ok;
}
function notify(text){ msg.textContent = text; msg.classList.remove('hidden'); }

async function send(url, body, btn){
  btn.disabled = true; const label = btn.textContent; btn.textContent = 'Please wait…';
  try{
    const res = await fetch(url, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if(!res.ok) throw new Error(data.message || data.detail || 'Something went wrong. Try again.');
    if(data.token) localStorage.setItem('token', data.token); // adjust to your auth method
    const token = data.token;
    const m = await fetch(API.me, { headers: { Authorization: 'Bearer ' + token } });
    const me = await m.json();
    window.location.href = me.role === 'admin' ? API.adminPage : API.userPage;
  }catch(err){
    notify(err.message);
  }finally{
    btn.disabled = false; btn.textContent = label;
  }
}

/* Login submit */
loginForm.addEventListener('submit', e => {
  e.preventDefault(); msg.classList.add('hidden');
  const email = $('l-email'), pass = $('l-pass');
  const ok = [mark(email, emailOk(email.value.trim())), mark(pass, pass.value.length > 0, $('l-pass-err'))].every(Boolean);
  if(ok) send(API.login, {email: email.value.trim(), password: pass.value}, loginForm.querySelector('.btn-main'));
});

/* Signup submit */
signupForm.addEventListener('submit', e => {
  e.preventDefault(); msg.classList.add('hidden');
  const name = $('s-name'), email = $('s-email'), pass = $('s-pass');
  const ok = [
    mark(name, name.value.trim().length > 1),
    mark(email, emailOk(email.value.trim())),
    mark(pass, pass.value.length >= 8, $('s-pass-err'))
  ].every(Boolean);
  if(ok) send(API.signup, {name: name.value.trim(), email: email.value.trim(), password: pass.value}, signupForm.querySelector('.btn-main'));
});
