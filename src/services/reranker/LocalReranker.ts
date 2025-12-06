// Local reranker implementation using Transformers.js

import { env, pipeline } from '@huggingface/transformers'
import { RerankingError } from '../../errors/index.js'
import type { IReranker } from '../../interfaces/IReranker.js'
import type { SearchResult } from '../../vectordb/index.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Local reranker configuration
 */
export interface LocalRerankerConfig {
  /** HuggingFace model path */
  modelName: string
  /** Model cache directory */
  cacheDir: string
  /** Batch size for processing */
  batchSize?: number
}

// ============================================
// LocalReranker Class
// ============================================

/**
 * Local reranker using Transformers.js cross-encoder models
 *
 * Responsibilities:
 * - Rerank documents based on query relevance
 * - Use cross-encoder models for better accuracy
 * - Batch processing for efficiency
 */
export class LocalReranker implements IReranker {
  private model: Awaited<ReturnType<typeof pipeline>> | null = null
  private initPromise: Promise<void> | null = null
  private readonly config: Required<LocalRerankerConfig>

  constructor(config: LocalRerankerConfig) {
    this.config = {
      modelName: config.modelName,
      cacheDir: config.cacheDir,
      batchSize: config.batchSize || 8,
    }
  }

  /**
   * Initialize the reranker model
   */
  async initialize(): Promise<void> {
    // Skip if already initialized
    if (this.model) {
      return
    }

    try {
      // Set cache directory BEFORE creating pipeline
      env.cacheDir = this.config.cacheDir

      console.log(`LocalReranker: Setting cache directory to "${this.config.cacheDir}"`)
      console.log(`LocalReranker: Loading model "${this.config.modelName}"...`)

      // Use cross-encoder pipeline for reranking
      this.model = await pipeline('text-classification', this.config.modelName)

      console.log('LocalReranker: Model loaded successfully')
    } catch (error) {
      throw new RerankingError(
        `Failed to initialize LocalReranker: ${(error as Error).message}`,
        error as Error
      )
    }
  }

  /**
   * Ensure model is initialized (lazy initialization)
   */
  private async ensureInitialized(): Promise<void> {
    // Already initialized
    if (this.model) {
      return
    }

    // Initialization already in progress, wait for it
    if (this.initPromise) {
      await this.initPromise
      return
    }

    // Start initialization
    console.log('LocalReranker: First use detected. Initializing model (may take 1-2 minutes)...')

    this.initPromise = this.initialize().catch((error) => {
      // Clear initPromise on failure to allow retry
      this.initPromise = null

      // Enhance error message with detailed guidance
      throw new RerankingError(
        `Failed to initialize reranker on first use: ${(error as Error).message}\n\nPossible causes:\n  • Network connectivity issues during model download\n  • Insufficient disk space\n  • Corrupted model cache\n\nRecommended actions:\n  1. Check your internet connection and try again\n  2. Ensure sufficient disk space is available\n  3. If problem persists, delete cache: ${this.config.cacheDir}\n  4. Then retry your query\n`,
        error as Error
      )
    })

    await this.initPromise
  }

  /**
   * Rerank documents based on query relevance
   * @param query - The search query
   * @param documents - The documents retrieved from VectorStore
   * @returns Reordered documents with updated scores
   */
  async rerank(query: string, documents: SearchResult[]): Promise<SearchResult[]> {
    if (documents.length === 0) {
      return []
    }

    if (documents.length === 1) {
      return documents
    }

    await this.ensureInitialized()

    try {
      // Prepare query-document pairs for scoring
      const pairs: string[] = []
      for (const doc of documents) {
        pairs.push(`${query} [SEP] ${doc.text}`)
      }

      // Process in batches
      const scores: number[] = []
      for (let i = 0; i < pairs.length; i += this.config.batchSize) {
        const batch = pairs.slice(i, i + this.config.batchSize)

        // Use type assertion to avoid complex Transformers.js type definitions
        const modelCall = this.model as (
          texts: string[],
          options: unknown
        ) => Promise<Array<{ label: string; score: number }>>

        const batchResults = await modelCall(batch, {})

        // Extract scores (assuming the model returns relevance scores)
        for (const result of batchResults) {
          scores.push(result.score)
        }
      }

      // Combine original documents with new scores
      const rerankedDocs: SearchResult[] = documents.map((doc, index) => ({
        ...doc,
        score: scores[index] || 0,
      }))

      // Sort by score (descending)
      rerankedDocs.sort((a, b) => b.score - a.score)

      console.log(`LocalReranker: Reranked ${documents.length} documents`)
      return rerankedDocs
    } catch (error) {
      throw new RerankingError(
        `Failed to rerank documents: ${(error as Error).message}`,
        error as Error
      )
    }
  }
}
