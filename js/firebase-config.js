// Configuración de Firebase (mismo proyecto que Mandado: project-v2-92d34).
//
// Copia apiKey y appId de: Consola de Firebase → ⚙ Configuración del proyecto → General →
// Tus apps → (app web) → "Configuración del SDK" → Config.
// Estos valores NO son secretos: lo que protege los datos son las reglas de la base
// (archivo database.rules.json). Mientras apiKey esté vacío, la app funciona solo en el teléfono.
export const firebaseConfig = {
  apiKey: '',
  authDomain: 'project-v2-92d34.firebaseapp.com',
  databaseURL: 'https://project-v2-92d34-default-rtdb.firebaseio.com',
  projectId: 'project-v2-92d34',
  appId: ''
};

// Versión del SDK que se carga desde el CDN de Google (igual que en Mandado).
export const SDK_VERSION = '12.18.0';

// Rama de la base donde viven los gastos: gastos/<uid del usuario>/...
export const ROOT = 'gastos';
