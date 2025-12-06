// Factory for creating embedder instances

import { FactoryError } from '../../errors/index.js'
import type { IEmbedder } from '../../interfaces/IEmbedder.js'
import { LocalEmbedder, type LocalEmbedderConfig } from './LocalEmbedder.js'
import { QwenEmbedder, type QwenEmbedderConfig } from './QwenEmbedder.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Embedder provider type
 */
export type EmbedderProvider = 'local' | 'qwen'

/**
 * Embedder factory configuration
 */
export interface EmbedderFactoryConfig {
  /** Embedding provider */
  provider: EmbedderProvider
  /** Local embedder configuration */
  local?: LocalEmbedderConfig
  /** Qwen embedder configuration */
  qwen?: QwenEmbedderConfig
}

/**
 * Unified embedder configuration
 */
export interface UnifiedEmbedderConfig {
  /** Embedding provider */
  provider: EmbedderProvider
  /** Model name */
  modelName: string
  /** API key (for Qwen) */
  apiKey?: string
  /** Cache directory (for local) */
  cacheDir?: string
  /** Batch size */
  batchSize?: number
  /** Vector dimension (for API models) */
  dimension?: number
}

// ============================================

// ============================================
// EmbedderFactory Class
// ============================================

/**
 * Factory for creating embedder instances based on configuration
 */
export class EmbedderFactory {
  /**
   * Create an embedder instance based on configuration
   * @param config - Embedder configuration
   * @returns Embedder instance
   */
  static create(config: EmbedderFactoryConfig): IEmbedder {
    switch (config.provider) {
      case 'local':
        if (!config.local) {
          throw new FactoryError(
            'Local embedder configuration is required when provider is "local"'
          )
        }
        return new LocalEmbedder(config.local)

      case 'qwen':
        if (!config.qwen) {
          throw new FactoryError('Qwen embedder configuration is required when provider is "qwen"')
        }
        return new QwenEmbedder(config.qwen)

      default:
        throw new FactoryError(`Unsupported embedder provider: ${config.provider}`)
    }
  }

  /**
   * Create an embedder instance from unified configuration
   * @param config - Unified embedder configuration
   * @returns Embedder instance
   */
  static createFromUnified(config: UnifiedEmbedderConfig): IEmbedder {
    switch (config.provider) {
      case 'local':
        return new LocalEmbedder({
          modelPath: config.modelName,
          batchSize: config.batchSize || 8,
          cacheDir: config.cacheDir || './models/',
        })

      case 'qwen': {
        if (!config.apiKey) {
          throw new FactoryError('API key is required when provider is "qwen"')
        }
        const qwenConfig = {
          apiKey: config.apiKey,
          modelName: config.modelName,
          batchSize: config.batchSize || 10,
        }
        if (config.dimension) (qwenConfig as any).dimension = config.dimension
        return new QwenEmbedder(qwenConfig)
      }

      default:
        throw new FactoryError(`Unsupported embedder provider: ${config.provider}`)
    }
  }

  /**
   * Get default configuration for a provider
   * @param provider - Embedder provider
   * @returns Default configuration
   */
  static getDefaultConfig(provider: EmbedderProvider): Partial<UnifiedEmbedderConfig> {
    switch (provider) {
      case 'local':
        return {
          provider: 'local',
          modelName: 'Xenova/all-MiniLM-L6-v2',
          batchSize: 8,
          cacheDir: './models/',
        }

      case 'qwen':
        return {
          provider: 'qwen',
          modelName: 'text-embedding-v4',
          dimension: 1024,
          batchSize: 10,
        }

      default:
        throw new FactoryError(`Unsupported embedder provider: ${provider}`)
    }
  }
}
