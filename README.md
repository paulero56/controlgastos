# Control de Gastos

App para registrar ingresos y gastos, pensada para iPhone. Es una PWA (app web instalable): se agrega a la pantalla de inicio, abre a pantalla completa y funciona sin internet. Los datos se guardan en tu cuenta de Firebase (el mismo proyecto que Mandado) y se sincronizan en tiempo real entre tus dispositivos.

## Funciones

- **Ingresos y gastos** con categoría, fecha, nota y fotos de recibos o productos.
- **Calendario en la pantalla de inicio** con lo que entró y salió cada día, más el resumen del mes (ingresos, gastos, balance) y el saldo total.
- **Calculadora integrada** en el teclado del monto (suma, resta, multiplicación, división), y también como herramienta aparte.
- **Reportes interactivos** por semana, mes, año o rango de fechas: gráfica de dona por categoría, barras por día o mes, promedio diario de gasto y exportación a CSV.
- **Recordatorios y pagos recurrentes** (diario, semanal, mensual, anual, cada N periodos). Pueden quedar pendientes para registrarlos con un toque o registrarse solos. Cada recordatorio se puede agregar al Calendario del iPhone para recibir la notificación aunque la app esté cerrada.
- **Categorías personalizables**: nombre, ícono, color y orden. Al borrar una, sus movimientos pasan a otra.
- **Código PIN** de 4 dígitos (se guarda cifrado con SHA-256), con opción de cuándo pedirlo.
- **Más de 150 monedas** con formato a tu gusto: símbolo, posición, separador decimal y de miles, número de decimales.
- **Semana desde lunes o domingo.**
- **Respaldo y restauración** en un archivo `.json` (con o sin fotos) y **borrado total** de datos.
- **Cuenta con correo y contraseña** y sincronización en tiempo real entre dispositivos (Firebase). Sin internet sigue funcionando y sube los cambios al reconectar.
- Modo oscuro automático, búsqueda en todo el historial, deshacer al eliminar.

## Publicar en Netlify

1. En [app.netlify.com](https://app.netlify.com) elige **Add new site → Import an existing project → GitHub** y selecciona `paulero56/controlgastos`.
2. Deja **Build command** vacío y **Publish directory** como `.` (el archivo `netlify.toml` ya lo indica).
3. Pulsa **Deploy**. Cada `git push` a `main` vuelve a publicar la app.

## Conectar Firebase (una sola vez)

Se usa el proyecto de Mandado (`project-v2-92d34`). Los gastos van en su propia rama, `gastos/<usuario>`, y la lista de Mandado no se toca.

1. **Clave de API.** Consola de Firebase → ⚙ **Configuración del proyecto** → **General** → copia la **Clave de API web** y pégala en `apiKey` dentro de `js/firebase-config.js`. Esta clave no es secreta: lo que protege los datos son las reglas del paso 3.
2. **Inicio de sesión.** **Authentication** → **Comenzar** → **Método de inicio de sesión** → **Correo electrónico/contraseña** → **Habilitar** → **Guardar**.
3. **Reglas.** **Realtime Database** → **Reglas** → reemplaza todo por el contenido de `database.rules.json` → **Publicar**.
   - Mantienen `shoppingList` abierta, así que Mandado sigue funcionando igual.
   - Solo el dueño de cada cuenta puede leer o escribir `gastos/<su uid>`.
   - Si la misma base guarda datos de otra app, agrega su rama a las reglas antes de publicar; si no, esa app dejará de poder leer y escribir.
4. Sube el número de `VERSION` en `sw.js`, haz push y abre la app: te pedirá crear tu cuenta.

Mientras `apiKey` esté vacío, la app funciona solo en el teléfono, sin cuenta.

**Primera vez con cuenta:** si el teléfono ya tenía datos y la cuenta está vacía, se suben solos. Si la cuenta ya tiene datos, la app pregunta si quieres agregar los del teléfono.

## Instalar en el iPhone

1. Abre la dirección de Netlify en **Safari**.
2. Toca **Compartir** y luego **Agregar a inicio**.
3. Abre la app desde el ícono. Desde ahí funciona sin conexión.

## Tus datos

- **Con cuenta:** se guardan en Firebase (`gastos/<uid>`) y además en el teléfono (IndexedDB) para usarlos sin internet. Cada cambio entra a una cola local y sale de ella cuando Firebase lo confirma, así que nada se pierde si cierras la app sin conexión.
- Las fotos se reducen a 1400 px y se guardan en la misma base. Cada teléfono las descarga solo cuando las abres.
- Los recurrentes automáticos usan un identificador fijo por fecha, así que si dos teléfonos los registran a la vez no se duplican.
- El PIN, el tema y los avisos son de cada teléfono. La moneda, el inicio de semana y el saldo inicial viajan con la cuenta.
- Al **cerrar sesión** se borra la copia del teléfono; tus datos siguen en la cuenta.
- **Borrar todos los datos** con sesión iniciada borra también la cuenta en la nube (en todos tus dispositivos).
- Los respaldos `.json` (**Ajustes → Crear respaldo**) siguen disponibles y no incluyen el PIN.

## Publicar una actualización

Cuando cambies cualquier archivo, sube el número de `VERSION` en `sw.js` (por ejemplo `v1.1.1`). Al abrir la app, el iPhone descarga la nueva versión y muestra el aviso **Actualizar**.

## Probar en tu computadora

```bash
python3 -m http.server 8080
# abre http://localhost:8080
```

## Estructura

```
index.html            estructura y barra de pestañas
manifest.webmanifest  datos para instalarla como app
sw.js                 modo sin conexión
netlify.toml          configuración de Netlify
database.rules.json   reglas para Realtime Database
css/app.css           estilos (zonas seguras del iPhone, modo oscuro)
js/app.js             pantallas y acciones
js/state.js           datos, cálculos, recordatorios y respaldos
js/db.js              copia local en IndexedDB (y cola de cambios por subir)
js/cloud.js           conexión con Firebase (cuenta y base de datos)
js/firebase-config.js configuración del proyecto de Firebase
js/currency.js        monedas y formato de montos
js/dates.js           fechas y repeticiones
js/calc.js            calculadora
js/charts.js          gráficas
js/files.js           exportar archivos, fotos y eventos de calendario
js/icons.js           íconos y categorías iniciales
icons/                íconos de la app
```

## Límites conocidos

- Las apps web en iPhone no pueden programar notificaciones locales sin un servidor; por eso los recordatorios se avisan dentro de la app y, si quieres la notificación del sistema, con el evento del Calendario.
- El plan gratuito de Firebase (Spark) da 1 GB de almacenamiento en Realtime Database: alcanza para miles de fotos de recibos, pero no es ilimitado.
