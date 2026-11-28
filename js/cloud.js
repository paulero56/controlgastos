// Conexión con Firebase: inicio de sesión (correo y contraseña) y Realtime Database.
// El SDK se carga con import() dinámico para que la app abra aunque no haya internet.
import { firebaseConfig, SDK_VERSION, ROOT } from './firebase-config.js';

const CDN = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`;
let A = null, R = null, auth = null, db = null, loading = null;

export const isConfigured = () => !!(firebaseConfig.apiKey && firebaseConfig.databaseURL);
export const isReady = () => !!(auth && db);

export function init() {
  if (!isConfigured()) return Promise.resolve(false);
  if (isReady()) return Promise.resolve(true);
  if (!loading) {
    loading = Promise.all([
      import(`${CDN}/firebase-app.js`),
      import(`${CDN}/firebase-auth.js`),
      import(`${CDN}/firebase-database.js`)
    ]).then(([appMod, authMod, dbMod]) => {
      const app = appMod.initializeApp(firebaseConfig);
      A = authMod; R = dbMod;
      auth = authMod.getAuth(app);
      try { auth.languageCode = 'es'; } catch (e) { /* opcional */ }
      db = dbMod.getDatabase(app);
      return true;
    }).catch(err => { loading = null; throw err; });
  }
  return loading;
}

/* ---------- Cuenta ---------- */

export const onAuth = cb => A.onAuthStateChanged(auth, cb);
export const currentUser = () => (auth ? auth.currentUser : null);
export const signIn = (email, pass) => A.signInWithEmailAndPassword(auth, email, pass);
export const signUp = (email, pass) => A.createUserWithEmailAndPassword(auth, email, pass);
export const resetPassword = email => A.sendPasswordResetEmail(auth, email);
export const signOut = () => A.signOut(auth);

export function authErrorText(e) {
  const code = (e && e.code) || '';
  const map = {
    'auth/invalid-credential': 'Correo o contraseña incorrectos.',
    'auth/invalid-login-credentials': 'Correo o contraseña incorrectos.',
    'auth/wrong-password': 'Correo o contraseña incorrectos.',
    'auth/user-not-found': 'No hay una cuenta con ese correo.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Entra con tu contraseña.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/invalid-email': 'Escribe un correo válido.',
    'auth/missing-password': 'Escribe tu contraseña.',
    'auth/network-request-failed': 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
    'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
    'auth/operation-not-allowed': 'El acceso con correo no está activado en Firebase (Authentication → Sign-in method).',
    'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La apiKey de Firebase no es válida (revisa js/firebase-config.js).',
    'auth/invalid-api-key': 'La apiKey de Firebase no es válida (revisa js/firebase-config.js).',
    'auth/user-disabled': 'Esta cuenta está desactivada.'
  };
  return map[code] || 'No se pudo completar. ' + (code ? `(${code})` : 'Inténtalo de nuevo.');
}

/* ---------- Base de datos: gastos/<uid>/... ---------- */

const refOf = (uid, path = '') => R.ref(db, `${ROOT}/${uid}${path ? '/' + path : ''}`);

// Escucha una colección; devuelve la función para dejar de escuchar.
export const watch = (uid, path, cb, onErr) => R.onValue(refOf(uid, path), snap => cb(snap.val()), onErr);
export const watchConnection = cb => R.onValue(R.ref(db, '.info/connected'), s => cb(s.val() === true));

export function write(uid, path, value) {
  return value === null || value === undefined ? R.remove(refOf(uid, path)) : R.set(refOf(uid, path), value);
}

export function read(uid, path, ms = 10000) {
  return Promise.race([
    R.get(refOf(uid, path)).then(s => s.val()),
    new Promise((_, rej) => setTimeout(() => rej(new Error('offline')), ms))
  ]);
}
