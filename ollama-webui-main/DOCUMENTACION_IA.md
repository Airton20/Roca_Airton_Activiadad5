# Asistente de chat con Ollama — Documentación

## 1. Análisis previo del proyecto

- **Framework:** Vue `3.5.13` con Vite `6.3.5`. El `App.vue` original usaba **Options API**; el nuevo componente usa `<script setup>` (Composition API), disponible en la misma versión de Vue.
- **Estado global / rutas:** no hay Vue Router ni Pinia instalados, por lo que el componente se integró directamente en `App.vue` como vista principal (opción indicada para proyectos sin router).
- **Estilos:** sin Tailwind. El diseño existente se basaba en variables CSS globales: paleta crema/teal/naranja (`--bg: #f6f4ef`, `--surface: #fffdf8`, `--primary: #0b7a75`, `--accent: #e17a28`, `--line: #dccfbc`, `--text: #262322`), tipografías **Manrope** e **IBM Plex Mono**, tarjetas con borde `1px`, esquinas `12–18px`, sombras suaves y fondo con gradientes radiales. Todo eso se reutilizó.
- **Modelo instalado:** se ejecutó `ollama list` y el modelo disponible es `qwen2.5-coder:1.5b`.

## 2. Qué se hizo

- Se creó el componente `ChatAsistente.vue` con:
  - Campo de texto + botón **Enviar**; `Enter` envía y `Shift + Enter` inserta salto de línea.
  - Burbujas diferenciadas para usuario y asistente.
  - Scroll automático al último mensaje / indicador de escritura.
  - Indicador **“escribiendo”** con tres puntos animados mientras espera la respuesta; el input y el botón quedan deshabilitados durante la petición.
  - Historial de la sesión enviado completo en cada petición (`messages`) para conservar contexto.
  - Prompt de sistema con identidad dinámica: al preguntar qué IA es, responde exactamente `ollama qwen2.5-coder:1.5b`.
  - Botón **Tema** en la cabecera que recorre 5 paletas: **Claro**, **Oscuro**, **Menta**, **Lavanda** y **Melocotón**. Cambia todos los colores (fondo, tarjeta, burbujas, inputs, botones y estados de error) mediante variables CSS y guarda la preferencia en `localStorage`.
  - Botón **Limpiar conversación** que reinicia el historial y el estado de error.
  - Manejo de errores con `try/catch/finally`:
    - Fallo de red / Ollama apagado: `No se pudo conectar con Ollama. Verifica que esté en ejecución (ollama serve).`
    - HTTP `404`: mensaje específico de modelo no encontrado con `ollama list`.
    - Otros errores HTTP: código y detalle devuelto por Ollama.
    - Respuesta JSON inválida o vacía: mensaje específico.
    - `finally` siempre libera el estado de carga para no bloquear la interfaz.
- La petición se hace con `fetch` a `${VITE_OLLAMA_URL}/api/chat` con body:
  ```json
  { "model": "qwen2.5-coder:1.5b", "messages": [...], "stream": false }
  ```
  y se lee la respuesta en `data.message.content`.
- Se configuró un **proxy same-origin en Vite** (`/api/chat` → `http://127.0.0.1:11434/api/chat`) que además elimina la cabecera `Origin` para evitar el `403` de CORS de Ollama. Así el navegador trabaja contra `http://172.25.4.240:8080/api/chat` sin problemas de CORS y funciona también desde otros equipos de la red.
- Se reutilizó el lenguaje visual existente y se añadieron estilos responsive (móvil y escritorio), foco visible con `:focus-visible`, buen contraste y soporte `prefers-reduced-motion`.

## 3. Archivos creados o modificados

| Acción | Archivo |
| --- | --- |
| Creado | `frontend/vue-app/src/components/ChatAsistente.vue` |
| Modificado | `frontend/vue-app/src/App.vue` (ahora renderiza `ChatAsistente`) |
| Modificado | `frontend/vue-app/src/assets/main.css` (tokens de diseño, temas claro/oscuro/menta/lavanda/melocotón, tipografía y fondo reutilizados del diseño original) |
| Modificado | `frontend/vue-app/vite.config.js` (servidor en `0.0.0.0:8080`, proxy `/api/chat` → Ollama y se eliminó el arranque automático del backend FastAPI que ya no se usa) |
| Modificado | `frontend/vue-app/.env` (`VITE_OLLAMA_URL`, `VITE_OLLAMA_MODEL`) |
| Creado | `DOCUMENTACION_IA.md` |

> El backend FastAPI y sus archivos (`backend/`, `requirements.txt`, etc.) no se modificaron.

### Variables de entorno utilizadas (`frontend/vue-app/.env`)

```env
VITE_OLLAMA_URL=http://172.25.4.240:8080
VITE_OLLAMA_MODEL=qwen2.5-coder:1.5b
```

- `VITE_OLLAMA_URL` es la URL base desde la que el frontend llama a `/api/chat`. Por defecto se usa `http://172.25.4.240:8080`, que a través del proxy de Vite llega al endpoint local de Ollama `http://127.0.0.1:11434/api/chat` (equivalente a `http://localhost:11434/api/chat`).
- El componente también tiene valores por defecto en código si las variables no existen: `http://172.25.4.240:8080` y `qwen2.5-coder:1.5b`.
- Para conexión **directa** a Ollama (sin proxy), cambia en `.env`:
  ```env
  VITE_OLLAMA_URL=http://localhost:11434
  ```
  y aplica la configuración de `OLLAMA_ORIGINS` de la sección siguiente.

## 4. Cómo ejecutar el proyecto

```bash
cd /home/airton/Documents/ollama-webui-main/frontend/vue-app
npm install        # solo si falta node_modules
npm run dev
```

Abre:

```text
http://172.25.4.240:8080
```

Compilar para producción (opcional):

```bash
npm run build
```

## 5. Cómo iniciar Ollama

Verificar que el modelo esté instalado y que Ollama responda:

```bash
ollama list
curl http://localhost:11434/api/tags
```

Si Ollama está como servicio systemd, normalmente ya está activo:

```bash
systemctl status ollama
sudo systemctl start ollama
```

Modo manual:

```bash
ollama serve
```

### CORS (solo si usas conexión directa `VITE_OLLAMA_URL=http://localhost:11434`)

Con el proxy integrado de Vite **no necesitas configurar CORS**. Si prefieres que el navegador llame directo a Ollama, arranca Ollama permitiendo el origen de la app:

```bash
OLLAMA_ORIGINS=http://172.25.4.240:8080,http://localhost:8080 ollama serve
```

Si usas systemd:

```bash
sudo systemctl edit ollama.service
```

Añade en el editor:

```ini
[Service]
Environment="OLLAMA_ORIGINS=http://172.25.4.240:8080,http://localhost:8080"
# Opcional: permite acceso directo desde otros equipos de la red
# Environment="OLLAMA_HOST=0.0.0.0"
```

Guarda y aplica:

```bash
sudo systemctl daemon-reload
sudo systemctl restart ollama
```

> Si accedes desde otro dispositivo y usas conexión directa, `localhost` apunta al dispositivo cliente; en ese caso usa `VITE_OLLAMA_URL=http://172.25.4.240:11434` y `OLLAMA_HOST=0.0.0.0`. Con el proxy actual no hace falta porque la petición sale del servidor Vite hacia `127.0.0.1:11434`.

## 6. Comandos y consulta de ejemplo para probar

1. Asegurar Ollama activo y la app levantada:
   ```bash
   systemctl status ollama
   cd /home/airton/Documents/ollama-webui-main/frontend/vue-app
   npm run dev
   ```
2. Abrir `http://172.25.4.240:8080`.
3. Verificar que el chip superior muestra `qwen2.5-coder:1.5b`.
4. Escribir esta consulta de ejemplo y pulsar **Enter**:
   ```text
   Responde en español y en una sola frase: ¿Qué es Vue 3?
   ```
   Para la evidencia se recomienda una consulta con respuesta más desarrollada:
   ```text
   Responde en español con tres puntos breves: ¿Qué diferencia hay entre ref y reactive en Vue 3?
   ```
5. Mientras responde debe verse el indicador `escribiendo` con tres puntos animados y el input/botón deshabilitados.
6. Enviar una segunda consulta para demostrar el historial, por ejemplo:
   ```text
   Dame un ejemplo de código corto de ref.
   ```
7. Pulsar **Limpiar conversación** para comprobar que el historial se reinicia.

Prueba de API por terminal (opcional):

```bash
curl -s -X POST http://172.25.4.240:8080/api/chat \
  -H "Content-Type: application/json" \
  -d '{"model":"qwen2.5-coder:1.5b","messages":[{"role":"user","content":"Responde solo: ok"}],"stream":false}'
```

## 7. Evidencia

> Reemplaza los marcadores de abajo pegando las capturas reales en `docs/evidencia/` con los nombres indicados (o cambia las rutas).

### Evidencia 1 — Consulta real respondida por el modelo

<!-- PEGAR CAPTURA AQUÍ: conversación con la consulta del usuario y la respuesta real del modelo, mostrando el chip qwen2.5-coder:1.5b -->

![Consulta real respondida por el modelo](docs/evidencia/consulta-real.png)

### Evidencia 2 — Indicador “escribiendo…” durante la solicitud

<!-- PEGAR CAPTURA AQUÍ: estado de carga con los tres puntos animados y los controles deshabilitados -->

![Indicador escribiendo durante la respuesta](docs/evidencia/escribiendo.png)

### Evidencia 3 — Historial de conversación y botón Limpiar conversación

<!-- PEGAR CAPTURA AQUÍ: dos intercambios en el historial y el botón Limpiar conversación visible -->

![Historial de conversación](docs/evidencia/historial.png)

### Evidencia 4 (opcional) — Estado de error controlado

<!-- PEGAR CAPTURA AQUÍ: mensaje de error específico (Ollama apagado o HTTP 404) con la interfaz desbloqueada -->

![Mensaje de error de Ollama](docs/evidencia/error.png)
