# Control de Gastos

App para registrar ingresos y gastos, pensada para iPhone. Es una PWA (app web instalable): se agrega a la pantalla de inicio, abre a pantalla completa y funciona sin internet. No necesita servidor ni base de datos: todo se guarda en el propio teléfono.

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
- Modo oscuro automático, búsqueda en todo el historial, deshacer al eliminar.

## Publicar en Netlify

1. En [app.netlify.com](https://app.netlify.com) elige **Add new site → Import an existing project → GitHub** y selecciona `paulero56/controlgastos`.
2. Deja **Build command** vacío y **Publish directory** como `.` (el archivo `netlify.toml` ya lo indica).
3. Pulsa **Deploy**. Cada `git push` a `main` vuelve a publicar la app.

## Instalar en el iPhone

1. Abre la dirección de Netlify en **Safari**.
2. Toca **Compartir** y luego **Agregar a inicio**.
3. Abre la app desde el ícono. Desde ahí funciona sin conexión.

## Tus datos

- Se guardan en el iPhone (IndexedDB), no en la nube. Si borras la app de la pantalla de inicio o los datos de Safari, se pierden.
- Haz respaldos desde **Ajustes → Crear respaldo** y guárdalos en Archivos o iCloud Drive. Con **Restaurar respaldo** los recuperas en otro teléfono.
- El PIN no se incluye en los respaldos.

## Publicar una actualización

Cuando cambies cualquier archivo, sube el número de `VERSION` en `sw.js` (por ejemplo `v1.0.1`). Al abrir la app, el iPhone descarga la nueva versión y muestra el aviso **Actualizar**.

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
css/app.css           estilos (zonas seguras del iPhone, modo oscuro)
js/app.js             pantallas y acciones
js/state.js           datos, cálculos, recordatorios y respaldos
js/db.js              almacenamiento en IndexedDB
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
- No hay sincronización entre dispositivos: se usa el respaldo para pasar los datos.
