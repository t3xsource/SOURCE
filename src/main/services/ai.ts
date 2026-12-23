import { EventEmitter } from 'node:events'
import { spawn } from 'node:child_process'
import { totalmem } from 'node:os'
import { settingsService } from './settings'
import { secretStore } from '../storage/secrets'
import { catalog } from './catalog'
import type {
  AIStatus,
  CloudProvider,
  FinderProgress,
  FinderRequest,
  FinderResult,
  OllamaCatalogModel,
  OllamaModel,
  OllamaStatus,
  Software
} from '@shared/types'

/* ------------------------------------------------------------------ */
/* Ollama                                                              */
/* ------------------------------------------------------------------ */

/**
 * Filler words dropped from a spoken request before scoring. Without this a
 * sentence such as “a tool to remove AI traces from a text” would be sent to
 * GitHub verbatim and match nothing.
 */
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'onto', 'over', 'under', 'about',
  'which', 'what', 'when', 'where', 'your', 'you', 'our', 'its', 'his', 'her', 'their', 'them',
  'was', 'were', 'are', 'is', 'be', 'been', 'being', 'have', 'has', 'had', 'can', 'could', 'should',
  'would', 'will', 'not', 'but', 'all', 'any', 'some', 'very', 'more', 'most', 'best', 'good',
  'need', 'needs', 'want', 'wants', 'looking', 'look', 'like', 'something', 'anything', 'software',
  'application', 'app', 'program', 'programme', 'tool', 'tools', 'open', 'source', 'free', 'please',
  'sur', 'sous', 'dans', 'avec', 'pour', 'par', 'les', 'des', 'une', 'uns', 'aux', 'que', 'qui',
  'quoi', 'dont', 'est', 'sont', 'etait', 'être', 'avoir', 'fait', 'faire', 'peut', 'peuvent',
  'plus', 'moins', 'tres', 'bien', 'tout', 'tous', 'toute', 'cette', 'cet', 'ces', 'son', 'sa',
  'ses', 'leur', 'leurs', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'quand', 'comme', 'sans', 'chez',
  'logiciel', 'logiciels', 'outil', 'outils', 'gratuit', 'libre', 'veux', 'voudrais',
  'cherche', 'recherche', 'besoin', 'permet', 'permettant', 'genre', 'sorte', 'truc', 'chose',
  'trouve', 'trouver', 'trouvez', 'cherchez', 'moi', 'toi', 'voir', 'regarde', 'regarder', 'sert',
  'aide', 'aider', 'aidez', 'svp', 'stp', 'donne', 'donner', 'donnez', 'propose', 'proposer',
  'proposez', 'recommande', 'recommander', 'recommandez', 'suggere', 'suggérez', 'aimerais', 'envie',
  'give', 'show', 'find', 'finding', 'recommend', 'recommendation', 'suggest', 'suggestion', 'help',
  'tell', 'anything', 'everything'
])

/**
 * Request vocabulary translated into the English words that actually turn up in
 * open-source project descriptions. Repositories are overwhelmingly described
 * in English, so without this a French request can never reach one: the words
 * sent to GitHub simply do not exist in any repository SOURCE could find.
 * Keys are accent-free because tokens are normalised before lookup.
 */
const TERMS: Record<string, string[]> = {
  editeur: ['editor'],
  texte: ['text'],
  image: ['image'],
  images: ['image'],
  photo: ['photo'],
  video: ['video'],
  film: ['movie'],
  musique: ['music'],
  son: ['audio'],
  ecran: ['screen'],
  capture: ['capture'],
  enregistrement: ['recorder'],
  enregistrer: ['record'],
  convertir: ['converter'],
  convertisseur: ['converter'],
  conversion: ['converter'],
  transcrire: ['transcription'],
  transcription: ['transcription', 'speech-to-text'],
  dictee: ['dictation'],
  dictaphone: ['dictation'],
  vocale: ['speech'],
  vocal: ['speech'],
  voix: ['speech'],
  titres: ['subtitle'],
  traduction: ['translation'],
  traducteur: ['translation'],
  traduire: ['translation'],
  lecteur: ['player'],
  lecture: ['player'],
  visionneuse: ['viewer'],
  affichage: ['viewer'],
  navigateur: ['browser'],
  messagerie: ['messaging'],
  discussion: ['chat'],
  courriel: ['email'],
  taches: ['todo'],
  productivite: ['productivity'],
  securite: ['security'],
  confidentialite: ['privacy'],
  fichier: ['file'],
  fichiers: ['file'],
  dossier: ['folder'],
  partage: ['sharing'],
  reseau: ['network'],
  nettoyage: ['cleaner'],
  nettoyer: ['cleaner'],
  optimisation: ['optimizer'],
  sauvegarde: ['backup'],
  gestionnaire: ['manager'],
  terminal: ['terminal'],
  jeu: ['game'],
  jeux: ['game'],
  graphisme: ['graphics'],
  dessin: ['drawing'],
  animation: ['animation'],
  alternatives: ['alternative'],
  utilitaire: ['utility']
}

interface OllamaTagsResponse {
  models?: Array<{
    name: string
    size?: number
    modified_at?: string
    details?: {
      parameter_size?: string
      quantization_level?: string
      family?: string
    }
  }>
}

/**
 * Curated list of the text models that are genuinely useful for software
 * discovery inside SOURCE. Sizes are the published pull sizes rounded to a
 * sensible figure; they are shown as an estimate, never as an exact value.
 */
const OLLAMA_CATALOG: OllamaCatalogModel[] = [
  {
    name: 'llama3.2:3b',
    label: 'Llama 3.2 3B',
    approxSizeBytes: 2_000_000_000,
    minRamGb: 8,
    description: 'Small and fast. A good default for most machines.',
    recommended: true
  },
  {
    name: 'qwen2.5:7b',
    label: 'Qwen 2.5 7B',
    approxSizeBytes: 4_700_000_000,
    minRamGb: 16,
    description: 'Strong general reasoning and very good at catalogue questions.',
    recommended: true
  },
  {
    name: 'llama3.1:8b',
    label: 'Llama 3.1 8B',
    approxSizeBytes: 4_700_000_000,
    minRamGb: 16,
    description: 'Balanced quality and speed for everyday discovery.',
    recommended: true
  },
  {
    name: 'mistral:7b',
    label: 'Mistral 7B',
    approxSizeBytes: 4_100_000_000,
    minRamGb: 16,
    description: 'Efficient model with good instruction following.',
    recommended: false
  },
  {
    name: 'gemma2:9b',
    label: 'Gemma 2 9B',
    approxSizeBytes: 5_400_000_000,
    minRamGb: 16,
    description: 'High quality responses for slightly larger machines.',
    recommended: false
  },
  {
    name: 'phi3.5',
    label: 'Phi 3.5',
    approxSizeBytes: 2_200_000_000,
    minRamGb: 8,
    description: 'Very small and quick. Ideal for low-memory systems.',
    recommended: false
  },
  {
    name: 'deepseek-r1:7b',
    label: 'DeepSeek R1 7B',
    approxSizeBytes: 4_700_000_000,
    minRamGb: 16,
    description: 'Reasoning-focused model that explains its recommendations.',
    recommended: false
  }
]

/* ------------------------------------------------------------------ */
/* Cloud providers (OpenAI-compatible unless noted)                    */
/* ------------------------------------------------------------------ */

const CLOUD_PROVIDERS: CloudProvider[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
    keyUrl: 'https://platform.openai.com/api-keys'
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-haiku-latest',
    models: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest'],
    keyUrl: 'https://console.anthropic.com/settings/keys'
  },
  {
    id: 'google',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.0-flash',
    models: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'],
    keyUrl: 'https://aistudio.google.com/app/apikey'
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    keyUrl: 'https://console.groq.com/keys'
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    models: ['mistral-small-latest', 'mistral-medium-latest', 'open-mistral-nemo'],
    keyUrl: 'https://console.mistral.ai/api-keys'
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys'
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'google/gemini-flash-1.5'],
    keyUrl: 'https://openrouter.ai/keys'
  }
]

export function cloudProviders(): CloudProvider[] {
  return CLOUD_PROVIDERS.map((provider) => ({ ...provider }))
}

export function cloudProvider(id: string): CloudProvider | undefined {
  return CLOUD_PROVIDERS.find((provider) => provider.id === id)
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface ChatOptions {
  signal?: AbortSignal
  temperature?: number
  maxTokens?: number
}

/* ------------------------------------------------------------------ */
/* Service                                                             */
/* ------------------------------------------------------------------ */

export class AIService extends EventEmitter {
  /** The Finder request in flight, so the interface can stop a slow model run. */
  private activeController: AbortController | null = null
  /** Set while a stopped request is unwinding, so its result is never shown. */
  private finderCancelled = false
  /** Answers already produced this session, keyed by request signature. */
  private readonly finderCache = new Map<string, FinderResult>()

  /**
   * Stops the Finder request currently in flight: the model call is abandoned
   * and `finderAsk` resolves with a cancelled result instead of an answer.
   */
  cancelFinder(): void {
    this.finderCancelled = true
    this.activeController?.abort()
  }

  /* ---------------- Ollama ---------------- */

  private baseUrl(): string {
    return settingsService.get().ai.ollama.baseUrl.replace(/\/+$/, '')
  }

  private async fetchJson<T>(
    url: string,
    init: RequestInit,
    timeoutMs = 8000,
    signal?: AbortSignal
  ): Promise<T> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    // An outside signal (a Finder request being stopped) must be able to cut the
    // call short, so it is forwarded to the request's own controller.
    const forward = (): void => controller.abort()
    if (signal) {
      if (signal.aborted) controller.abort()
      else signal.addEventListener('abort', forward, { once: true })
    }
    try {
      const response = await fetch(url, { ...init, signal: controller.signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return (await response.json()) as T
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', forward)
    }
  }

  async ollamaStatus(): Promise<OllamaStatus> {
    const baseUrl = this.baseUrl()
    try {
      const version = await this.fetchJson<{ version?: string }>(`${baseUrl}/api/version`, { method: 'GET' }, 4000)
      const tags = await this.fetchJson<OllamaTagsResponse>(`${baseUrl}/api/tags`, { method: 'GET' }, 6000)
      const models: OllamaModel[] = (tags.models ?? []).map((model) => ({
        name: model.name,
        sizeBytes: model.size ?? 0,
        parameterSize: model.details?.parameter_size ?? null,
        quantization: model.details?.quantization_level ?? null,
        family: model.details?.family ?? null,
        modifiedAt: model.modified_at ?? null
      }))
      return { running: true, baseUrl, version: version.version ?? null, models, error: null }
    } catch (error) {
      const message = error instanceof Error && error.name === 'AbortError' ? 'Ollama did not respond in time.' : null
      return {
        running: false,
        baseUrl,
        version: null,
        models: [],
        error: message ?? 'Ollama is not reachable on this address.'
      }
    }
  }

  ollamaCatalog(): OllamaCatalogModel[] {
    const ramGb = totalmem() / 1024 ** 3
    return OLLAMA_CATALOG.map((model) => ({
      ...model,
      recommended: model.minRamGb <= ramGb && (model.recommended || ramGb >= 32)
    }))
  }

  /** Attempts to launch a locally installed Ollama server, then waits for it. */
  async ollamaStart(): Promise<OllamaStatus> {
    const current = await this.ollamaStatus()
    if (current.running) return current

    try {
      const child = spawn('ollama', ['serve'], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      })
      child.unref()
    } catch {
      return {
        ...current,
        error: 'Ollama could not be started automatically. Install it from ollama.com, then try again.'
      }
    }

    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 700))
      const status = await this.ollamaStatus()
      if (status.running) return status
    }

    return {
      ...current,
      error: 'Ollama was launched but is not responding yet. It may still be starting up.'
    }
  }

  async ollamaPull(model: string): Promise<{ ok: boolean; error: string | null }> {
    const name = model.trim()
    if (name === '') return { ok: false, error: 'No model name was provided.' }

    try {
      const response = await fetch(`${this.baseUrl()}/api/pull`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, stream: true })
      })
      if (!response.ok || !response.body) {
        return { ok: false, error: `Ollama refused the download (HTTP ${response.status}).` }
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let lastError: string | null = null

      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const trimmed = line.trim()
          if (trimmed === '') continue
          try {
            const payload = JSON.parse(trimmed) as {
              status?: string
              completed?: number
              total?: number
              error?: string
            }
            if (payload.error) lastError = payload.error
            const total = payload.total ?? 0
            const completed = payload.completed ?? 0
            this.emit('ollama-pull-progress', {
              model: name,
              status: payload.status ?? 'working',
              completed,
              total,
              percent: total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : null
            })
          } catch {
            /* ignore malformed progress lines */
          }
        }
      }

      if (lastError) return { ok: false, error: lastError }
      this.emit('ollama-pull-progress', { model: name, status: 'done', completed: 1, total: 1, percent: 100 })
      return { ok: true, error: null }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? `Ollama download failed: ${error.message}` : 'Ollama download failed.'
      }
    }
  }

  async ollamaDelete(model: string): Promise<{ ok: boolean; error: string | null }> {
    try {
      await this.fetchJson(
        `${this.baseUrl()}/api/delete`,
        { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: model }) },
        10000
      )
      return { ok: true, error: null }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? `Could not remove the model: ${error.message}` : 'Could not remove the model.'
      }
    }
  }

  /* ---------------- status ---------------- */

  async status(): Promise<AIStatus> {
    const ai = settingsService.get().ai
    const provider = ai.provider

    if (provider === 'none') {
      return {
        configured: false,
        provider,
        ready: false,
        detail: 'AI is turned off. SOURCE still works fully — search, browsing and downloads are unaffected.',
        model: null,
        cloudHasKey: false
      }
    }

    if (provider === 'ollama') {
      const status = await this.ollamaStatus()
      const model = ai.ollama.model
      const installed = model ? status.models.some((entry) => entry.name === model) : false
      return {
        configured: true,
        provider,
        ready: status.running && Boolean(model) && installed,
        detail: !status.running
          ? status.error ?? 'Ollama is not running.'
          : !model
            ? 'Choose which Ollama model SOURCE should use.'
            : installed
              ? `Using ${model} through your local Ollama server.`
              : `${model} is selected but not installed locally.`,
        model,
        cloudHasKey: false
      }
    }

    const providerInfo = cloudProvider(ai.cloud.providerId)
    const hasKey = Boolean(secretStore.getCloudKey(ai.cloud.providerId))
    return {
      configured: true,
      provider,
      ready: hasKey && Boolean(ai.cloud.model),
      detail: !providerInfo
        ? 'The selected cloud provider is no longer available.'
        : hasKey
          ? `Using ${providerInfo.label} (${ai.cloud.model}).`
          : `Add an API key for ${providerInfo.label} to enable AI.`,
      model: ai.cloud.model,
      cloudHasKey: hasKey
    }
  }

  async test(): Promise<{ ok: boolean; message: string }> {
    const ai = settingsService.get().ai
    if (ai.provider === 'none') return { ok: false, message: 'AI is turned off.' }

    try {
      if (ai.provider === 'ollama') {
        const status = await this.ollamaStatus()
        if (!status.running) return { ok: false, message: status.error ?? 'Ollama is not running.' }
        const model = ai.ollama.model
        if (!model) return { ok: false, message: 'Select an Ollama model first.' }
        if (!status.models.some((entry) => entry.name === model)) {
          return { ok: false, message: `${model} is not installed in Ollama yet.` }
        }
        const reply = await this.chat([{ role: 'user', content: 'Reply with the single word: ready' }], {
          maxTokens: 16,
          temperature: 0
        })
        return { ok: true, message: `Ollama responded: “${reply.trim().slice(0, 60)}”` }
      }

      const reply = await this.chat([{ role: 'user', content: 'Reply with the single word: ready' }], {
        maxTokens: 16,
        temperature: 0
      })
      return { ok: true, message: `Cloud provider responded: “${reply.trim().slice(0, 60)}”` }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'The AI provider could not be reached.' }
    }
  }

  /* ---------------- chat adapters ---------------- */

  private async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<string> {
    const ai = settingsService.get().ai

    if (ai.provider === 'ollama') {
      const model = ai.ollama.model
      if (!model) throw new Error('No Ollama model is selected.')
      const payload = await this.fetchJson<{ message?: { content?: string } }>(
        `${this.baseUrl()}/api/chat`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model,
            messages,
            stream: false,
            options: {
              temperature: options.temperature ?? 0.2,
              num_predict: options.maxTokens ?? 512
            }
          })
        },
        120000,
        options.signal
      )
      return payload.message?.content ?? ''
    }

    if (ai.provider === 'cloud') {
      const provider = cloudProvider(ai.cloud.providerId)
      if (!provider) throw new Error('The selected cloud provider is unavailable.')
      const key = secretStore.getCloudKey(provider.id)
      if (!key) throw new Error(`Add an API key for ${provider.label} in Settings.`)

      if (provider.id === 'anthropic') {
        const response = await fetch(`${provider.baseUrl}/messages`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify({
            model: ai.cloud.model,
            max_tokens: options.maxTokens ?? 512,
            temperature: options.temperature ?? 0.2,
            system: messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n') || undefined,
            messages: messages
              .filter((m) => m.role !== 'system')
              .map((m) => ({ role: m.role, content: m.content }))
          }),
          signal: options.signal
        })
        if (!response.ok) {
          const detail = await response.text().catch(() => '')
          throw new Error(this.describeCloudError(provider.label, response.status, detail))
        }
        const payload = (await response.json()) as { content?: Array<{ text?: string }> }
        return (payload.content ?? []).map((part) => part.text ?? '').join('')
      }

      const response = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${key}`
        },
        body: JSON.stringify({
          model: ai.cloud.model,
          messages,
          temperature: options.temperature ?? 0.2,
          max_tokens: options.maxTokens ?? 512
        }),
        signal: options.signal
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(this.describeCloudError(provider.label, response.status, detail))
      }
      const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
      return payload.choices?.[0]?.message?.content ?? ''
    }

    throw new Error('AI is turned off.')
  }

  private describeCloudError(label: string, status: number, detail: string): string {
    if (status === 401 || status === 403) return `${label} rejected the stored API key. Check it in Settings.`
    if (status === 429) return `${label} is rate limiting requests right now. Try again shortly.`
    const snippet = detail.replace(/\s+/g, ' ').slice(0, 160)
    return `${label} responded with status ${status}${snippet ? `: ${snippet}` : '.'}`
  }

  /* ---------------- AI Finder ---------------- */

  private emitFinder(stage: FinderProgress['stage'], detail: string | null): void {
    this.emit('finder-progress', { stage, detail } satisfies FinderProgress)
  }

  /**
   * Natural-language discovery.
   *
   * The candidate pool always comes from real catalogue data. When a model is
   * available it may only choose between those candidates and explain the
   * choice; anything it names that is not in the pool is discarded. When no
   * model is configured SOURCE ranks the pool itself, so the feature never
   * depends on AI to work.
   */
  async finderAsk(request: FinderRequest): Promise<FinderResult> {
    const question = request.question.trim()
    if (question.length === 0) return emptyFinderResult()

    const settings = settingsService.get()
    const ai = settings.ai
    const modelKey = ai.provider === 'ollama' ? ai.ollama.model ?? '' : `${ai.cloud.providerId}:${ai.cloud.model}`
    const cacheKey = `${ai.provider}\u0000${modelKey}\u0000${settings.language}\u0000${hashHistory(
      request.history
    )}\u0000${fold(question)}`
    const cached = this.finderCache.get(cacheKey)
    if (cached) {
      this.emitFinder('done', null)
      return cached
    }

    this.finderCancelled = false
    const controller = new AbortController()
    this.activeController = controller

    try {
      this.emitFinder('catalog', 'Searching the catalogue')
      const { list, live } = await this.candidates(question, request.contextSoftwareId ?? null)

      if (list.length === 0) {
        return {
          answer: 'The catalogue has no entries yet. Add a GitHub repository or refresh the catalogue and try again.',
          matches: [],
          suggestions: [],
          aiGenerated: false,
          considered: 0,
          weak: false,
          catalogEmptyNotice: 'The catalogue is empty.'
        }
      }
      if (this.finderCancelled) return cancelledFinderResult()

      const tokens = this.tokens(question)
      this.emitFinder('ranking', 'Ranking the closest matches')

      let ranked = this.rankCandidates(list, question)
      let liveIds = live
      let poolSize = list.length
      // Repositories returned by GitHub are kept even when they do not score
      // against the local keyword index: GitHub already ranked them as relevant.
      // A record answers the request only when it covers at least one of its own
      // words — not merely because it is verified or shares a common word.
      let relevant = ranked.filter(
        (software) => liveIds.has(software.id) || this.coverage(software, tokens) > 0
      )

      // Second pass. A pool where the best record answers only one of the
      // request's words is not really a result: “pitch to text” matched on the
      // single word “text” and returned a Markdown editor. Instead of letting
      // the model pick from such a pool, the request is reformulated and GitHub
      // is searched again — the words were wrong, not the software missing.
      const shouldWiden =
        ai.provider !== 'none' &&
        (relevant.length === 0 ||
          (tokens.length >= 2 &&
            (ranked.length === 0 || this.coverage(ranked[0], tokens) < Math.min(2, tokens.length))))

      if (shouldWiden) {
        this.emitFinder('github', 'Widening the search before answering')
        const rewritten = await this.rewrite(question, controller.signal)
        if (this.finderCancelled) return cancelledFinderResult()
        const extra = rewritten.length > 0 ? await catalog.searchLive(rewritten, 32) : []
        if (extra.length > 0) {
          const extraIds = new Set(extra.map((software) => software.id))
          const merged = [...extra, ...list.filter((software) => !extraIds.has(software.id))]
          ranked = this.rankCandidates(merged, question)
          liveIds = new Set([...live, ...extraIds])
          poolSize = merged.length
          relevant = ranked.filter(
            (software) => liveIds.has(software.id) || this.coverage(software, tokens) > 0
          )
        }
      }

      const weak = relevant.length === 0
      const shortlist = (weak ? ranked : relevant).slice(0, 12)
      const liveCount = shortlist.filter((software) => liveIds.has(software.id)).length

      let result: FinderResult
      if (ai.provider === 'none') {
        result = this.localAnswer(shortlist, poolSize, null, weak, liveCount)
      } else {
        this.emitFinder('model', 'Asking the selected model')
        try {
          const answered = await this.modelAnswer(
            question,
            request.history,
            shortlist,
            poolSize,
            weak,
            controller.signal
          )
          if (this.finderCancelled) return cancelledFinderResult()
          result = answered ?? this.localAnswer(
            shortlist,
            poolSize,
            'The model replied in a format SOURCE could not read, so the results below were ranked locally instead.',
            weak,
            liveCount
          )
        } catch (error) {
          // A model failure must never block discovery; fall back to local
          // ranking but always say why, so a silent fall back is never read as
          // success. A stopped request is not a failure and shows nothing.
          if (this.finderCancelled) return cancelledFinderResult()
          const notice = error instanceof Error ? error.message : 'The model could not be reached.'
          this.emitFinder('ranking', notice)
          result = this.localAnswer(shortlist, poolSize, notice, weak, liveCount)
        }
      }

      this.remember(cacheKey, result)
      return result
    } finally {
      this.activeController = null
    }
  }

  /** Keeps the newest answers so that re-asking a question is instant. */
  private remember(key: string, result: FinderResult): void {
    this.finderCache.set(key, result)
    while (this.finderCache.size > 40) {
      const oldest = this.finderCache.keys().next().value
      if (oldest === undefined) break
      this.finderCache.delete(oldest)
    }
  }

  /**
   * Asks the model for other search wordings of the same request — always in
   * English, in the vocabulary of project descriptions rather than the words of
   * the question. Returns an empty list when no model can be reached, so the
   * caller simply keeps the first search results.
   */
  private async rewrite(question: string, signal?: AbortSignal): Promise<string[]> {
    try {
      const raw = await this.chat(
        [
          {
            role: 'system',
            content: [
              'You translate a software request into GitHub repository search keywords.',
              'Reply with a JSON object and nothing else: {"queries": string[]}.',
              'Give three different searches, always in English, each two to four words.',
              'Use the vocabulary of open-source project descriptions, not the wording of the request.',
              'Do not repeat the question: if the request names a format, a platform or a feature, search for those.'
            ].join(' ')
          },
          { role: 'user', content: question }
        ],
        { temperature: 0.2, maxTokens: 200, signal }
      )
      return parseQueryJson(raw)
    } catch {
      return []
    }
  }

  /**
   * Lower-cased keywords of a request, used for scoring, for the relevance test
   * and as the query sent to GitHub. Filler words are removed so that a spoken
   * sentence turns into search terms instead of noise, and accents are folded
   * so that French words survive the split instead of being cut at “é”.
   */
  private tokens(text: string): string[] {
    return fold(text)
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 2 && !STOPWORDS.has(token))
  }

  /**
   * The wordings handed to GitHub. The first is the request translated with the
   * built-in glossary, the second keeps the original words, and the third takes
   * the single strongest term alone: GitHub requires every word of a query, so
   * a narrow phrasing and a broad one fail in opposite directions and only
   * searching both reliably reaches the repositories that exist.
   */
  private liveQueries(tokens: string[]): string[] {
    if (tokens.length === 0) return []
    const translated: string[] = []
    for (const token of tokens) {
      const mapped = TERMS[token]
      if (mapped) translated.push(...mapped)
      else translated.push(token)
    }
    const unique = [...new Set(translated)]
    const queries = [unique.slice(0, 3).join(' '), unique[0]]
    const original = tokens.slice(0, 3).join(' ')
    if (original !== queries[0] && original !== queries[1]) queries.push(original)
    return [...new Set(queries)].filter((query) => query.trim().length > 2)
  }

  private async candidates(
    question: string,
    contextId: string | null
  ): Promise<{ list: Software[]; live: Set<string> }> {
    const pool = catalog.all().filter((software) => software.origin === 'catalog' || software.repository)
    const tokens = this.tokens(question)

    // Exactly like the basic search: as soon as a GitHub token is configured the
    // candidate pool is extended with genuinely matching repositories from
    // GitHub, instead of relying on the pre-loaded catalogue alone. The pool is
    // deliberately generous: a short list leaves the model with nothing relevant
    // to work with, which reads as “no match” even when GitHub had an answer.
    this.emitFinder('github', 'Checking live GitHub data')
    const liveItems = await catalog.searchLive(this.liveQueries(tokens), 32)
    const live = new Set(liveItems.map((software) => software.id))

    const scored = pool
      .map((software) => ({ software, score: this.keywordScore(software, tokens) }))
      .filter((row) => this.coverage(row.software, tokens) > 0)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.software)

    const contextSoftware = contextId
      ? pool.find((software) => software.id === contextId) ?? null
      : null

    const result: Software[] = []
    if (contextSoftware) result.push(contextSoftware)
    for (const software of liveItems) {
      if (!result.some((entry) => entry.id === software.id)) result.push(software)
      if (result.length >= 40) break
    }
    for (const software of scored) {
      if (!result.some((entry) => entry.id === software.id)) result.push(software)
      if (result.length >= 40) break
    }

    if (result.length < 6) {
      const fallback = [...pool]
        .sort((a, b) => (b.repository?.stars ?? 0) - (a.repository?.stars ?? 0))
        .slice(0, 30)
      for (const software of fallback) {
        if (!result.some((entry) => entry.id === software.id)) result.push(software)
      }
    }

    return { list: result, live }
  }

  /** Lower-cased, accent-free text of a record, used for every match test. */
  private haystack(software: Software): string {
    return fold(
      [
        software.name,
        software.tagline,
        software.description,
        software.developer,
        software.tags.join(' '),
        software.categories.join(' ')
      ].join(' ')
    )
  }

  /** A request word followed by the English words it stands for. */
  private expand(tokens: string[]): string[] {
    const expanded: string[] = []
    for (const token of tokens) {
      expanded.push(token)
      const mapped = TERMS[token]
      if (mapped) expanded.push(...mapped)
    }
    return [...new Set(expanded)]
  }

  /**
   * How many of the request's own words a record actually answers, counted one
   * by one (a French word counts when its English equivalent is present). This
   * is what separates a real match from a record that merely shares a single
   * common word such as “text”.
   */
  private coverage(software: Software, tokens: string[]): number {
    if (tokens.length === 0) return 0
    const haystack = this.haystack(software)
    let matched = 0
    for (const token of tokens) {
      const variants = [token, ...(TERMS[token] ?? [])]
      const hit = variants.some((variant) => {
        if (software.name.toLowerCase().includes(variant)) return true
        if (software.tags.some((tag) => tag.toLowerCase().includes(variant))) return true
        if (software.categories.some((category) => category.includes(variant))) return true
        return haystack.includes(variant)
      })
      if (hit) matched += 1
    }
    return matched
  }

  /**
   * Ordering score only. It must never decide relevance on its own: the bonus
   * for a verified record once made every verified entry look like a match,
   * which filled the pool with unrelated software.
   */
  private keywordScore(software: Software, tokens: string[]): number {
    const haystack = this.haystack(software)
    let score = 0
    for (const token of this.expand(tokens)) {
      if (software.name.toLowerCase().includes(token)) score += 6
      if (software.tags.some((tag) => tag.toLowerCase().includes(token))) score += 3
      if (software.categories.some((category) => category.includes(token))) score += 3
      if (haystack.includes(token)) score += 1
    }
    if (software.verification === 'verified') score += 1
    return score
  }

  private rankCandidates(candidates: Software[], question: string): Software[] {
    const tokens = this.tokens(question)
    return [...candidates].sort((a, b) => this.keywordScore(b, tokens) - this.keywordScore(a, tokens))
  }

  private localAnswer(
    shortlist: Software[],
    considered: number,
    aiNotice: string | null = null,
    weak = false,
    liveCount = 0
  ): FinderResult {
    const matches = shortlist.slice(0, 6).map((software) => ({
      softwareId: software.id,
      reason:
        software.tagline && software.tagline.length > 0
          ? software.tagline
          : `Matches your description through its categories and tags.`
    }))

    const suggestions = [
      shortlist[0]?.categories[0],
      shortlist[1]?.categories[0],
      shortlist[2]?.categories[0]
    ].filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index)

    const plural = matches.length === 1 ? 'match' : 'matches'
    const fromGithub =
      liveCount > 0
        ? ` ${liveCount} of them ${liveCount === 1 ? 'was' : 'were'} pulled from a live GitHub search.`
        : ''
    const answer = weak
      ? 'I could not match those words to anything yet. Here are some well-known projects you can browse instead — try rephrasing, or describe the features you need.'
      : matches.length === 0
        ? 'Nothing matches that description yet. Try describing the features you need.'
        : aiNotice
          ? `I found ${matches.length} ${plural} based on your description. They were ranked directly from catalogue and GitHub data because your AI model could not be used.${fromGithub}`
          : `I found ${matches.length} ${plural} based on your description. AI is off, so these were ranked directly from catalogue and GitHub data.${fromGithub}`

    return {
      answer,
      matches,
      suggestions,
      aiGenerated: false,
      considered,
      weak,
      catalogEmptyNotice: null,
      aiNotice
    }
  }

  private async modelAnswer(
    question: string,
    history: FinderRequest['history'],
    shortlist: Software[],
    considered: number,
    weak: boolean,
    signal?: AbortSignal
  ): Promise<FinderResult | null> {
    if (shortlist.length === 0) return null

    const language = settingsService.get().language
    const languageInstruction =
      language === 'fr' ? 'Respond in French (Français).' : 'Respond in English.'

    const catalogue = shortlist
      .map((software) => {
        const repo = software.repository?.fullName ?? software.id
        return `- id: ${software.id}\n  name: ${software.name}\n  developer: ${software.developer}\n  repository: ${repo}\n  summary: ${software.tagline}\n  categories: ${software.categories.join(', ')}`
      })
      .join('\n')

    const system = [
      'You are the discovery assistant inside SOURCE, a desktop software catalogue.',
      'You may ONLY discuss the software listed in the candidate list below.',
      'Never invent software, developers, repositories, features, versions or download links.',
      'You are not required to recommend anything. Keep a candidate only when it genuinely answers the request; if none of them do, return an empty "matches" list instead of picking the closest unrelated entry.',
      'In "answer", write one short natural paragraph of two to four sentences that describes the software you recommend and why it fits what was asked. Describe what the software actually does, using only what the candidate list says about it. Never answer with a bare list of names, and never open with "I found".',
      'When nothing fits, use "answer" to say so plainly in one or two sentences and suggest how the request could be rephrased.',
      'Keep every entry of "suggestions" a short natural search phrase, never a repository identifier or a file name.',
      languageInstruction,
      'Answer with a JSON object and nothing else, using this exact shape:',
      '{"answer": string, "matches": [{"id": string, "reason": string}], "suggestions": string[]}',
      'The "id" values must be copied exactly from the candidate list.'
    ].join(' ')

    const context = [
      `Candidate list:\n${catalogue}`,
      history.length > 0
        ? `Recent conversation:\n${history
            .slice(-4)
            .map((entry) => `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.content}`)
            .join('\n')}`
        : '',
      `User request: ${question}`
    ]
      .filter((part) => part.length > 0)
      .join('\n\n')

    const raw = await this.chat(
      [
        { role: 'system', content: system },
        { role: 'user', content: context }
      ],
      { temperature: 0.1, maxTokens: 900, signal }
    )

    const parsed = parseFinderJson(raw)
    if (!parsed) return null

    const byId = new Map(shortlist.map((software) => [software.id, software]))
    const matches = parsed.matches
      .map((match) => {
        const software = byId.get(match.id)
        if (!software) return null
        return {
          softwareId: software.id,
          reason: sanitise(match.reason) || software.tagline
        }
      })
      .filter((value): value is { softwareId: string; reason: string } => value !== null)
      .slice(0, 6)

    const answer = sanitise(parsed.answer)
    if (answer.length === 0 && matches.length === 0) return null

    return {
      answer:
        answer.length > 0
          ? answer
          : 'Here is what matches your request from the catalogue.',
      matches,
      suggestions: parsed.suggestions.map(sanitise).filter((value) => value.length > 0).slice(0, 6),
      aiGenerated: true,
      considered,
      weak,
      catalogEmptyNotice: null
    }
  }
}

function sanitise(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 600) : ''
}

/** Lower-cases and folds accents, so that “écran” and “ecran” are one word. */
function fold(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function emptyFinderResult(): FinderResult {
  return {
    answer: '',
    matches: [],
    suggestions: [],
    aiGenerated: false,
    considered: 0,
    weak: false,
    catalogEmptyNotice: null
  }
}

/** A result the interface must throw away: the user stopped the request. */
function cancelledFinderResult(): FinderResult {
  return { ...emptyFinderResult(), cancelled: true }
}

/**
 * Short, stable fingerprint of the conversation so far. Two requests that share
 * the same wording but happen after different exchanges must not share a cached
 * answer.
 */
function hashHistory(history: FinderRequest['history']): string {
  const joined = history.map((entry) => `${entry.role}:${entry.content}`).join('\n')
  let hash = 0
  for (let index = 0; index < joined.length; index += 1) {
    hash = (Math.imul(31, hash) + joined.charCodeAt(index)) | 0
  }
  return (hash >>> 0).toString(36)
}

interface ParsedFinder {
  answer: string
  matches: Array<{ id: string; reason: string }>
  suggestions: string[]
}

/**
 * Reads the {"queries": [...]} reply of the rewrite prompt. Every value is
 * reduced to plain words before use, so a model that answers with punctuation
 * or a GitHub qualifier cannot alter the query SOURCE then runs.
 */
function parseQueryJson(raw: string): string[] {
  if (!raw) return []
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const body = fenced ? fenced[1] : raw
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return []

  try {
    const parsed = JSON.parse(body.slice(start, end + 1)) as { queries?: unknown }
    if (!Array.isArray(parsed.queries)) return []
    return parsed.queries
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim())
      .filter((value) => value.length > 2)
      .slice(0, 3)
  } catch {
    return []
  }
}

/** Tolerant JSON extraction: models sometimes wrap output in prose or fences. */
function parseFinderJson(raw: string): ParsedFinder | null {
  if (!raw) return null
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const body = fenced ? fenced[1] : raw
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) return null

  try {
    const parsed = JSON.parse(body.slice(start, end + 1)) as {
      answer?: unknown
      matches?: Array<{ id?: unknown; reason?: unknown }>
      suggestions?: unknown
    }
    const matches = Array.isArray(parsed.matches)
      ? parsed.matches
          .map((match) => ({
            id: typeof match?.id === 'string' ? match.id : '',
            reason: typeof match?.reason === 'string' ? match.reason : ''
          }))
          .filter((match) => match.id !== '')
      : []
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.filter((value): value is string => typeof value === 'string')
      : []

    return {
      answer: typeof parsed.answer === 'string' ? parsed.answer : '',
      matches,
      suggestions
    }
  } catch {
    return null
  }
}

export const aiService = new AIService()
