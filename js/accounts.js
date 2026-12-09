/* Cuentas de usuario de Gambito (en este dispositivo).
   - Registro / inicio de sesión con correo + contraseña (hash SHA-256 con
     sal; nunca se guarda la contraseña en claro).
   - Cuenta de Google: vía Firebase Authentication (js/firebase-auth.js +
     js/google-config.js). El desarrollador pega su firebaseConfig una sola
     vez en el proyecto y, desde entonces, cualquier visitante pulsa
     «Continuar con Google» y se le abre directamente la ventana de cuentas
     de Google. Sin config embebida, la ventana de cuentas muestra la guía
     de instalación única. (Se conservan las funciones GIS antiguas como
     compatibilidad, pero la UI ya no las usa.)
   - Cada cuenta tiene su propio perfil/progreso/partidas analizadas,
     con claves por usuario en localStorage. Las claves antiguas
     (gambito.profile.v1 / gambito.progress.v1) se migran a la cuenta
     «Invitado» la primera vez.
   - Sesión persistente: gambito.session.v1. Cerrar sesión no borra datos. */
(function (global) {
  'use strict';

  var USERS_KEY = 'gambito.users.v1';
  var SESSION_KEY = 'gambito.session.v1';
  var GOOGLE_CID_KEY = 'gambito.googleClientId';
  var LEGACY_PROFILE_KEY = 'gambito.profile.v1';
  var LEGACY_PROGRESS_KEY = 'gambito.progress.v1';

  function readUsers() {
    try {
      var raw = localStorage.getItem(USERS_KEY);
      var users = raw ? JSON.parse(raw) : [];
      return Array.isArray(users) ? users : [];
    } catch (e) { return []; }
  }
  function writeUsers(users) {
    try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch (e) {}
  }
  function findUser(idOrEmail) {
    var q = String(idOrEmail || '').toLowerCase();
    return readUsers().find(function (u) {
      return u.id === idOrEmail || (u.email && u.email.toLowerCase() === q);
    }) || null;
  }
  function saveUser(user) {
    var users = readUsers();
    var idx = users.findIndex(function (u) { return u.id === user.id; });
    if (idx >= 0) users[idx] = user; else users.push(user);
    writeUsers(users);
  }
  function uid() {
    return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /* ---------- claves de datos por cuenta ---------- */
  function profileKey(userId) { return 'gambito.profile.' + userId; }
  function progressKey(userId) { return 'gambito.progress.' + userId; }
  function gamesKey(userId) { return 'gambito.games.' + userId; }
  function analysesKey(userId) { return 'gambito.analyses.' + userId; }

  function migrateLegacy(userId) {
    try {
      var p = localStorage.getItem(LEGACY_PROFILE_KEY);
      if (p && !localStorage.getItem(profileKey(userId))) localStorage.setItem(profileKey(userId), p);
      var g = localStorage.getItem(LEGACY_PROGRESS_KEY);
      if (g && !localStorage.getItem(progressKey(userId))) localStorage.setItem(progressKey(userId), g);
    } catch (e) {}
  }

  function guestUser() {
    var existing = findUser('invitado');
    if (existing) return existing;
    var user = {
      id: 'invitado', name: 'Invitado', email: '', provider: 'guest',
      createdAt: Date.now()
    };
    saveUser(user);
    migrateLegacy(user.id);
    return user;
  }

  /* ---------- sesión ---------- */
  function currentUser() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return guestUser();
      var sess = JSON.parse(raw);
      var user = findUser(sess.userId);
      return user || guestUser();
    } catch (e) { return guestUser(); }
  }
  function setSession(userId) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: userId, at: Date.now() })); } catch (e) {}
  }
  function logout() {
    // Vuelve a la cuenta Invitado (conserva las cuentas registradas).
    setSession(guestUser().id);
    if (global.google && global.google.accounts && global.google.accounts.id) {
      try { global.google.accounts.id.disableAutoSelect(); } catch (e) {}
    }
  }

  /* ---------- contraseñas (hash con sal, SHA-256) ---------- */
  async function hashPassword(password, salt) {
    var data = salt + ':' + password;
    if (global.crypto && global.crypto.subtle) {
      var buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('00' + b.toString(16)).slice(-2);
      }).join('');
    }
    // Fallback simple (entornos sin crypto.subtle): FNV-1a + repetición.
    var h = 2166136261;
    var s = data + data;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return 'fnv' + h.toString(16);
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  async function register(name, email, password) {
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    if (name.length < 2) throw new Error('Escribe tu nombre (mínimo 2 letras).');
    if (!validateEmail(email)) throw new Error('Escribe un correo válido, p. ej. tu@correo.com.');
    if (String(password || '').length < 6) throw new Error('La contraseña necesita al menos 6 caracteres.');
    if (findUser(email)) throw new Error('Ya existe una cuenta con ese correo. Inicia sesión.');
    var salt = uid();
    var user = {
      id: uid(), name: name, email: email, provider: 'local',
      salt: salt, passHash: await hashPassword(password, salt),
      createdAt: Date.now()
    };
    saveUser(user);
    migrateLegacy(user.id);
    setSession(user.id);
    return user;
  }

  async function login(email, password) {
    email = String(email || '').trim().toLowerCase();
    var user = findUser(email);
    if (!user || user.provider === 'google') {
      if (user && user.provider === 'google') {
        throw new Error('Esta cuenta es de Google: entra con el botón de Google.');
      }
      throw new Error('No existe una cuenta con ese correo.');
    }
    var hash = await hashPassword(password, user.salt);
    if (hash !== user.passHash) throw new Error('Contraseña incorrecta.');
    setSession(user.id);
    migrateLegacy(user.id);
    return user;
  }

  /* ---------- Google (GIS) ---------- */
  function googleClientId() {
    try { return localStorage.getItem(GOOGLE_CID_KEY) || ''; } catch (e) { return ''; }
  }
  function setGoogleClientId(cid) {
    try { localStorage.setItem(GOOGLE_CID_KEY, String(cid || '').trim()); } catch (e) {}
  }

  function decodeJwtPayload(token) {
    try {
      var part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      var json = decodeURIComponent(escape(atob(part)));
      return JSON.parse(json);
    } catch (e) { return null; }
  }

  /* Crea (o recupera) la cuenta local a partir del perfil verificado por
     GIS. OJO: en esta app 100% local el id_token solo se decodifica para
     mostrar nombre/correo; un despliegue real debe verificarlo en servidor. */
  function upsertGoogleUser(payload) {
    var email = String(payload.email || '').toLowerCase();
    var existing = email ? findUser(email) : null;
    if (existing) {
      existing.provider = 'google';
      existing.googleSub = payload.sub || '';
      if (payload.name && !existing.name) existing.name = payload.name;
      saveUser(existing);
      setSession(existing.id);
      migrateLegacy(existing.id);
      return existing;
    }
    var user = {
      id: uid(),
      name: payload.name || email.split('@')[0] || 'Jugador',
      email: email,
      provider: 'google',
      googleSub: payload.sub || '',
      picture: payload.picture || '',
      createdAt: Date.now()
    };
    saveUser(user);
    setSession(user.id);
    migrateLegacy(user.id);
    return user;
  }

  var gisLoading = null;
  function loadGoogleScript() {
    if (global.google && global.google.accounts && global.google.accounts.id) {
      return Promise.resolve();
    }
    if (gisLoading) return gisLoading;
    gisLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { gisLoading = null; reject(new Error('No se pudo cargar el servicio de Google.')); };
      document.head.appendChild(s);
    });
    return gisLoading;
  }

  /* Inicializa GIS y pinta el botón oficial en `container`.
     onUser(payload) se llama con el perfil decodificado del id_token. */
  async function renderGoogleButton(container, onUser, onError) {
    var cid = googleClientId();
    if (!cid) throw new Error('Falta el Client ID de Google (configúralo en esta ventana).');
    await loadGoogleScript();
    container.innerHTML = '';
    global.google.accounts.id.initialize({
      client_id: cid,
      callback: function (response) {
        var payload = decodeJwtPayload(response.credential || '');
        if (!payload || !payload.email) {
          if (onError) onError(new Error('Google no devolvió un perfil válido.'));
          return;
        }
        onUser(payload);
      },
      auto_select: false,
      cancel_on_tap_outside: true
    });
    global.google.accounts.id.renderButton(container, {
      type: 'standard', theme: 'outline', size: 'large',
      text: 'continue_with', shape: 'pill', width: 320
    });
  }

  /* Abre directamente la ventana de cuentas de Google (debe llamarse
     tras renderGoogleButton, que deja GIS inicializado con el callback). */
  async function promptGoogle() {
    await loadGoogleScript();
    var id = global.google && global.google.accounts && global.google.accounts.id;
    if (id && id.prompt) id.prompt();
  }

  /* ---------- acceso a datos por cuenta (para storage.js) ---------- */
  var data = {
    profileKey: profileKey,
    progressKey: progressKey,
    gamesKey: gamesKey,
    analysesKey: analysesKey,
    loadProfile: function (userId) {
      try {
        var raw = localStorage.getItem(profileKey(userId));
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    saveProfile: function (userId, profile) {
      try { localStorage.setItem(profileKey(userId), JSON.stringify(profile)); } catch (e) {}
    },
    loadGames: function (userId) {
      try {
        var raw = localStorage.getItem(gamesKey(userId));
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    },
    saveGames: function (userId, games) {
      try { localStorage.setItem(gamesKey(userId), JSON.stringify(games.slice(0, 60))); } catch (e) {}
    },
    loadAnalyses: function (userId) {
      try {
        var raw = localStorage.getItem(analysesKey(userId));
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    },
    saveAnalyses: function (userId, list) {
      try { localStorage.setItem(analysesKey(userId), JSON.stringify(list.slice(0, 12))); } catch (e) {}
    }
  };

  global.Gambito = global.Gambito || {};
  global.Gambito.accounts = {
    currentUser: currentUser,
    setSession: setSession,
    logout: logout,
    register: register,
    login: login,
    guestUser: guestUser,
    users: readUsers,
    googleClientId: googleClientId,
    setGoogleClientId: setGoogleClientId,
    renderGoogleButton: renderGoogleButton,
    promptGoogle: promptGoogle,
    upsertGoogleUser: upsertGoogleUser,
    data: data,
    keys: { profile: profileKey, progress: progressKey, games: gamesKey, analyses: analysesKey }
  };
})(window);
