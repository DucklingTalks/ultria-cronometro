# Cronómetro · Ultria Labs

Herramienta interna para medir cuánto lleva cada tarea de Ultria y compararlo con la estimación de ClickUp.

## Uso

```bash
cp .env.example .env     # poné tu CLICKUP_TOKEN (o definilo como variable de entorno)
node server.js           # o npm start
```

Abrí `http://localhost:4747`. No hace falta instalar nada: Node 18+ y cero dependencias.

- Elegí cliente, proyecto y una tarea pendiente de ClickUp, o escribí el nombre de una tarea libre.
- Iniciá el cronómetro. Pausá y continuá cuando lo necesites. Se registran los tramos y el tiempo en pausa.
- Con una tarea de ClickUp vinculada, ves el tiempo real acumulado contra el estimado.
- **Guardar y reiniciar** guarda la medición en el historial. **Descartar** reinicia sin guardar.
- Atajos: `Espacio` inicia o pausa, `Enter` guarda y reinicia.
- El historial se exporta a CSV.
- La pestaña muestra la tarea y el tiempo mientras medís (▶ en curso, ⏸ en pausa) y el nombre del sitio cuando no hay nada corriendo.

Abrir `index.html` directo (sin servidor) también funciona, pero sin ClickUp.

## ClickUp

`server.js` lee del space **Ultria Labs** cada carpeta (un cliente) con sus listas (un proyecto) y todas las tareas y subtareas que **no están terminadas** (todo estado salvo los de tipo cerrado o hecho, como `hecho`). Solo lectura: nunca escribe en ClickUp.

- **Token:** la variable de entorno `CLICKUP_TOKEN` o, si no está, el `.env` de este repo. No usa el token de ningún otro proyecto. Sin token, el servidor y la página muestran un error y el cronómetro sigue andando sin ClickUp.
- El token se queda en el servidor local: el navegador nunca lo recibe. El servidor escucha solo en `127.0.0.1` y rechaza pedidos con otro `Host`.
- Las tareas se guardan en memoria 5 minutos; **Actualizar** las vuelve a pedir.
- Opcional: `CLICKUP_SPACE_ID` para otro space, `CRONOMETRO_PORT` para otro puerto (por defecto 4747).
- Si una tarea padre no tiene estimación propia, se muestra la suma de sus subtareas pendientes.

## CSV y planilla de horas

Las primeras cuatro columnas del CSV coinciden con la tabla `## Registro` de `docs/seguimiento/horas.md` del repo del cliente (ver `Ultria/tools/clickup-project/README.md`, sección `horas.js`):

| Columna | Valor |
| --- | --- |
| Fecha | `DD/MM/AAAA`, día de inicio de la medición |
| Sub punto | `A / <sub punto>` para tareas de un servicio (o `A` para el servicio entero); `Fuera de estimación: <tarea>` para los pendientes. Vacío en tareas libres |
| Horas | Con coma decimal (`1,25`) |
| Nota | Vacía, para completar |

Después vienen `Cliente`, `Proyecto`, `Tarea`, `ID ClickUp`, `Estimado (h)` y el detalle de la medición (inicio, fin, duración, pausas). Para cargar un proyecto, filtrá por `Cliente` y `Proyecto`, pasá las filas al registro y corré `horas.js` para regenerar el resumen de estimado contra real. Las tareas libres no tienen sub punto: asignales uno a mano o cargalas como `Fuera de estimación: …`.

## Datos

El historial se guarda en el `localStorage` del navegador (por origen: `localhost:4747` y `file://` tienen historiales distintos). Si borrás los datos del navegador, se pierde; exportá a CSV para conservarlo.

## Stack

HTML, CSS y JavaScript vanilla, sin dependencias. Las fuentes (Manrope e Inter) se cargan desde Google Fonts.

- `index.html`: estructura y textos
- `styles.css`: tokens del design system de Ultria y estilos
- `app.js`: cronómetro, historial, selector de ClickUp y CSV
- `server.js`: servidor local y lectura de ClickUp
- `favicon.svg`: copia de `website/public/favicon.svg`; el logo del header es el de `website/src/components/ui/Logo.astro`

## Design system

Sigue el design system de Ultria (`Ultria/docs/brand`). Los tokens de `styles.css` son copia de `ultria-design-tokens.css`; si cambian allá, hay que actualizarlos acá.
