// Reranker interface for two-stage retrieval

import type { SearchResult } from '../vectordb/index.js'

// ============================================
// Type Definitions
// ============================================

/**
 * Reranker interface for refining vector search results
 */
export interface IReranker {
  /**
   * Initialize the reranker (download models, setup API connections, etc.)
   */
  initialize(): Promise<void>

  /**
   * Rerank documents based on query relevance
   * @param query - The search query
   * @param documents - The documents retrieved from VectorStore
   * @returns Reordered documents with updated scores
   */
  rerank(query: string, documents: SearchResult[]): Promise<SearchResult[]>
}
