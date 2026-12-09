/* Configuración de Google / Firebase — ARCHIVO DEL DESARROLLADOR.
   ---------------------------------------------------------------
   AQUÍ, Y SOLO AQUÍ, se pega la configuración de Firebase una vez.
   Esta configuración NO es secreta (las claves web de Firebase están
   pensadas para vivir en el navegador; la seguridad real la ponen las
   reglas de Firestore/Storage y el dominio autorizado).

   Pasos (una sola vez, ~2 minutos, gratis):
     1. Entra en https://console.firebase.google.com y pulsa
        «Crear un proyecto» (nombre libre, p. ej. «gambito»).
     2. En el proyecto: Autenticación → «Empezar» → pestaña
        «Sign-in method» → activa el proveedor «Google» → Guardar.
        (Firebase crea solo el Client ID de Google; no hay que tocar
        Google Cloud.)
     3. Engranaje del proyecto → «Configuración del proyecto» →
        «Tus aplicaciones» → Web (</>) → registra la app y copia el
        objeto `firebaseConfig` que te muestra.
     4. Pega ese objeto entre las llaves de `firebaseConfig` de abajo,
        guarda el archivo y sube la web. A partir de ahí, TODOS los
        visitantes verán un botón «Continuar con Google» que abre
        directamente la ventana de cuentas de Google.

   Mientras `firebaseConfig` siga vacío, la ventana de cuentas muestra
   esta misma guía al pulsar el botón de Google (solo lo necesita el
   desarrollador; los visitantes no tienen que hacer nada). */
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
