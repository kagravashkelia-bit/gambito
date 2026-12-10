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
    return 'u' + randomToken(9);
  }
  function randomToken(bytes) {
    var arr = new Uint8Array(bytes);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(arr);
    } else {
      for (var i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.prototype.map.call(arr, function (b) {
      return ('00' + b.toString(16)).slice(-2);
    }).join('');
  }
  function timingSafeEqual(a, b) {
    a = String(a); b = String(b);
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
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
  /* La sesión guarda solo el userId (sin tokens) y caduca a los 30 días. */
  var SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  function currentUser() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return guestUser();
      var sess = JSON.parse(raw);
      if (sess.at && Date.now() - sess.at > SESSION_TTL_MS) {
        try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
        return guestUser();
      }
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
  var PBKDF2_ITERATIONS = 120000;
  async function hashPassword(password, salt, iterations) {
    if (!global.crypto || !global.crypto.subtle) {
      throw new Error('Este navegador no ofrece cifrado seguro para contraseñas. Usa HTTPS o un navegador actualizado.');
    }
    var enc = new TextEncoder();
    var key = await global.crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
    var bits = await global.crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(String(salt)), iterations: iterations || PBKDF2_ITERATIONS },
      key, 256
    );
    return Array.prototype.map.call(new Uint8Array(bits), function (b) {
      return ('00' + b.toString(16)).slice(-2);
    }).join('');
  }
  /* Hash antiguo (SHA-256 con sal): solo para migrar cuentas ya registradas. */
  async function legacyHash(password, salt) {
    var buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + password));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return ('00' + b.toString(16)).slice(-2);
    }).join('');
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  async function register(name, email, password) {
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    if (name.length < 2) throw new Error('Escribe tu nombre (mínimo 2 letras).');
    if (!validateEmail(email)) throw new Error('Escribe un correo válido, p. ej. tu@correo.com.');
    if (String(password || '').length < 8) throw new Error('La contraseña necesita al menos 8 caracteres.');
    if (findUser(email)) throw new Error('Ya existe una cuenta con ese correo. Inicia sesión.');
    var salt = randomToken(16);
    var user = {
      id: uid(), name: name, email: email, provider: 'local',
      salt: salt, passHash: 'pbkdf2$' + PBKDF2_ITERATIONS + '$' + salt + '$' + (await hashPassword(password, salt)),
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
    var stored = String(user.passHash || '');
    var ok = false;
    var legacy = stored.indexOf('pbkdf2$') !== 0;
    if (!legacy) {
      var parts = stored.split('$');
      ok = timingSafeEqual(await hashPassword(password, parts[2], parseInt(parts[1], 10) || PBKDF2_ITERATIONS), parts[3] || '');
    } else if (global.crypto && global.crypto.subtle) {
      ok = timingSafeEqual(await legacyHash(password, user.salt), stored);
    }
    if (!ok) throw new Error('Correo o contraseña incorrectos.');
    if (legacy) {
      // Migración transparente: se pasa el hash antiguo a PBKDF2.
      var ns = randomToken(16);
      user.salt = ns;
      user.passHash = 'pbkdf2$' + PBKDF2_ITERATIONS + '$' + ns + '$' + (await hashPassword(password, ns));
      saveUser(user);
    }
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

  /* Se conserva solo por compatibilidad: decodificar un JWT sin verificar
     su firma NO autentica a nadie. No usarlo para iniciar sesión. */
  function decodeJwtPayload(token) {
    try {
      var part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      var json = decodeURIComponent(escape(atob(part)));
      return JSON.parse(json);
    } catch (e) { return null; }
  }

  /* Crea (o recupera) la cuenta local a partir del perfil de Google
     devuelto por Firebase Authentication (auth.currentUser), nunca de un
     JWT decodificado a mano. Vincular a una cuenta local existente solo
     se permite si la cuenta de Google trae el correo verificado
     `email_verified` === true. (Las funciones GIS históricas de abajo ya
     no las usa la UI; se conservan solo por compatibilidad interna.) */
  function upsertGoogleUser(payload) {
    var email = String(payload.email || '').trim().toLowerCase();
    if (!email || !payload.sub) throw new Error('Google no devolvió un perfil válido.');
    if (payload.email_verified !== true) throw new Error('Google no ha verificado este correo. Prueba con otra cuenta.');
    var existing = email ? findUser(email) : null;
    if (existing && existing.provider !== 'guest') {
      if (existing.provider === 'google' && existing.googleSub && existing.googleSub !== payload.sub) {
        throw new Error('Esta dirección pertenece a otra cuenta de Google.');
      }
      existing.provider = 'google';
      existing.googleSub = payload.sub;
      if (payload.name && !existing.name) existing.name = payload.name;
      saveUser(existing);
      setSession(existing.id);
      migrateLegacy(existing.id);
      return existing;
    }
    var user = {
      id: uid(),
      name: String(payload.name || email.split('@')[0] || 'Jugador').slice(0, 80),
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

    /* Funciones GIS históricas: se retiran a propósito. El callback de GIS
     entregaba un id_token sin verificar al cliente; aceptarlo habría
     permitido abrir sesión con cualquier correo falsificando el JWT.
     El único inicio con Google válido es Firebase (js/firebase-auth.js). */
  function renderGoogleButton() {
    return Promise.reject(new Error('El inicio con Google usa Firebase; GIS ya no está disponible.'));
  }
  function promptGoogle() {
    return Promise.reject(new Error('El inicio con Google usa Firebase; GIS ya no está disponible.'));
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
    /* compatibilidad con código antiguo (sin Client ID propio: Firebase lo gestiona) */
    googleClientId: googleClientId,
    setGoogleClientId: setGoogleClientId,
    renderGoogleButton: renderGoogleButton,
    promptGoogle: promptGoogle,
    upsertGoogleUser: upsertGoogleUser,
    data: data,
    keys: { profile: profileKey, progress: progressKey, games: gamesKey, analyses: analysesKey }
  };
})(window);
