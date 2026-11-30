import '@material/web/textfield/outlined-text-field.js';
import '@material/web/button/filled-button.js';
import '@material/web/icon/icon.js';
import '@material/web/elevation/elevation.js';

const form = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const errorEl = document.getElementById('login-error');
const submitBtn = document.getElementById('login-submit');

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = false;
}

function clearError() {
  errorEl.textContent = '';
  errorEl.hidden = true;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const username = (usernameInput.value || '').trim();
  const password = passwordInput.value || '';

  if (!username || !password) {
    showError('Informe o usuário e a senha.');
    return;
  }

  submitBtn.disabled = true;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      window.location.assign('/');
      return;
    }

    if (res.status === 429) {
      showError(data.error || 'Muitas tentativas. Tente novamente em alguns minutos.');
    } else {
      showError(data.error || 'Usuário ou senha inválidos.');
    }
  } catch {
    showError('Erro de conexão com o servidor.');
  } finally {
    submitBtn.disabled = false;
  }
});
