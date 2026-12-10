/* Inicio de sesión con Google vía Firebase Authentication.
   Firebase crea solo el Client ID de Google al activar el proveedor
   Google en la consola, así que el desarrollador solo pega su
   `firebaseConfig` en js/google-config.js (una vez) y a partir de ahí
   cualquier visitante pulsa «Continuar con Google» y se le abre
   directamente la ventana oficial de cuentas de Google (popup).
   Sin config, esta capa no hace nada y la ventana de cuentas muestra
   la guía de instalación única. */
(function (global) {
  'use strict';

  var CDN = 'https://www.gstatic.com/firebasejs/10.12.5/';
  var appPromise = null;

  function config() {
    var c = global.Gambito && global.Gambito.googleConfig;
    var cfg = c && c.firebaseConfig;
    if (!cfg || !cfg.apiKey || !cfg.authDomain || !cfg.projectId) return null;
    return cfg;
  }

  function loadModule(name) {
    // Carga un módulo ES de Firebase desde el CDN oficial.
    return import(CDN + name);
  }

  function app() {
    if (appPromise) return appPromise;
    var cfg = config();
    if (!cfg) return Promise.resolve(null);
    appPromise = (async function () {
      var appMod = await loadModule('firebase-app.js');
      var authMod = await loadModule('firebase-auth.js');
      var app = appMod.initializeApp(cfg);
      var auth = authMod.getAuth(app);
      return { app: app, auth: auth, authMod: authMod };
    })().catch(function (err) {
      appPromise = null;
      throw err;
    });
    return appPromise;
  }

  /* Abre la ventana de cuentas de Google y devuelve el perfil.
     Resuelve null si el usuario la cierra o cancela el popup.
     Devuelve { name, email, picture, sub } listo para
     accounts.upsertGoogleUser(). */
  async function signInWithGoogle() {
    var ctx = await app();
    if (!ctx) return null;
    var provider = new ctx.authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    var result;
    try {
      result = await ctx.authMod.signInWithPopup(ctx.auth, provider);
    } catch (err) {
      var code = err && err.code ? String(err.code) : '';
      if (code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request' ||
          code === 'auth/user-cancelled') {
        return null;
      }
      throw err;
    }
    var u = (result && result.user) || {};
    return {
      name: u.displayName || '',
      email: u.email || '',
      picture: u.photoURL || '',
      sub: u.uid || '',
      email_verified: u.emailVerified === true
    };
  }

  /* ¿Hay ya una configuración de Firebase embebida en el proyecto? */
  function hasConfig() {
    return !!config();
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.firebaseAuth = {
    hasConfig: hasConfig,
    signInWithGoogle: signInWithGoogle
  };
})(window);
