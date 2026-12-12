/* Configuración de Firebase del proyecto gambito.
   Pega aquí tu firebaseConfig (es pública). */
(function (global) {
  'use strict';

  var firebaseConfig = {
    // ← pega aquí tu firebaseConfig (apiKey, authDomain, projectId, ...)
  };

  global.Gambito = global.Gambito || {};
  global.Gambito.googleConfig = {
    firebaseConfig: firebaseConfig
  };
})(window);
