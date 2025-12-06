// Qwen API reranker implementation for Alibaba Cloud

import axios, { type AxiosInstance, type AxiosResponse } from 'axios'
import { RerankingError } from '../../errors/index.js'
import type { IReranker } from '../../interfaces/IReranker.js'
import type { SearchResult } from '../../vectordb/index.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Qwen reranker configuration
 */
export interface QwenRerankerConfig {
  /** API key for Alibaba Cloud */
  apiKey: string
  /** Model name (e.g., 'qwen3-rerank') */
  modelName: string
  /** Base URL for API */
  baseUrl?: string
  /** Maximum documents per request (API limit: 500) */
  maxDocuments?: number
  /** Custom instruction for reranking task */
  instruct?: string
}

/**
 * Qwen reranker API request structure
 */
interface QwenRerankRequest {
  model: string
  input: {
    query: string
    documents: string[]
  }
  parameters?: {
    top_n?: number
    return_documents?: boolean
    instruct?: string
  }
}

/**
 * Qwen reranker API response structure
 */
interface QwenRerankResponse {
  output: {
    results: Array<{
      index: number
      relevance_score: number
      document?: {
        text: string
      }
    }>
  }
  usage: {
    total_tokens: number
  }
  request_id: string
}

// ============================================
// QwenReranker Class
// ============================================

/**
 * Qwen reranker using Alibaba Cloud API
 *
 * Responsibilities:
 * - Rerank documents via API
 * - Handle API authentication and rate limiting
 * - Process up to 500 documents per request
 */
export class QwenReranker implements IReranker {
  private readonly client: AxiosInstance
  private readonly config: Required<QwenRerankerConfig>

  constructor(config: QwenRerankerConfig) {
    if (!config.apiKey) {
      throw new RerankingError('API key is required for Qwen reranker')
    }

    this.config = {
      apiKey: config.apiKey,
      modelName: config.modelName,
      baseUrl:
        config.baseUrl ||
        'https://dashscope.aliyuncs.com/api/v1/services/rerank/text-rerank/text-rerank',
      maxDocuments: config.maxDocuments || 500,
      instruct:
        config.instruct ||
        'Given a web search query, retrieve relevant passages that answer the query.',
    }

    // Initialize axios client
    this.client = axios.create({
      baseURL: this.config.baseUrl,
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000, // 60 seconds timeout for reranking
    })
  }

  /**
   * Initialize the reranker (validate API connection)
   */
  async initialize(): Promise<void> {
    try {
      console.log(`QwenReranker: Initializing with model "${this.config.modelName}"...`)

      // Test API connection with a simple request
      const testDocuments: SearchResult[] = [
        {
          filePath: '/test/doc1.txt',
          chunkIndex: 0,
          text: 'This is a test document about machine learning.',
          score: 0.5,
          metadata: { fileName: 'doc1.txt', fileSize: 100, fileType: 'txt' },
        },
        {
          filePath: '/test/doc2.txt',
          chunkIndex: 0,
          text: 'This is about cooking recipes.',
          score: 0.3,
          metadata: { fileName: 'doc2.txt', fileSize: 100, fileType: 'txt' },
        },
      ]

      await this.rerank('machine learning', testDocuments)

      console.log('QwenReranker: Initialized successfully')
    } catch (error) {
      throw new RerankingError(
        `Failed to initialize QwenReranker: ${(error as Error).message}`,
        error as Error
      )
    }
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

    try {
      // Check API limits
      let documentsToProcess = documents
      if (documentsToProcess.length > this.config.maxDocuments) {
        console.warn(
          `QwenReranker: Truncating ${documentsToProcess.length} documents to ${this.config.maxDocuments} (API limit)`
        )
        documentsToProcess = documentsToProcess.slice(0, this.config.maxDocuments)
      }

      // Prepare request
      const request: QwenRerankRequest = {
        model: this.config.modelName,
        input: {
          query,
          documents: documentsToProcess.map((doc) => doc.text),
        },
        parameters: {
          top_n: documentsToProcess.length,
          return_documents: false, // We don't need the text back
          instruct: this.config.instruct,
        },
      }

      const response: AxiosResponse<QwenRerankResponse> = await this.client.post('', request)

      if (!response.data.output?.results) {
        throw new RerankingError('No reranking results returned from API')
      }

      // Map results back to original documents
      const rerankedDocs: SearchResult[] = response.data.output.results.map((result) => {
        const originalDoc = documents[result.index]
        if (!originalDoc) {
          throw new RerankingError(`Invalid document index: ${result.index}`)
        }

        return {
          ...originalDoc,
          score: result.relevance_score,
        }
      })

      console.log(`QwenReranker: Reranked ${documentsToProcess.length} documents`)
      return rerankedDocs
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const message = error.response?.data?.message || error.message
        throw new RerankingError(`Qwen API error: ${message}`, error)
      }
      throw new RerankingError(
        `Failed to rerank documents: ${(error as Error).message}`,
        error as Error
      )
    }
  }
}
