# Ollama WebUI — Asistente de chat local (Actividad 5)

Interfaz web mínima en **Vue 3 + Vite** que conversa con un modelo de IA ejecutado **localmente** mediante [Ollama](https://ollama.com/). El proyecto deriva del repositorio original y adapta el chat al diseño existente.

---

## 1. Proyecto base elegido y enlace al repositorio original

- **Proyecto base:** *Ollama WebUI* (interfaz FastAPI + Vue para modelos locales de Ollama).
- **Repositorio original:** https://github.com/wilmerm/ollama-webui
- **Repositorio de esta actividad:** https://github.com/Airton20/Roca_Airton_Activiadad5

Sobre la base original se integró un componente de chat con historial, estados de carga/error y un diseño en blanco y negro, manteniendo la estructura de carpetas (`backend/`, `frontend/vue-app/`).

---

## 2. Modelo de Ollama utilizado

- **Nombre y versión:** `qwen2.5-coder:1.5b`
- **Comando para descargarlo:**

```bash
ollama pull qwen2.5-coder:1.5b
```

- **Verificación de que está instalado:**

```bash
ollama list
```

El modelo se configura en `frontend/vue-app/.env` mediante `VITE_OLLAMA_MODEL` y también aparece como valor por defecto en `ChatAsistente.vue`.

---

## 3. Instrucciones de ejecución

### Paso 1 — Iniciar Ollama

Instala Ollama desde https://ollama.com/download y ejecútalo:

```bash
ollama serve
```

En Windows también puede iniciarse desde la aplicación de Ollama. Comprueba que responde:

```bash
curl http://localhost:11434/api/tags
```

Descarga el modelo (si aún no está):

```bash
ollama pull qwen2.5-coder:1.5b
```

### Paso 2 — Configurar el frontend

Crea/ajusta `frontend/vue-app/.env`:

```env
VITE_OLLAMA_URL=http://localhost:8080
VITE_OLLAMA_MODEL=qwen2.5-coder:1.5b
```

> `VITE_OLLAMA_URL` apunta al mismo origen de Vite; el proxy de `vite.config.js` redirige `/api/chat` a `http://127.0.0.1:11434/api/chat`. El valor anterior del proyecto era `http://172.25.4.240:8080` (IP de red).

### Paso 3 — Ejecutar el proyecto Vue

```bash
cd frontend/vue-app
npm install
npm run dev
```

Abre en el navegador:

```text
http://localhost:8080
```

### Opcional — backend FastAPI

El flujo principal usa el proxy de Vite y no necesita el backend. Si se quiere levantar la app completa:

```bash
pip install -r requirements.txt
npm run build     # dentro de frontend/vue-app
uvicorn backend.main:app --host 0.0.0.0 --port 7000
```

Luego abre `http://localhost:7000`.

---

## 4. Descripción de la integración

### Cómo se realizó la llamada a la API de Ollama

El componente realiza un `fetch` `POST` a `${VITE_OLLAMA_URL}/api/chat` con este cuerpo:

```json
{
  "model": "qwen2.5-coder:1.5b",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "..." }
  ],
  "stream": false
}
```

La respuesta se lee desde `data.message.content`. Se envía **todo el historial** de la sesión en cada petición para conservar el contexto, y se antepone un *system prompt* que define la identidad exacta del asistente: `ollama qwen2.5-coder:1.5b`.

El proxy configurado en `vite.config.js` redirige `/api/chat` hacia Ollama en el puerto `11434` y elimina las cabeceras `Origin` y `Referer` para evitar el rechazo por CORS.

### Componentes creados / modificados

| Archivo | Cambio |
| --- | --- |
| `frontend/vue-app/src/components/ChatAsistente.vue` | **Creado.** Chat completo: historial, envío, estados y estilos. |
| `frontend/vue-app/src/App.vue` | **Modificado.** Ahora renderiza `<ChatAsistente />` como vista principal. |
| `frontend/vue-app/src/assets/main.css` | **Modificado.** Tokens de diseño y temas claro/oscuro. |
| `frontend/vue-app/vite.config.js` | **Modificado.** Servidor en `0.0.0.0:8080` y proxy `/api/chat` → Ollama. Se quitó el arranque automático del backend FastAPI. |
| `frontend/vue-app/.env` | **Modificado.** `VITE_OLLAMA_URL` y `VITE_OLLAMA_MODEL`. |

### Estados manejados

- `messages`: historial de la sesión (usuario/asistente).
- `prompt`: borrador del texto a enviar.
- `isSending`: bloquea el input y el botón mientras espera la respuesta.
- `errorMessage`: banner visible con el mensaje de error.
- `currentThemeIndex`: tema activo, persistido en `localStorage`.

Se controlan estos casos:

- **Indicador “escribiendo”** con tres puntos animados mientras Ollama responde.
- **HTTP 404**: mensaje específico de modelo no encontrado (sugiere `ollama list`).
- **Otros errores HTTP**: se muestra el código y el detalle devuelto por Ollama.
- **Fallo de red**: mensaje para verificar que Ollama esté en ejecución (`ollama serve`).
- **Respuesta inválida o vacía**: mensaje de formato inválido.
- **`finally`**: garantiza que la interfaz nunca quede bloqueada tras un error.
- **Scroll automático** al último mensaje y **botón “Limpiar conversación”** que reinicia historial y errores.

---

## 5. Modificaciones visuales

Para integrar el chat al diseño existente se aplicaron estos cambios:

- `App.vue` pasó a mostrar directamente el componente `ChatAsistente` (no hay Router ni Pinia).
- Se reutilizaron las tipografías **Manrope** e **IBM Plex Mono** y el sistema de variables CSS del proyecto base.
- La paleta se simplificó a **blanco y negro**: tema **Claro** y **Oscuro**, con un botón en la cabecera que alterna entre ambos y guarda la preferencia en `localStorage`.
- Se crearon **burbujas diferenciadas** para usuario y asistente, con avatares `Tú` / `IA` y esquinas redondeadas.
- Se añadió un **chip con el modelo** (`qwen2.5-coder:1.5b`) en la cabecera, junto al título “Asistente Ollama” y el subtítulo “Conversación local con tu modelo instalado”.
- Se incorporaron el **indicador de escritura**, el **banner de error**, el **estado vacío** y el diseño **responsive** para móvil y escritorio.
- Se mantuvieron detalles de accesibilidad: `:focus-visible`, contraste suficiente, `aria-live` en el historial y soporte de `prefers-reduced-motion`.

Documentación adicional: `DOCUMENTACION_IA.md`.

---

## 6. Dificultades encontradas y cómo se resolvieron

| Dificultad | Solución |
| --- | --- |
| **CORS / HTTP 403** al llamar a Ollama directamente desde el navegador. | Se configuró un proxy *same-origin* en Vite: el navegador llama a `/api/chat` en el puerto 8080 y Vite redirige a `http://127.0.0.1:11434/api/chat`, eliminando las cabeceras `Origin` y `Referer`. |
| **Modelo no encontrado (404)** al iniciar con otro nombre de modelo. | Verificación con `ollama list` y mensaje de error específico que indica el modelo configurado. |
| **Respuestas lentas** y apariencia de interfaz congelada. | Indicador “escribiendo”, input/botón deshabilitados y bloque `finally` que libera el estado siempre. |
| **Pérdida de contexto** entre mensajes. | Se envía el historial completo en el array `messages` en cada petición. |
| **El modelo podía responder con otra identidad** si se le preguntaba qué IA era. | Se añadió un *system prompt* que fija la respuesta exacta a `ollama qwen2.5-coder:1.5b`. |
| **URL fija con IP de red** (`172.25.4.240`) que no funcionaba al ejecutar en otra máquina. | Se hizo configurable con `VITE_OLLAMA_URL` en `.env` y se documentó el uso de `localhost`. |
| **Backend FastAPI innecesario** en el flujo Vue. | Se conservó sin modificaciones y se delegó la comunicación con Ollama al proxy de Vite. |

---

## Licencia

MIT — ver [LICENSE](LICENSE). Proyecto original: [wilmerm/ollama-webui](https://github.com/wilmerm/ollama-webui).
