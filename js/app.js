/* Arranque y navegación de Gambito, en JavaScript puro.
   Sustituye a App.tsx y useProfile.ts: mismo shell (sidebar + vista actual),
   mismas claves de almacenamiento y mismo comportamiento. */
(function (global) {
  'use strict';

  var storage = global.Gambito.storage;
  var B = global.Gambito.bits;

  var NAV = [
    { id: 'dashboard', label: 'Mi perfil', icon: '♞' },
    { id: 'analysis', label: 'Análisis', icon: '🔬' },
    { id: 'clone', label: 'Mi clon', icon: '♛' },
    { id: 'tactics', label: 'Táctica', icon: '⚔' },
    { id: 'lessons', label: 'Lecciones', icon: '♜' },
    { id: 'progress', label: 'Progreso', icon: '♟' }
  ];

  var root = document.getElementById('root');
  var accounts = global.Gambito.accounts;
  var user = accounts.currentUser();
  var profile = storage.loadProfile();
  var progress = storage.loadProgress();
  var view = 'dashboard';
  var connecting = false;
  var currentCleanup = null;

  function refreshUserData() {
    user = accounts.currentUser();
    profile = storage.loadProfile();
    progress = storage.loadProgress();
  }

  function openAccountModal() {
    global.Gambito.accountUI.open(function () {
      var prevProfile = profile;
      refreshUserData();
      // Si la cuenta nueva no tiene perfil todavía pero ya había uno
      // (p. ej. el de invitado/demo), se conserva para no perder el hilo:
      // el perfil anterior pasa a ser de esta cuenta al conectar una
      // cuenta de Lichess/Chess.com. Sin perfil previo, se muestra la
      // pantalla de conexión.
      if (!profile && prevProfile) {
        profile = prevProfile;
        storage.saveProfile(profile);
      }
      render();
    });
  }

  function refreshProgress() {
    progress = storage.loadProgress();
  }

  function cleanup() {
    if (currentCleanup) {
      try { currentCleanup(); } catch (e) {}
      currentCleanup = null;
    }
  }

  function showConnect() {
    cleanup();
    window.scrollTo({ top: 0 });
    var handle = global.Gambito.connect.renderConnect(root, {
      hasProfile: !!profile,
      onCancel: profile ? function () {
        connecting = false;
        view = 'dashboard';
        render();
      } : null,
      onProfile: function (p) {
        profile = p;
        storage.saveProfile(p);
        connecting = false;
        view = 'dashboard';
        render();
      },
      onOpenAccount: openAccountModal
    });
    currentCleanup = handle.destroy;
  }

  function renderShell() {
    cleanup();
    window.scrollTo({ top: 0 });

    var avatarLetter = profile.displayName.slice(0, 1).toUpperCase();
    var navHtml = NAV.map(function (item) {
      var streak = item.id === 'tactics' && progress.streak > 1
        ? '<span class="nav-streak">🔥' + progress.streak + '</span>' : '';
      return '<button data-nav="' + item.id + '" class="' + (view === item.id ? 'active' : '') + '">' +
        '<span class="nav-icon">' + item.icon + '</span>' + B.escapeHtml(item.label) + streak + '</button>';
    }).join('');

    root.innerHTML =
      '<div class="app">' +
      '<aside class="sidebar">' +
      '<a class="brand" href="#" data-act="home"><span class="brand-mark">♞</span><span>Gambito<i>.</i></span></a>' +
      '<nav class="side-nav">' + navHtml + '</nav>' +
      '<div class="side-user"><span class="avatar">' + B.escapeHtml(avatarLetter) + '</span><div>' +
      '<strong>' + B.escapeHtml(profile.displayName) + '</strong>' +
      '<span>' + profile.rating + ' Elo · ' + B.escapeHtml(profile.platform) + '</span></div></div>' +
      '<div class="side-account">' +
      '<div class="side-account-line"><span class="muted">Sesión:</span> <strong>' + B.escapeHtml(user.name) + '</strong>' +
      (user.provider === 'google' ? ' <span class="badge badge-accent">Google</span>' : user.provider === 'local' ? ' <span class="badge">Correo</span>' : ' <span class="badge">Invitado</span>') +
      '</div>' +
      '<div class="side-account-actions">' +
      '<button class="btn ghost small" data-act="account">Mi cuenta</button>' +
      (user.provider !== 'guest' ? '<button class="btn ghost small" data-act="logout">Salir</button>' : '') +
      '</div></div>' +
      '<button class="btn ghost small" data-act="change-account">Cambiar cuenta</button>' +
      '</aside>' +
      '<main class="main" data-role="view"></main>' +
      '</div>';

    root.querySelector('[data-act="home"]').addEventListener('click', function (e) {
      e.preventDefault();
      navigate('dashboard');
    });
    root.querySelector('[data-act="change-account"]').addEventListener('click', function () {
      connecting = true;
      render();
    });
    var accountBtn = root.querySelector('[data-act="account"]');
    if (accountBtn) accountBtn.addEventListener('click', openAccountModal);
    var logoutBtn = root.querySelector('[data-act="logout"]');
    if (logoutBtn) logoutBtn.addEventListener('click', function () {
      accounts.logout();
      refreshUserData();
      if (!profile) { connecting = true; }
      render();
    });
    root.querySelectorAll('.side-nav [data-nav]').forEach(function (el) {
      el.addEventListener('click', function () { navigate(el.getAttribute('data-nav')); });
    });

    mountView();
  }

  function mountView() {
    var main = root.querySelector('[data-role="view"]');
    var actions = {
      onNavigate: navigate,
      onChangeAccount: function () { connecting = true; render(); },
      onProgress: function () {
        refreshProgress();
        renderShellNavOnly();
      },
      onOpenAccount: openAccountModal
    };

    if (view === 'dashboard') {
      global.Gambito.views.renderDashboard(main, profile, progress, actions);
    } else if (view === 'clone') {
      var handle = global.Gambito.views.renderClone(main, profile, actions);
      currentCleanup = handle && handle.destroy ? handle.destroy : null;
    } else if (view === 'tactics') {
      global.Gambito.views.renderTactics(main, profile, progress, actions);
    } else if (view === 'lessons') {
      global.Gambito.views.renderLessons(main, profile, progress, actions);
    } else if (view === 'progress') {
      global.Gambito.views.renderProgress(main, profile, progress);
    } else if (view === 'analysis') {
      var ah = global.Gambito.analysisView.renderAnalysisView(main, profile, actions);
      currentCleanup = ah && ah.destroy ? ah.destroy : null;
    }
  }

  function renderShellNavOnly() {
    // Actualiza la racha de la sidebar sin remontar la vista actual.
    var nav = root.querySelector('.side-nav');
    if (!nav) return;
    nav.querySelectorAll('[data-nav]').forEach(function (el) {
      var stale = el.querySelector('.nav-streak');
      if (stale) stale.remove();
      if (el.getAttribute('data-nav') === 'tactics' && progress.streak > 1) {
        var span = document.createElement('span');
        span.className = 'nav-streak';
        span.textContent = '🔥' + progress.streak;
        el.appendChild(span);
      }
    });
  }

  function navigate(next) {
    view = next;
    renderShell();
  }

  function render() {
    if (!profile || connecting) showConnect();
    else renderShell();
  }

  render();
})(window);
