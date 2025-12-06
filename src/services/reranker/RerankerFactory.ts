// Factory for creating reranker instances

import { FactoryError } from '../../errors/index.js'
import type { IReranker } from '../../interfaces/IReranker.js'
import type { SearchResult } from '../../vectordb/index.js'
import { LocalReranker, type LocalRerankerConfig } from './LocalReranker.js'
import { QwenReranker, type QwenRerankerConfig } from './QwenReranker.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Reranker provider type
 */
export type RerankerProvider = 'local' | 'qwen' | 'none'

/**
 * Reranker factory configuration
 */
export interface RerankerFactoryConfig {
  /** Reranker provider */
  provider: RerankerProvider
  /** Local reranker configuration */
  local?: LocalRerankerConfig
  /** Qwen reranker configuration */
  qwen?: QwenRerankerConfig
}

/**
 * Unified reranker configuration
 */
export interface UnifiedRerankerConfig {
  /** Reranker provider */
  provider: RerankerProvider
  /** Model name */
  modelName?: string
  /** API key (for Qwen) */
  apiKey?: string
  /** Cache directory (for local) */
  cacheDir?: string
  /** Batch size */
  batchSize?: number
  /** Maximum documents per request (for API) */
  maxDocuments?: number
  /** Custom instruction (for API) */
  instruct?: string
}

// ============================================

/**
 * No-op reranker for when reranking is disabled
 */
class NoOpReranker implements IReranker {
  async initialize(): Promise<void> {
    // No initialization needed
  }

  async rerank(_query: string, documents: SearchResult[]): Promise<SearchResult[]> {
    // Return documents unchanged
    return documents
  }
}

// ============================================
// RerankerFactory Class
// ============================================

/**
 * Factory for creating reranker instances based on configuration
 */
export class RerankerFactory {
  /**
   * Create a reranker instance based on configuration
   * @param config - Reranker configuration
   * @returns Reranker instance
   */
  static create(config: RerankerFactoryConfig): IReranker {
    switch (config.provider) {
      case 'local':
        if (!config.local) {
          throw new FactoryError(
            'Local reranker configuration is required when provider is "local"'
          )
        }
        return new LocalReranker(config.local)

      case 'qwen':
        if (!config.qwen) {
          throw new FactoryError('Qwen reranker configuration is required when provider is "qwen"')
        }
        return new QwenReranker(config.qwen)

      case 'none':
        return new NoOpReranker()

      default:
        throw new FactoryError(`Unsupported reranker provider: ${config.provider}`)
    }
  }

  /**
   * Create a reranker instance from unified configuration
   * @param config - Unified reranker configuration
   * @returns Reranker instance
   */
  static createFromUnified(config: UnifiedRerankerConfig): IReranker {
    switch (config.provider) {
      case 'local':
        return new LocalReranker({
          modelName: config.modelName || 'Xenova/bge-reranker-base',
          cacheDir: config.cacheDir || './models/',
          batchSize: config.batchSize || 8,
        })

      case 'qwen': {
        if (!config.apiKey) {
          throw new FactoryError('API key is required when provider is "qwen"')
        }
        const qwenConfig = {
          apiKey: config.apiKey,
          modelName: config.modelName || 'qwen3-rerank',
          maxDocuments: config.maxDocuments || 500,
        }
        if (config.instruct) (qwenConfig as any).instruct = config.instruct
        return new QwenReranker(qwenConfig)
      }

      case 'none':
        return new NoOpReranker()

      default:
        throw new FactoryError(`Unsupported reranker provider: ${config.provider}`)
    }
  }

  /**
   * Get default configuration for a provider
   * @param provider - Reranker provider
   * @returns Default configuration
   */
  static getDefaultConfig(provider: RerankerProvider): Partial<UnifiedRerankerConfig> {
    switch (provider) {
      case 'local':
        return {
          provider: 'local',
          modelName: 'Xenova/bge-reranker-base',
          batchSize: 8,
          cacheDir: './models/',
        }

      case 'qwen':
        return {
          provider: 'qwen',
          modelName: 'qwen3-rerank',
          maxDocuments: 500,
          instruct: 'Given a web search query, retrieve relevant passages that answer the query.',
        }

      case 'none':
        return {
          provider: 'none',
        }

      default:
        throw new FactoryError(`Unsupported reranker provider: ${provider}`)
    }
  }
}
