# Cronómetro · Ultria Labs

Herramienta interna para medir cuánto lleva cada tarea de Ultria y compararlo con la estimación de ClickUp.

## Uso

```bash
cp .env.example .env     # opcional: CLICKUP_TOKEN y CLICKUP_SPACE_ID (o configuralos en la página)
node server.js           # o npm start
```

Abrí `http://localhost:4747`. No hace falta instalar nada: Node 20+ y cero dependencias.

- Elegí cliente, proyecto y una tarea pendiente de ClickUp, o escribí el nombre de una tarea libre.
- Iniciá el cronómetro. Pausá y continuá cuando lo necesites. Se registran los tramos y el tiempo en pausa.
- Con una tarea de ClickUp vinculada, ves el tiempo real acumulado contra el estimado.
- **Guardar y reiniciar** guarda la medición en el historial. **Descartar** reinicia sin guardar.
- Atajos: `Espacio` inicia o pausa, `Enter` guarda y reinicia.
- El historial se exporta a CSV.
- La pestaña muestra la tarea y el tiempo mientras medís (▶ en curso, ⏸ en pausa) y el nombre del sitio cuando no hay nada corriendo.

Abrir `index.html` directo (sin servidor) también funciona, pero sin ClickUp.

## ClickUp

`server.js` lee del space indicado en `CLICKUP_SPACE_ID` cada carpeta (un cliente) con sus listas (un proyecto) y todas las tareas y subtareas que **no están terminadas** (todo estado salvo los de tipo cerrado o hecho, como `hecho`). Solo lectura: nunca escribe en ClickUp.

- **Token y space (obligatorios):** cada persona los configura en la página con **Configurar**: pega su token personal, **Buscar spaces** lista los spaces que ese token ve y elige uno. Se guardan solo en ese navegador y se mandan en cada consulta (headers `X-ClickUp-Token` y `X-ClickUp-Space`); **Olvidar mis datos** los borra.
- **Local:** si la página no tiene nada configurado, `server.js` usa `CLICKUP_TOKEN` y `CLICKUP_SPACE_ID` del entorno o del `.env` de este repo (ver `.env.example`). No usa el token de ningún otro proyecto. El servidor escucha solo en `127.0.0.1` y rechaza pedidos con otro `Host`.
- Si falta el token o el space, o ClickUp los rechaza, la página abre la configuración con el error. El cronómetro sigue andando sin ClickUp.
- Con el `.env`, las tareas se guardan en memoria 5 minutos; **Actualizar** las vuelve a pedir. Con datos de la página no se cachea nada.
- El token personal de ClickUp no tiene permisos acotados (lee y escribe todo lo de esa cuenta). La herramienta solo lee, pero quien tenga acceso a ese navegador podría sacarlo: usá **Olvidar mis datos** en computadoras compartidas.
- Opcional: `CRONOMETRO_PORT` para otro puerto (por defecto 4747).
- Si una tarea padre no tiene estimación propia, se muestra la suma de sus subtareas pendientes.
- La lista se contrae y expande por jerarquía (flecha, o ← y → con el teclado). Al buscar se ve plana.

## Vercel

El sitio estático se sirve tal cual y `/api/clickup` lo atiende la función `api/clickup.js` (Node.js). La lectura de ClickUp está en `lib/clickup.js`, compartida con `server.js`. No hay build ni dependencias.

1. Importá el repo en Vercel (framework: **Other**, sin build command ni output directory).
2. Desplegá. **No hace falta ninguna variable de entorno.**
3. Cada persona que entra toca **Configurar**, pega su token, elige su space y ve sus propias tareas.

Notas:

- La función solo reenvía a ClickUp el token y el space que manda cada navegador: no los guarda, no cachea entre personas y **no lee ningún token del entorno**, así que un `CLICKUP_TOKEN` cargado por error en Vercel nunca queda expuesto.
- Token y space se validan (formato del token, space numérico) antes de llegar a ClickUp.
- El sitio lleva `noindex` y headers de seguridad (`vercel.json`). Como capa extra podés activar **Deployment Protection** en el proyecto.
- `.vercelignore` deja afuera `.env` y `server.js` en los deploys con la CLI.
- El historial vive en el navegador por dominio: lo que mediste en `localhost` no aparece en el dominio de Vercel. Exportá a CSV si necesitás moverlo.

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
- `server.js`: servidor local (sirve los archivos y `/api/clickup`, con los datos de la página o del `.env`)
- `api/clickup.js`: la misma API como función de Vercel, solo con los datos de cada persona
- `lib/clickup.js`: lectura de ClickUp, compartida por los dos
- `favicon.svg`: copia de `website/public/favicon.svg`; el logo del header es el de `website/src/components/ui/Logo.astro`

## Design system

Sigue el design system de Ultria (`Ultria/docs/brand`). Los tokens de `styles.css` son copia de `ultria-design-tokens.css`; si cambian allá, hay que actualizarlos acá.
