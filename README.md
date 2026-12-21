# Kárdex

Aplicación web con tres espacios: Soporte para plantillas, procesos y notas,
Universidad para materias, clases y entregas, y Personal para notas, compras
y mantenimiento de la moto. Supabase gestiona el acceso y los datos.

## Desarrollo local

1. Desde la raíz del repositorio, ejecuta `npx serve .` o `python -m http.server 8000`.
2. Abre la dirección que imprime el servidor e inicia sesión con una cuenta del proyecto de Supabase configurado en `app.js`.

`schema.sql` contiene la migración para el borrado en cascada de materias y las consultas de verificación de permisos. La migración requiere las tablas existentes de Kárdex.

La rama `main` se despliega en [Vercel](https://mikardex.vercel.app/).

Antes de desplegar los horarios de Universidad, ejecuta `horarios.sql` en el SQL Editor del proyecto de Supabase. Los bloques semanales se guardan por materia y aparecen en el calendario entre las fechas de inicio y fin del período.

Para habilitar la creación de secciones y páginas de Universidad, ejecuta `cuadernos.sql` en el SQL Editor del mismo proyecto. Cada materia tiene un cuaderno. Los apuntes existentes aparecen en **Apuntes de clase** y se pueden consultar, editar o copiar a una sección. Cada página nueva admite títulos, fuentes, listas y colores del editor de notas.

Para habilitar el enlace de carpeta por materia y registrar parciales desde los cuadernos, ejecuta `agenda-cuadernos.sql` en el mismo proyecto. Las actividades y evaluaciones existentes aparecen automáticamente en la agenda de su materia.

Antes de desplegar **Personal → Mi moto**, ejecuta `mantenimientos.sql`, `mantenimiento-kilometraje.sql`, `mantenimiento-seguimiento.sql` y `mantenimiento-programado.sql` en ese orden en el SQL Editor de Supabase. El panel fijo comparte el odómetro del garaje y muestra los plazos de aceite y filtro de aire. Cada cambio del panel requiere el kilometraje del servicio y su intervalo. Al guardar un cambio programado como realizado, el intervalo comienza en el kilometraje real que se registre.

Ejecuta después `moto-bitacora.sql` para guardar la última lectura del odómetro de cada día, en hora de Colombia, y habilitar los datos de repuestos y las fotos privadas de facturas.

## Uso

La interfaz se sirve como archivos estáticos. Si cambias las clases de Tailwind usadas en `index.html` o `app.js`, regenera la hoja de estilos con `npx tailwindcss@3.4.17 --content "index.html,app.js" --output glass-utilities.css`.

| Sección | Qué hace |
|---|---|
| Plantillas | Escribe `{{usuario}}`, `{{ticket}}`, etc. Al abrirla aparecen campos para rellenar y una vista previa en vivo. «Copiar texto» copia el resultado final. |
| Procesos | Un paso por línea. Se muestran como checklist con progreso. |
| Aprendizaje | Notas libres; una línea en blanco separa párrafos y los enlaces son clicables. |
| Fijadas | Entradas marcadas con el pin; siempre aparecen primero. |

## Atajos de teclado

| Tecla | Acción |
|---|---|
| `Ctrl K` / `⌘ K` | Buscar en el espacio activo |
| `N` | Nueva entrada |
| `/` | Filtrar la lista |
| `↑` / `↓` | Moverse entre entradas |
| `C` | Copiar la entrada abierta |
| `E` | Editar |
| `P` | Fijar / desfijar |
| `Ctrl Enter` | Guardar en el editor |
| `Esc` | Cerrar |

## Copia de seguridad

Abre Configuración desde tu perfil y elige **Exportar** en **Respaldo de datos**.
La copia JSON incluye Soporte, Universidad y Personal, con el kilometraje, la
bitácora, el historial de mantenimiento, la lista de compras y los cuadernos de Universidad. Los documentos
de OneDrive y Drive se respaldan mediante sus enlaces. Las fotos de facturas
se conservan en el almacenamiento privado y la copia JSON guarda sus referencias
para restaurarlas en la misma cuenta.

**Importar** acepta copias de las versiones 2, 3, 4 y 5. Actualiza los registros que
coinciden con la copia y conserva los demás. Si el respaldo contiene el estado de
la moto, actualiza el registro de la moto actual.

## Mi moto

En **Personal → Mi moto**, el resumen reúne el odómetro, los servicios y los avisos de los próximos 30 días o 500 km. Los avisos se consultan dentro de la página. En celular, el selector de sección permite cambiar de vista.

- **Garaje** guarda la ficha de la moto. **Viajes** permite adjuntar una foto por recorrido.
- **Combustible** calcula km/L entre llenados completos, incluidas las cargas parciales intermedias. Las lecturas de tanqueadas no sustituyen el odómetro diario.
- **Finanzas** suma las tanqueadas, las compras realizadas, las revisiones, los mantenimientos realizados y los gastos adicionales del viaje. Registra cada gasto una sola vez. Si un mantenimiento no tiene fecha, se usa la de creación. El costo por kilómetro divide los gastos del mes entre el recorrido registrado. **Estadísticas** cubre seis meses.
- **Mantenimiento** conserva el historial previo y añade revisiones por componente. Al registrar una nueva revisión del mismo componente se reemplaza el aviso anterior. **Documentos** y **Recordatorios** admiten plazos propios.

La ampliación utiliza registros de `kx_personal` con categoría reservada `Kárdex · Mi moto · v1`. Se separan al cargar y se reincorporan al exportar. Las imágenes se guardan en el depósito privado de moto con prefijo de usuario y nombre `garage-UUID`. El respaldo JSON contiene sus rutas, no los archivos. No se necesitan nuevas migraciones si ya está instalada la bitácora.

### Compras y vida útil

En **Mi moto → Compras**, registra una pieza por ficha. Puedes empezar en Por comprar, Comprado o Instalado. Los registros anteriores conservan el estado pendiente o comprado. El precio cuenta en Finanzas el día de la compra y la mano de obra adicional el día de la instalación. Evita duplicar estos gastos en Mantenimiento.

La meta suma el odómetro al instalar y la duración estimada que introduzcas. El resumen destaca las piezas a las que les quedan 500 km o menos según el odómetro de la moto. Registra el retiro al sustituir la pieza para cerrar el aviso y guardar la duración real. Crea otra ficha para el repuesto nuevo.

Las instalaciones aparecen en el historial de Mantenimiento con la marca Compras, incluso si ya se retiró el repuesto. La ficha se genera al leer la compra. Editar compra modifica el registro original y no crea otro gasto ni aviso. Volver al estado Comprado retira la instalación del historial. Los mantenimientos manuales existentes se conservan.

En Categoría, elige **+ Crear categoría** y escribe el nombre. Al guardar, queda disponible en la cuenta incluso si luego eliminas esa compra. El respaldo incluye las categorías personalizadas.
