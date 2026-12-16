<template>
  <div class="app-shell">
    <div class="ambient-shape ambient-shape-a" aria-hidden="true"></div>
    <div class="ambient-shape ambient-shape-b" aria-hidden="true"></div>

    <main class="chat-shell">
      <section class="chat-card" aria-label="Asistente de chat con Ollama">
        <header class="chat-header">
          <div class="chat-heading">
            <span class="brand-mark" aria-hidden="true">AI</span>
            <div>
              <h1>Asistente Ollama</h1>
              <p>Conversación local con tu modelo instalado</p>
            </div>
          </div>

          <div class="header-actions">
            <span class="model-chip" :title="`Modelo configurado: ${OLLAMA_MODEL}`">
              {{ OLLAMA_MODEL }}
            </span>
            <button
              class="btn ghost theme-btn"
              type="button"
              :title="`Cambiar tema de color (actual: ${currentTheme.label})`"
              :aria-label="`Cambiar tema de color. Tema actual: ${currentTheme.label}`"
              @click="cycleTheme"
            >
              <span class="theme-swatch" :style="{ background: currentTheme.swatch }" aria-hidden="true"></span>
              <span>Tema: {{ currentTheme.label }}</span>
            </button>
            <button
              class="btn ghost"
              type="button"
              :disabled="isSending || messages.length === 0"
              @click="clearConversation"
            >
              Limpiar conversación
            </button>
          </div>
        </header>

        <div
          ref="chatBoxRef"
          class="chat-box"
          role="log"
          aria-live="polite"
          aria-label="Historial de mensajes"
        >
          <div v-if="messages.length === 0 && !isSending" class="empty-state">
            <h2>¿En qué puedo ayudarte?</h2>
            <p>
              Escribe tu mensaje y el modelo <strong>{{ OLLAMA_MODEL }}</strong> responderá
              usando el historial de esta sesión.
            </p>
          </div>

          <article
            v-for="message in messages"
            :key="message.id"
            class="message-row"
            :class="message.role"
          >
            <span class="avatar" aria-hidden="true">{{ message.role === 'user' ? 'Tú' : 'IA' }}</span>
            <div class="bubble">
              <span class="sr-only">{{ message.role === 'user' ? 'Tú:' : 'Asistente:' }}</span>
              <p class="bubble-text">{{ message.content }}</p>
            </div>
          </article>

          <article v-if="isSending" class="message-row assistant" aria-label="escribiendo…">
            <span class="avatar" aria-hidden="true">IA</span>
            <div class="bubble typing-bubble">
              <span class="typing-label">escribiendo</span>
              <span class="typing-dots" aria-hidden="true">
                <span></span><span></span><span></span>
              </span>
            </div>
          </article>
        </div>

        <div v-if="errorMessage" class="error-banner" role="alert">
          <span class="error-icon" aria-hidden="true">⚠</span>
          <p>{{ errorMessage }}</p>
          <button
            class="banner-close"
            type="button"
            aria-label="Cerrar mensaje de error"
            @click="errorMessage = ''"
          >
            ×
          </button>
        </div>

        <footer class="composer">
          <label class="sr-only" for="chat-input">Mensaje para el asistente</label>
          <textarea
            id="chat-input"
            ref="inputRef"
            v-model="prompt"
            class="chat-input"
            rows="2"
            placeholder="Escribe tu mensaje…"
            :disabled="isSending"
            @keydown="handleKeydown"
          ></textarea>
          <button class="btn primary send-btn" type="button" :disabled="!canSend" @click="sendMessage">
            {{ isSending ? 'Enviando…' : 'Enviar' }}
          </button>
          <p class="composer-hint">Enter para enviar · Shift + Enter para salto de línea</p>
        </footer>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'

/**
 * URL base configurable con VITE_OLLAMA_URL.
 * Por defecto apunta a la URL pública de la app (Vite redirige /api/chat a Ollama local).
 * Para conectar directo a Ollama: VITE_OLLAMA_URL=http://localhost:11434
 * (requiere configurar OLLAMA_ORIGINS; ver DOCUMENTACION_IA.md).
 */
const OLLAMA_URL = (import.meta.env.VITE_OLLAMA_URL || 'http://172.25.4.240:8080').replace(/\/+$/, '')
const OLLAMA_MODEL = import.meta.env.VITE_OLLAMA_MODEL || 'qwen2.5-coder:1.5b'
const CHAT_ENDPOINT = `${OLLAMA_URL}/api/chat`

/** Identidad que el asistente debe declarar cuando le pregunten qué IA es. */
const AI_IDENTITY = `ollama ${OLLAMA_MODEL}`
const SYSTEM_PROMPT =
  `Eres un asistente de IA ejecutado localmente con Ollama. Tu identidad exacta es "${AI_IDENTITY}". ` +
  `Si el usuario pregunta qué IA eres, qué modelo eres o quién eres, responde exactamente: "${AI_IDENTITY}". ` +
  'No menciones otras empresas, modelos ni tecnologías como identidad propia.'

/** Temas disponibles: solo blanco y negro. El botón los recorre en orden. */
const THEMES = [
  { id: 'claro', label: 'Claro', swatch: 'linear-gradient(135deg, #ffffff 50%, #000000 50%)' },
  { id: 'oscuro', label: 'Oscuro', swatch: 'linear-gradient(135deg, #000000 50%, #ffffff 50%)' }
]
const THEME_STORAGE_KEY = 'ollama-webui-theme'

function getInitialThemeIndex() {
  if (typeof window === 'undefined') return 0
  try {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
    const savedIndex = THEMES.findIndex((theme) => theme.id === savedTheme)
    if (savedIndex >= 0) return savedIndex
  } catch {
    // Si localStorage no está disponible se usa el tema por preferencia del sistema.
  }
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
  return prefersDark ? 1 : 0
}

const currentThemeIndex = ref(getInitialThemeIndex())
const currentTheme = computed(() => THEMES[currentThemeIndex.value])

/** Aplica el tema al documento y lo guarda para futuras visitas. */
function applyTheme(index) {
  const theme = THEMES[index] || THEMES[0]
  currentThemeIndex.value = THEMES.indexOf(theme)
  document.documentElement.dataset.theme = theme.id
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme.id)
  } catch {
    // Sin persistencia: el tema sigue funcionando durante la sesión.
  }
}

/** Recorre los temas: Claro → Oscuro → Menta → Lavanda → Melocotón. */
function cycleTheme() {
  applyTheme((currentThemeIndex.value + 1) % THEMES.length)
}

applyTheme(currentThemeIndex.value)

/** Error HTTP devuelto por Ollama (por ejemplo, 404 si el modelo no existe). */
class OllamaHttpError extends Error {
  constructor(status, detail = '') {
    super(detail || `HTTP ${status}`)
    this.name = 'OllamaHttpError'
    this.status = status
    this.detail = detail
  }
}

/** Error cuando Ollama responde 200 pero sin el contenido esperado. */
class OllamaResponseError extends Error {
  constructor(message = 'Respuesta inválida de Ollama') {
    super(message)
    this.name = 'OllamaResponseError'
  }
}

// Estado del chat: historial de la sesión, borrador, carga y error visible.
const messages = ref([])
const prompt = ref('')
const isSending = ref(false)
const errorMessage = ref('')

const chatBoxRef = ref(null)
const inputRef = ref(null)
let nextMessageId = 1

const canSend = computed(() => prompt.value.trim().length > 0 && !isSending.value)

/** Desplaza el historial hasta el último mensaje o indicador visible. */
async function scrollToBottom() {
  await nextTick()
  const container = chatBoxRef.value
  if (container) {
    container.scrollTop = container.scrollHeight
  }
}

/** Envía con Enter; Shift+Enter conserva el salto de línea. */
function handleKeydown(event) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    sendMessage()
  }
}

/** Construye el mensaje de error según el tipo de fallo. */
function buildErrorMessage(error) {
  if (error instanceof OllamaHttpError) {
    if (error.status === 404) {
      return `No se encontró el modelo "${OLLAMA_MODEL}" en Ollama (HTTP 404). Verifícalo con: ollama list`
    }
    const detail = error.detail ? `: ${error.detail}` : '.'
    return `Ollama respondió con un error HTTP ${error.status}${detail}`
  }
  if (error instanceof OllamaResponseError) {
    return 'Ollama devolvió una respuesta con formato inválido. Inténtalo de nuevo.'
  }
  return 'No se pudo conectar con Ollama. Verifica que esté en ejecución (ollama serve).'
}

async function sendMessage() {
  if (!canSend.value) return

  const content = prompt.value.trim()
  errorMessage.value = ''
  messages.value.push({ id: nextMessageId++, role: 'user', content })
  prompt.value = ''
  isSending.value = true

  try {
    const response = await fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        // Se antepone la identidad del asistente y se envía todo el historial
        // para que el modelo mantenga el contexto de la conversación.
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...messages.value.map(({ role, content: text }) => ({ role, content: text }))
        ],
        stream: false
      })
    })

    if (!response.ok) {
      let detail = ''
      try {
        const errorData = await response.json()
        detail = typeof errorData?.error === 'string' ? errorData.error : ''
      } catch {
        // La respuesta de error puede no ser JSON; se usa solo el código HTTP.
      }
      throw new OllamaHttpError(response.status, detail)
    }

    let data
    try {
      data = await response.json()
    } catch {
      throw new OllamaResponseError()
    }

    const reply = data?.message?.content
    if (typeof reply !== 'string' || reply.trim().length === 0) {
      throw new OllamaResponseError()
    }

    messages.value.push({ id: nextMessageId++, role: 'assistant', content: reply.trim() })
  } catch (error) {
    errorMessage.value = buildErrorMessage(error)
  } finally {
    // finally garantiza que la interfaz nunca quede bloqueada tras un error.
    isSending.value = false
  }
}

/** Reinicia el historial y los estados de la conversación. */
function clearConversation() {
  if (isSending.value) return
  messages.value = []
  errorMessage.value = ''
  prompt.value = ''
  nextTick(() => inputRef.value?.focus())
}

// Scroll automático cuando cambia el historial o aparece el indicador/error.
watch([() => messages.value.length, isSending, errorMessage], scrollToBottom, { flush: 'post' })
onMounted(scrollToBottom)
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  padding: 1rem;
  position: relative;
  isolation: isolate;
  display: flex;
  justify-content: center;
}

.ambient-shape {
  position: absolute;
  border-radius: 999px;
  filter: blur(32px);
  z-index: -1;
  opacity: 0.45;
  pointer-events: none;
}

.ambient-shape-a {
  width: 280px;
  height: 280px;
  top: -60px;
  left: -40px;
  background: var(--ambient-a);
}

.ambient-shape-b {
  width: 320px;
  height: 320px;
  right: -60px;
  bottom: 8%;
  background: var(--ambient-b);
}

.chat-shell {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
}

.chat-card {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 2rem);
  max-height: 920px;
  min-height: 520px;
  border: 1px solid var(--line);
  background: var(--card-bg);
  box-shadow: var(--card-shadow);
  border-radius: 18px;
  overflow: hidden;
}

.chat-card,
.chat-header,
.bubble,
.chat-input,
.ghost,
.model-chip,
.avatar,
.empty-state,
.error-banner {
  transition: background-color 0.25s ease, border-color 0.25s ease, color 0.25s ease;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  gap: 0.8rem;
  align-items: center;
  padding: 1rem 1.1rem;
  border-bottom: 1px solid var(--line);
  background: var(--header-bg);
}

.chat-heading {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  flex: none;
  border-radius: 12px;
  background: var(--primary);
  color: var(--on-primary);
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.chat-header h1 {
  font-size: clamp(1.1rem, 2vw, 1.45rem);
  margin: 0;
  line-height: 1.2;
}

.chat-header p {
  margin: 0.2rem 0 0;
  color: var(--muted);
  font-size: 0.88rem;
}

.header-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  flex-wrap: wrap;
  min-width: 0;
}

.model-chip {
  background: var(--chip-bg);
  color: var(--chip-text);
  border-radius: 999px;
  padding: 0.34rem 0.74rem;
  font-size: 0.76rem;
  font-weight: 700;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.btn {
  border: 0;
  border-radius: 12px;
  cursor: pointer;
  font-weight: 700;
  transition: transform 0.16s ease, opacity 0.16s ease, background-color 0.16s ease;
}

.btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn:focus-visible,
.banner-close:focus-visible,
.chat-input:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
}

.ghost {
  background: var(--ghost-bg);
  color: var(--text);
  border: 1px solid var(--line);
  padding: 0.55rem 0.8rem;
  font-size: 0.86rem;
}

.ghost:hover:not(:disabled) {
  background: var(--ghost-hover);
}

.theme-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.theme-swatch {
  width: 0.85rem;
  height: 0.85rem;
  flex: none;
  border-radius: 50%;
  border: 1px solid var(--line);
}

.primary {
  background: var(--primary);
  color: var(--on-primary);
  padding: 0.72rem 1.05rem;
}

.primary:hover:not(:disabled) {
  background: var(--primary-strong);
}

.chat-box {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1.1rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  scroll-behavior: smooth;
}

.empty-state {
  margin: auto;
  width: 100%;
  max-width: 520px;
  border: 1px dashed var(--line);
  border-radius: 14px;
  padding: 1.5rem;
  text-align: center;
  color: var(--muted);
  background: var(--empty-bg);
}

.empty-state h2 {
  margin: 0 0 0.35rem;
  font-size: 1.1rem;
  color: var(--text);
}

.empty-state p {
  margin: 0;
  font-size: 0.94rem;
  line-height: 1.55;
}

.message-row {
  display: flex;
  align-items: flex-end;
  gap: 0.55rem;
  max-width: 82%;
}

.message-row.assistant {
  margin-right: auto;
}

.message-row.user {
  margin-left: auto;
  flex-direction: row-reverse;
}

.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  flex: none;
  border-radius: 999px;
  background: var(--avatar-bg);
  border: 1px solid var(--avatar-border);
  color: var(--avatar-text);
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.user .avatar {
  background: var(--user-avatar-bg);
  border-color: var(--user-avatar-border);
  color: var(--user-avatar-text);
}

.assistant .avatar {
  background: var(--assistant-avatar-bg);
  border-color: var(--assistant-avatar-border);
  color: var(--assistant-avatar-text);
}

.bubble {
  min-width: 0;
  padding: 0.75rem 0.9rem;
  border: 1px solid transparent;
  border-radius: 14px;
}

.user .bubble {
  background: var(--user-bubble-bg);
  border-color: var(--user-bubble-border);
  border-bottom-right-radius: 4px;
}

.assistant .bubble {
  background: var(--assistant-bubble-bg);
  border-color: var(--assistant-bubble-border);
  border-bottom-left-radius: 4px;
}

.bubble-text {
  margin: 0;
  font-size: 0.97rem;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.typing-bubble {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--muted);
  font-size: 0.9rem;
}

.typing-dots {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
}

.typing-dots span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  animation: typing-bounce 1.2s infinite ease-in-out;
}

.typing-dots span:nth-child(2) {
  animation-delay: 0.15s;
}

.typing-dots span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes typing-bounce {
  0%,
  80%,
  100% {
    transform: translateY(0);
    opacity: 0.45;
  }
  40% {
    transform: translateY(-3px);
    opacity: 1;
  }
}

.error-banner {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  margin: 0 0.85rem 0.75rem;
  padding: 0.7rem 0.85rem;
  border-radius: 12px;
  background: var(--error-bg);
  border: 1px solid var(--error-border);
  color: var(--error-text);
  font-size: 0.9rem;
  line-height: 1.45;
}

.error-banner p {
  margin: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

.error-icon {
  line-height: 1.35;
}

.banner-close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1.15rem;
  line-height: 1;
  cursor: pointer;
  padding: 0.1rem 0.25rem;
  border-radius: 6px;
}

.banner-close:hover {
  background: var(--error-hover);
}

.composer {
  border-top: 1px solid var(--line);
  padding: 0.85rem;
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.55rem;
  align-items: end;
}

.chat-input {
  width: 100%;
  min-height: 74px;
  max-height: 200px;
  resize: vertical;
  border: 1px solid var(--line);
  background: var(--input-bg);
  color: var(--text);
  border-radius: 12px;
  padding: 0.75rem 0.85rem;
  line-height: 1.45;
}

.chat-input::placeholder {
  color: var(--muted);
  opacity: 0.85;
}

.chat-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--focus-ring), transparent 72%);
}

.chat-input:disabled {
  background: var(--input-disabled-bg);
  color: var(--muted);
  cursor: not-allowed;
  opacity: 0.85;
}

.send-btn {
  height: fit-content;
  min-width: 104px;
}

.composer-hint {
  grid-column: 1 / -1;
  margin: 0.05rem 0 0;
  color: var(--muted);
  font-size: 0.78rem;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 720px) {
  .app-shell {
    padding: 0.65rem;
  }

  .chat-card {
    height: calc(100dvh - 1.3rem);
    max-height: none;
    border-radius: 16px;
  }

  .chat-header {
    flex-direction: column;
    align-items: stretch;
    padding: 0.9rem;
  }

  .header-actions {
    justify-content: space-between;
  }

  .chat-box {
    padding: 0.85rem;
  }

  .message-row {
    max-width: 92%;
  }

  .composer {
    grid-template-columns: 1fr;
    padding: 0.75rem;
  }

  .send-btn {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .typing-dots span {
    animation: none;
    opacity: 0.8;
  }

  .chat-box {
    scroll-behavior: auto;
  }

.btn,
  .chat-card,
  .chat-header,
  .bubble,
  .chat-input,
  .ghost,
  .model-chip,
  .avatar,
  .empty-state,
  .error-banner {
    transition: none;
  }
}
</style>
