import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SecretsStatus } from '@shared/types'

interface StoredSecrets {
  githubToken?: string
  cloudApiKey?: string
  /** Identifies which cloud provider the stored key belongs to. */
  cloudProviderId?: string
}

/**
 * Credential storage.
 *
 * API keys are encrypted with the operating system keychain through Electron's
 * safeStorage when it is available. When it is not (for example on a machine
 * without a usable keyring) SOURCE refuses to persist secrets at all and only
 * keeps them in memory for the current session, rather than writing plaintext
 * credentials to disk.
 */
export class SecretStore {
  private readonly file = join(app.getPath('userData'), 'credentials.bin')
  private memory: StoredSecrets = {}
  private loaded = false

  private get encryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  private load(): void {
    if (this.loaded) return
    this.loaded = true
    if (!this.encryptionAvailable || !existsSync(this.file)) return
    try {
      const buffer = readFileSync(this.file)
      const decrypted = safeStorage.decryptString(buffer)
      this.memory = JSON.parse(decrypted) as StoredSecrets
    } catch (error) {
      console.error('[secrets] unable to decrypt credentials, discarding', error)
      try {
        renameSync(this.file, `${this.file}.corrupt-${Date.now()}`)
      } catch {
        /* best effort */
      }
      this.memory = {}
    }
  }

  private persist(): void {
    if (!this.encryptionAvailable) return
    try {
      const payload = JSON.stringify(this.memory)
      writeFileSync(this.file, safeStorage.encryptString(payload))
    } catch (error) {
      console.error('[secrets] unable to persist credentials', error)
    }
  }

  getStatus(): SecretsStatus {
    this.load()
    return {
      githubToken: Boolean(this.memory.githubToken),
      cloudApiKey: this.memory.cloudApiKey ? (this.memory.cloudProviderId ?? 'unknown') : null,
      encryptionAvailable: this.encryptionAvailable
    }
  }

  getGithubToken(): string | null {
    this.load()
    return this.memory.githubToken ?? null
  }

  setGithubToken(token: string | null): SecretsStatus {
    this.load()
    if (token && token.trim().length > 0) this.memory.githubToken = token.trim()
    else delete this.memory.githubToken
    this.persist()
    return this.getStatus()
  }

  getCloudKey(providerId?: string): string | null {
    this.load()
    if (!this.memory.cloudApiKey) return null
    if (providerId && this.memory.cloudProviderId && this.memory.cloudProviderId !== providerId) return null
    return this.memory.cloudApiKey
  }

  setCloudKey(providerId: string, key: string | null): SecretsStatus {
    this.load()
    if (key && key.trim().length > 0) {
      this.memory.cloudApiKey = key.trim()
      this.memory.cloudProviderId = providerId
    } else {
      delete this.memory.cloudApiKey
      delete this.memory.cloudProviderId
    }
    this.persist()
    return this.getStatus()
  }

  /** True when a credential would survive a restart. */
  get persists(): boolean {
    this.load()
    return this.encryptionAvailable && existsSync(this.file)
  }
}

export const secretStore = new SecretStore()
