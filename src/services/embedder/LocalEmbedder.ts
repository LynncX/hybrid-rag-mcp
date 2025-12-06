// Local embedder implementation using Transformers.js

import { env, pipeline } from '@huggingface/transformers'
import { EmbeddingError } from '../../errors/index.js'
import type { IEmbedder } from '../../interfaces/IEmbedder.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Local embedder configuration
 */
export interface LocalEmbedderConfig {
  /** HuggingFace model path */
  modelPath: string
  /** Batch size */
  batchSize: number
  /** Model cache directory */
  cacheDir: string
}

// ============================================
// LocalEmbedder Class
// ============================================

/**
 * Local embedding generation using Transformers.js
 *
 * Responsibilities:
 * - Generate embedding vectors (384 dimensions for MiniLM)
 * - Transformers.js wrapper
 * - Batch processing
 */
export class LocalEmbedder implements IEmbedder {
  private model: Awaited<ReturnType<typeof pipeline>> | null = null
  private initPromise: Promise<void> | null = null
  private readonly config: LocalEmbedderConfig
  private readonly dimension: number

  constructor(config: LocalEmbedderConfig) {
    this.config = config
    // Set dimension based on model (MiniLM is 384)
    this.dimension = 384
  }

  /**
   * Initialize Transformers.js model
   */
  async initialize(): Promise<void> {
    // Skip if already initialized
    if (this.model) {
      return
    }

    try {
      // Set cache directory BEFORE creating pipeline
      env.cacheDir = this.config.cacheDir

      console.log(`LocalEmbedder: Setting cache directory to "${this.config.cacheDir}"`)
      console.log(`LocalEmbedder: Loading model "${this.config.modelPath}"...`)
      this.model = await pipeline('feature-extraction', this.config.modelPath)
      console.log('LocalEmbedder: Model loaded successfully')
    } catch (error) {
      throw new EmbeddingError(
        `Failed to initialize LocalEmbedder: ${(error as Error).message}`,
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
    console.log(
      'LocalEmbedder: First use detected. Initializing model (downloading ~90MB, may take 1-2 minutes)...'
    )

    this.initPromise = this.initialize().catch((error) => {
      // Clear initPromise on failure to allow retry
      this.initPromise = null

      // Enhance error message with detailed guidance
      throw new EmbeddingError(
        `Failed to initialize embedder on first use: ${(error as Error).message}\n\nPossible causes:\n  • Network connectivity issues during model download\n  • Insufficient disk space (need ~90MB)\n  • Corrupted model cache\n\nRecommended actions:\n  1. Check your internet connection and try again\n  2. Ensure sufficient disk space is available\n  3. If problem persists, delete cache: ${this.config.cacheDir}\n  4. Then retry your query\n`,
        error as Error
      )
    })

    await this.initPromise
  }

  /**
   * Convert single text to embedding vector
   * @param text - Text
   * @returns 384-dimensional vector
   */
  async embed(text: string): Promise<number[]> {
    // Lazy initialization: initialize on first use if not already initialized
    await this.ensureInitialized()

    try {
      // Return zero vector for empty string
      if (text.length === 0) {
        return new Array(this.dimension).fill(0)
      }

      // Use type assertion to avoid complex Transformers.js type definitions
      const options = { pooling: 'mean', normalize: true }
      const modelCall = this.model as (
        text: string,
        options: unknown
      ) => Promise<{ data: Float32Array }>
      const output = await modelCall(text, options)

      // Access raw data via .data property
      const embedding = Array.from(output.data)
      return embedding
    } catch (error) {
      throw new EmbeddingError(
        `Failed to generate embedding: ${(error as Error).message}`,
        error as Error
      )
    }
  }

  /**
   * Convert multiple texts to embedding vectors with batch processing
   * @param texts - Array of texts
   * @returns Array of 384-dimensional vectors
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    // Lazy initialization: initialize on first use if not already initialized
    await this.ensureInitialized()

    if (texts.length === 0) {
      return []
    }

    try {
      const embeddings: number[][] = []

      // Process in batches according to batch size
      // Use smaller batches for large datasets to reduce memory pressure
      const effectiveBatchSize = Math.min(this.config.batchSize, 16)

      for (let i = 0; i < texts.length; i += effectiveBatchSize) {
        const batch = texts.slice(i, i + effectiveBatchSize)

        // Process batch with controlled memory usage
        const batchEmbeddings = await Promise.all(batch.map((text) => this.embed(text)))

        // Free batch reference immediately
        embeddings.push(...batchEmbeddings)

        // Force garbage collection hint for large batches
        if (texts.length > 1000 && i % (effectiveBatchSize * 4) === 0) {
          if (global.gc) {
            global.gc()
          }
        }
      }

      return embeddings
    } catch (error) {
      throw new EmbeddingError(
        `Failed to generate batch embeddings: ${(error as Error).message}`,
        error as Error
      )
    }
  }

  /**
   * Get the dimension of the embedding vectors
   * @returns Vector dimension (384 for MiniLM)
   */
  getDimension(): number {
    return this.dimension
  }
}
