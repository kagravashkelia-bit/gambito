/* Configuración de Firebase del proyecto gambito.
   Pega aquí tu firebaseConfig (es pública). */
(function (global) {
  'use strict';

  var firebaseConfig = {
    apiKey: "AIzaSyCS3ZoQUKGdFN04oCMwQAEd0UqR4gMV_0w",
    authDomain: "gambito-86abb.firebaseapp.com",
    projectId: "gambito-86abb",
    storageBucket: "gambito-86abb.firebasestorage.app",
    messagingSenderId: "838625171685",
    appId: "1:838625171685:web:01f23e4782156d44f8dc0c",
    measurementId: "G-X946K9HE83"
  };

  global.Gambito = global.Gambito || {};
  global.Gambito.googleConfig = {
    firebaseConfig: firebaseConfig
  };
})(window);
