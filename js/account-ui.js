/* Ventana de cuentas de Gambito: entrar / crear cuenta / Google.
   Se abre desde la landing y desde la barra lateral. Al terminar con éxito
   llama a onDone(user) para que la app recargue perfil y progreso. */
(function (global) {
  'use strict';

  var B = global.Gambito.bits;
  var esc = B.escapeHtml;
  var accounts = global.Gambito.accounts;

  function open(onDone) {
    close();
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.setAttribute('data-role', 'account-modal');
    var mode = 'login'; // 'login' | 'register'
    var busy = false;

    overlay.innerHTML =
      '<div class="modal-card card" role="dialog" aria-modal="true" aria-label="Tu cuenta de Gambito">' +
      '<div class="card-title"><span>Tu cuenta de Gambito</span>' +
      '<button class="btn ghost small" data-act="close">✕</button></div>' +
      '<p class="card-text muted">Guarda tu perfil de estilo, tu progreso y tus análisis por cuenta, ' +
      'en este dispositivo. Sin cuenta también puedes seguir como invitado.</p>' +
      '<div class="platform-tabs" role="tablist">' +
      '<button data-mode="login" class="active">Entrar</button>' +
      '<button data-mode="register">Crear cuenta</button></div>' +
      '<form data-role="form" class="account-form">' +
      '<label data-role="name-row" class="hidden">Nombre<input data-role="name" placeholder="Tu nombre" autocomplete="name"></label>' +
      '<label>Correo<input data-role="email" type="email" placeholder="tu@correo.com" autocomplete="email"></label>' +
      '<label>Contraseña<input data-role="password" type="password" placeholder="Mínimo 6 caracteres" autocomplete="current-password"></label>' +
      '<button class="btn primary" data-role="submit" type="submit">Entrar</button></form>' +
      '<div data-role="msg"></div>' +
      '<div class="account-divider"><span>o continúa con</span></div>' +
      '<div data-role="google"></div>' +
      '<p class="fineprint">Las cuentas de correo se guardan solo en este navegador (contraseña con hash). ' +
      'El inicio de sesión con Google lo valida Google a través de Firebase.</p>' +
      '<div class="row-actions center"><button class="btn ghost small" data-act="guest">Seguir como invitado</button></div>' +
      '</div>';

    document.body.appendChild(overlay);

    var form = overlay.querySelector('[data-role="form"]');
    var msg = overlay.querySelector('[data-role="msg"]');
    var emailEl = overlay.querySelector('[data-role="email"]');
    var passEl = overlay.querySelector('[data-role="password"]');
    var nameEl = overlay.querySelector('[data-role="name"]');
    var submit = overlay.querySelector('[data-role="submit"]');
    var googleSlot = overlay.querySelector('[data-role="google"]');
    var tabs = overlay.querySelectorAll('[data-mode]');

    function say(text, isError) {
      msg.innerHTML = text ? '<p class="' + (isError ? 'error' : 'status-ok') + '">' + esc(text) + '</p>' : '';
    }
    function setMode(m) {
      mode = m;
      tabs.forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-mode') === m); });
      overlay.querySelector('[data-role="name-row"]').classList.toggle('hidden', m !== 'register');
      submit.textContent = m === 'register' ? 'Crear mi cuenta' : 'Entrar';
      passEl.setAttribute('autocomplete', m === 'register' ? 'new-password' : 'current-password');
      say('');
    }
    tabs.forEach(function (t) {
      t.addEventListener('click', function () { setMode(t.getAttribute('data-mode')); });
    });

    function finish(user) {
      close();
      if (onDone) onDone(user);
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (busy) return;
      busy = true;
      submit.disabled = true;
      say('');
      try {
        var user = mode === 'register'
          ? await accounts.register(nameEl.value, emailEl.value, passEl.value)
          : await accounts.login(emailEl.value, passEl.value);
        finish(user);
      } catch (err) {
        say(err instanceof Error ? err.message : 'Algo salió mal.', true);
      } finally {
        busy = false;
        submit.disabled = false;
      }
    });

    overlay.querySelector('[data-act="close"]').addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    overlay.querySelector('[data-act="guest"]').addEventListener('click', function () {
      accounts.setSession(accounts.guestUser().id);
      finish(accounts.guestUser());
    });

    /* --- Google (Firebase) ---
       El botón abre la ventana oficial de cuentas de Google.
       La configuración vive en js/google-config.js. */
    var G_LOGO =
      '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.16 7.09-10.28 7.09-17.65z"/>' +
      '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
      '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
      '</svg>';

    function firebaseAuth() {
      return global.Gambito.firebaseAuth || null;
    }

    function paintGoogle() {
      googleSlot.innerHTML = '';
      var fa = firebaseAuth();
      var configured = fa && fa.hasConfig();
      googleSlot.innerHTML =
        '<button class="btn google-btn" data-act="google" type="button">' + G_LOGO +
        'Continuar con Google</button>';
      googleSlot.querySelector('[data-act="google"]').addEventListener('click', async function () {
        say('');
        if (!configured) {
          say('El inicio con Google todavía no está disponible.', true);
          return;
        }
        try {
          var profile = await fa.signInWithGoogle();
          if (!profile) return;
          if (!profile.email) {
            say('Google no devolvió un correo válido.', true);
            return;
          }
          finish(accounts.upsertGoogleUser(profile));
        } catch (err) {
          var code = err && err.code ? String(err.code) : '';
          var text = 'No se pudo abrir la ventana de Google. Inténtalo de nuevo.';
          if (code === 'auth/unauthorized-domain') text = 'Este dominio no está autorizado para entrar con Google.';
          else if (code === 'auth/operation-not-allowed') text = 'El inicio con Google no está activo todavía.';
          else if (code === 'auth/popup-blocked') text = 'Tu navegador bloqueó la ventana de Google. Permítela e inténtalo de nuevo.';
          say(text, true);
        }
      });
    }
    paintGoogle();

    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    overlay._onKey = onKey;
    setTimeout(function () { emailEl.focus(); }, 50);
  }

  function close() {
    var el = document.querySelector('[data-role="account-modal"]');
    if (el) {
      if (el._onKey) document.removeEventListener('keydown', el._onKey);
      el.remove();
    }
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.accountUI = { open: open, close: close };
})(window);
