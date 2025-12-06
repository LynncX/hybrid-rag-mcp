// Qwen API embedder implementation for Alibaba Cloud

import axios, { type AxiosInstance, type AxiosResponse } from 'axios'
import { ApiError } from '../../errors/index.js'
import type { IEmbedder } from '../../interfaces/IEmbedder.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Qwen embedder configuration
 */
export interface QwenEmbedderConfig {
  /** API key for Alibaba Cloud */
  apiKey: string
  /** Model name (e.g., 'text-embedding-v4') */
  modelName: string
  /** Base URL for API */
  baseUrl?: string
  /** Vector dimension (default 1024 for text-embedding-v4) */
  dimension?: number
  /** Batch size for API calls */
  batchSize?: number
}

/**
 * Qwen API response structure
 */
interface QwenEmbeddingResponse {
  model: string
  object: string
  data: Array<{
    object: string
    embedding: number[]
    index: number
  }>
  usage: {
    prompt_tokens: number
    total_tokens: number
  }
  created: number
}

/**
 * Qwen API request structure
 */
interface QwenEmbeddingRequest {
  model: string
  input: string | string[]
  dimensions?: number
  parameters?: {
    text_type?: 'query' | 'document'
    output_type?: 'dense' | 'sparse' | 'dense&sparse'
  }
}

// ============================================
// Error Classes
// ============================================

// Using unified error handling from ../../errors/index.js

// ============================================
// QwenEmbedder Class
// ============================================

/**
 * Qwen embedding generation using Alibaba Cloud API
 *
 * Responsibilities:
 * - Generate embedding vectors via API (1024+ dimensions)
 * - Handle API authentication and rate limiting
 * - Batch processing with API limits
 */
export class QwenEmbedder implements IEmbedder {
  private readonly client: AxiosInstance
  private readonly config: Required<QwenEmbedderConfig>
  private readonly dimension: number

  constructor(config: QwenEmbedderConfig) {
    if (!config.apiKey) {
      throw new ApiError('API key is required for Qwen embedder')
    }

    this.config = {
      apiKey: config.apiKey,
      modelName: config.modelName,
      baseUrl: config.baseUrl || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      dimension: config.dimension || 1024, // Default for text-embedding-v4
      batchSize: config.batchSize || 10, // API limit is 10
    }

    this.dimension = this.config.dimension

    // Initialize axios client
    this.client = axios.create({
      baseURL: this.config.baseUrl,
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000, // 30 seconds timeout
    })
  }

  /**
   * Initialize the embedder (validate API connection)
   */
  async initialize(): Promise<void> {
    try {
      console.log(`QwenEmbedder: Initializing with model "${this.config.modelName}"...`)

      // Test API connection with a simple request
      const testResponse = await this.embed('test')

      if (testResponse.length !== this.dimension) {
        throw new ApiError(
          `Dimension mismatch: expected ${this.dimension}, got ${testResponse.length}`
        )
      }

      console.log(`QwenEmbedder: Initialized successfully with ${this.dimension} dimensions`)
    } catch (error) {
      throw new ApiError(
        `Failed to initialize QwenEmbedder: ${(error as Error).message}`,
        undefined,
        error as Error
      )
    }
  }

  /**
   * Convert single text to embedding vector
   * @param text - Text
   * @returns Embedding vector
   */
  async embed(text: string): Promise<number[]> {
    try {
      const request: QwenEmbeddingRequest = {
        model: this.config.modelName,
        input: text,
        dimensions: this.dimension,
      }

      const response: AxiosResponse<QwenEmbeddingResponse> = await this.client.post(
        '/embeddings',
        request
      )

      if (!response.data.data || response.data.data.length === 0) {
        throw new ApiError('No embedding data returned from API')
      }

      const embeddingData = response.data.data[0]
      if (!embeddingData?.embedding) {
        throw new ApiError('Invalid embedding data returned from API')
      }

      return embeddingData.embedding
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const message = error.response?.data?.error?.message || error.message
        throw new ApiError(`Qwen API error: ${message}`, error.response?.status, error)
      }
      throw new ApiError(
        `Failed to generate embedding: ${(error as Error).message}`,
        undefined,
        error as Error
      )
    }
  }

  /**
   * Convert multiple texts to embedding vectors with batch processing
   * @param texts - Array of texts
   * @returns Array of embedding vectors
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return []
    }

    try {
      const embeddings: number[][] = []

      // Process in batches according to API limit
      for (let i = 0; i < texts.length; i += this.config.batchSize) {
        const batch = texts.slice(i, i + this.config.batchSize)

        const request: QwenEmbeddingRequest = {
          model: this.config.modelName,
          input: batch,
          dimensions: this.dimension,
        }

        const response: AxiosResponse<QwenEmbeddingResponse> = await this.client.post(
          '/embeddings',
          request
        )

        if (!response.data.data || response.data.data.length === 0) {
          throw new ApiError('No embedding data returned from API')
        }

        // Sort by index to maintain order
        const sortedData = response.data.data.sort((a, b) => a.index - b.index)
        const batchEmbeddings = sortedData.map((item) => item.embedding)
        embeddings.push(...batchEmbeddings)
      }

      return embeddings
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const message = error.response?.data?.error?.message || error.message
        throw new ApiError(`Qwen API error: ${message}`, error.response?.status, error)
      }
      throw new ApiError(
        `Failed to generate batch embeddings: ${(error as Error).message}`,
        undefined,
        error as Error
      )
    }
  }

  /**
   * Get the dimension of the embedding vectors
   * @returns Vector dimension
   */
  getDimension(): number {
    return this.dimension
  }
}
