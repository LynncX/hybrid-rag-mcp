// VectorStore interface for database abstraction

import type { SearchResult, VectorChunk } from '../vectordb/index.js'

// ============================================
// Type Definitions
// ============================================

/**
 * VectorStore interface for database operations
 */
export interface IVectorStore {
  /**
   * Initialize the vector database
   */
  initialize(): Promise<void>

  /**
   * Delete all chunks for specified file path
   * @param filePath - File path (absolute)
   */
  deleteChunks(filePath: string): Promise<void>

  /**
   * Batch insert vector chunks
   * @param chunks - Array of vector chunks
   */
  insertChunks(chunks: VectorChunk[]): Promise<void>

  /**
   * Execute vector search
   * @param queryVector - Query vector
   * @param limit - Number of results to retrieve
   * @returns Array of search results (sorted by score descending)
   */
  search(queryVector: number[], limit?: number): Promise<SearchResult[]>

  /**
   * Get list of ingested files
   * @returns Array of file information
   */
  listFiles(): Promise<{ filePath: string; chunkCount: number; timestamp: string }[]>

  /**
   * Get system status
   * @returns System status information
   */
  getStatus(): Promise<{
    documentCount: number
    chunkCount: number
    memoryUsage: number
    uptime: number
  }>

  /**
   * Validate vector dimension compatibility
   * @param expectedDimension - Expected vector dimension
   * @returns True if compatible, throws error if not
   */
  validateDimension(expectedDimension: number): Promise<boolean>
}
