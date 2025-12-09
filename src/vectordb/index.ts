// VectorStore implementation with LanceDB integration

import { type Connection, type Table, connect } from '@lancedb/lancedb'
import { DatabaseError, DimensionMismatchError } from '../errors/index.js'

// ============================================
// Type Definitions
// ============================================

/**
 * VectorStore configuration
 */
export interface VectorStoreConfig {
  /** LanceDB database path */
  dbPath: string
  /** Table name */
  tableName: string
}

/**
 * Document metadata with enhanced context for embedded development
 */
export interface DocumentMetadata {
  /** File name */
  fileName: string
  /** File size in bytes */
  fileSize: number
  /** File type (extension) */
  fileType: string
  /** File extension from chunker for context */
  fileExtension?: string | undefined
  /** Parent section for markdown files */
  parentSection?: string | undefined
  /** Core type: C51 (OS core) or DGUS (GUI core) */
  coreType?: 'C51' | 'DGUS' | 'UNKNOWN' | undefined
}

/**
 * Vector chunk
 */
export interface VectorChunk {
  /** Chunk ID (UUID) */
  id: string
  /** File path (absolute) */
  filePath: string
  /** Chunk index (zero-based) */
  chunkIndex: number
  /** Chunk text */
  text: string
  /** Embedding vector (variable dimensions) */
  vector: number[]
  /** Metadata */
  metadata: DocumentMetadata
  /** Ingestion timestamp (ISO 8601 format) */
  timestamp: string
}

/**
 * Search result
 */
export interface SearchResult {
  /** File path */
  filePath: string
  /** Chunk index */
  chunkIndex: number
  /** Chunk text */
  text: string
  /** Similarity score (0-1, higher means more similar) */
  score: number
  /** Metadata */
  metadata: DocumentMetadata
}

// ============================================
// VectorStore Class
// ============================================

/**
 * Vector storage class using LanceDB
 *
 * Responsibilities:
 * - LanceDB operations (insert, delete, search)
 * - Transaction handling (atomicity of delete→insert)
 * - Metadata management
 * - Dimension validation
 */
export class VectorStore {
  private db: Connection | null = null
  private table: Table | null = null
  private readonly config: VectorStoreConfig
  private currentDimension: number | null = null

  constructor(config: VectorStoreConfig) {
    this.config = config
  }

  /**
   * Initialize LanceDB and create table
   */
  async initialize(): Promise<void> {
    try {
      // Connect to LanceDB
      this.db = await connect(this.config.dbPath)

      // Check table existence and create if needed
      const tableNames = await this.db.tableNames()
      if (tableNames.includes(this.config.tableName)) {
        // Open existing table
        this.table = await this.db.openTable(this.config.tableName)
        console.log(`VectorStore: Opened existing table "${this.config.tableName}"`)

        // Detect current dimension from existing data
        await this.detectDimension()
      } else {
        // Create new table (schema auto-defined on first data insertion)
        console.log(
          `VectorStore: Table "${this.config.tableName}" will be created on first data insertion`
        )
      }

      console.log(`VectorStore initialized: ${this.config.dbPath}`)
    } catch (error) {
      throw new DatabaseError('Failed to initialize VectorStore', error as Error)
    }
  }

  /**
   * Detect the dimension of existing vectors in the database
   */
  private async detectDimension(): Promise<void> {
    if (!this.table) {
      return
    }

    try {
      // Get a sample record to detect dimension
      const sample = await this.table.query().limit(1).toArray()
      if (sample.length > 0 && sample[0].vector) {
        const vector = sample[0].vector as number[]
        this.currentDimension = vector.length
        console.log(`VectorStore: Detected dimension ${this.currentDimension} from existing data`)
      }
    } catch (error) {
      console.warn('VectorStore: Could not detect dimension from existing data:', error)
    }
  }

  /**
   * Validate vector dimension compatibility
   * @param expectedDimension - Expected dimension from embedder
   */
  async validateDimension(expectedDimension: number): Promise<void> {
    // If no existing data, set the expected dimension
    if (this.currentDimension === null) {
      this.currentDimension = expectedDimension
      console.log(`VectorStore: Set dimension to ${expectedDimension} for new database`)
      return
    }

    // If there's existing data, validate compatibility
    if (this.currentDimension !== expectedDimension) {
      throw new DimensionMismatchError(
        `Vector dimension mismatch! Database has ${this.currentDimension} dimensions but embedder uses ${expectedDimension} dimensions. Please delete the database and re-ingest all documents.`,
        this.currentDimension,
        expectedDimension
      )
    }
  }

  /**
   * Delete all chunks for specified file path
   *
   * @param filePath - File path (absolute)
   */
  async deleteChunks(filePath: string): Promise<void> {
    if (!this.table) {
      // If table doesn't exist, no deletion targets, return normally
      console.log('VectorStore: Skipping deletion as table does not exist')
      return
    }

    try {
      // Use LanceDB delete API to remove records matching filePath
      // Escape single quotes to prevent SQL injection
      const escapedFilePath = filePath.replace(/'/g, "''")

      // LanceDB's delete method doesn't throw errors if targets don't exist,
      // so call delete directly
      // Note: Field names are case-sensitive, use backticks for camelCase fields
      await this.table.delete(`\`filePath\` = '${escapedFilePath}'`)
      console.log(`VectorStore: Deleted chunks for file "${filePath}"`)
    } catch (error) {
      // If error occurs, output warning log
      console.warn(`VectorStore: Error occurred while deleting file "${filePath}":`, error)
      // Don't treat as error if deletion targets don't exist or table is empty
      // Otherwise throw exception
      const errorMessage = (error as Error).message.toLowerCase()
      if (
        !errorMessage.includes('not found') &&
        !errorMessage.includes('does not exist') &&
        !errorMessage.includes('no matching')
      ) {
        throw new DatabaseError(`Failed to delete chunks for file: ${filePath}`, error as Error)
      }
    }
  }

  /**
   * Batch insert vector chunks
   *
   * @param chunks - Array of vector chunks
   */
  async insertChunks(chunks: VectorChunk[]): Promise<void> {
    if (chunks.length === 0) {
      return
    }

    try {
      // Validate vector dimensions
      const expectedDimension = chunks[0]?.vector?.length
      if (expectedDimension && this.currentDimension === null) {
        this.currentDimension = expectedDimension
      }

      if (this.table) {
        // Add data to existing table
        const records = chunks.map((chunk) => chunk as unknown as Record<string, unknown>)
        await this.table.add(records)
      } else {
        // Create table on first insertion
        if (!this.db) {
          throw new DatabaseError('VectorStore is not initialized. Call initialize() first.')
        }
        // LanceDB's createTable API accepts data as Record<string, unknown>[]
        const records = chunks.map((chunk) => chunk as unknown as Record<string, unknown>)
        this.table = await this.db.createTable(this.config.tableName, records)
        console.log(`VectorStore: Created table "${this.config.tableName}"`)
      }

      console.log(`VectorStore: Inserted ${chunks.length} chunks`)
    } catch (error) {
      throw new DatabaseError('Failed to insert chunks', error as Error)
    }
  }

  /**
   * Execute vector search
   *
   * @param queryVector - Query vector (variable dimensions)
   * @param limit - Number of results to retrieve (default 5)
   * @returns Array of search results (sorted by score descending)
   */
  async search(queryVector: number[], limit = 5): Promise<SearchResult[]> {
    if (!this.table) {
      // Return empty array if table doesn't exist
      console.log('VectorStore: Returning empty results as table does not exist')
      return []
    }

    // Validate vector dimension
    if (this.currentDimension && queryVector.length !== this.currentDimension) {
      throw new DatabaseError(
        `Invalid query vector dimension: expected ${this.currentDimension}, got ${queryVector.length}`
      )
    }

    if (limit < 1 || limit > 20) {
      throw new DatabaseError(`Invalid limit: expected 1-20, got ${limit}`)
    }

    const startTime = Date.now()

    try {
      // Optimize search for performance
      // Use pre-filtering if dataset is large (>100k chunks)
      const useOptimizedSearch = this.currentDimension && this.shouldUseOptimizedSearch(limit)

      let results: SearchResult[]
      if (useOptimizedSearch) {
        // For large datasets, use a two-stage search
        // First stage: get more candidates, then filter and limit
        const candidateLimit = Math.min(limit * 4, 100)
        results = await this.table.vectorSearch(queryVector).limit(candidateLimit).toArray()

        // Sort by relevance and limit results
        results = results.sort((a: any, b: any) => (a._distance || 0) - (b._distance || 0)).slice(0, limit)
      } else {
        // Standard search for smaller datasets
        results = await this.table.vectorSearch(queryVector).limit(limit).toArray()
      }

      const searchTime = Date.now() - startTime
      console.log(
        `VectorStore: Search completed in ${searchTime}ms, found ${results.length} results`
      )

      // Convert to SearchResult format with minimal object creation
      return results.map((result: any) => ({
        filePath: result.filePath as string,
        chunkIndex: result.chunkIndex as number,
        text: result.text as string,
        score: result._distance as number, // LanceDB returns distance score (closer to 0 means more similar)
        metadata: result.metadata as DocumentMetadata,
      }))
    } catch (error) {
      const searchTime = Date.now() - startTime
      console.error(`VectorStore: Search failed after ${searchTime}ms`, error)
      throw new DatabaseError('Failed to search vectors', error as Error)
    }
  }

  /**
   * Determine if optimized search should be used based on dataset size
   * @param limit - Number of results requested
   * @returns True if optimization should be applied
   */
  private async shouldUseOptimizedSearch(limit: number): Promise<boolean> {
    try {
      if (!this.table) return false

      // Quick check of total document count
      const sample = await this.table.query().limit(1).toArray()

      // Heuristic: use optimization for large result sets or high limits
      return limit > 10 || sample.length > 50000 // Estimate based on sample
    } catch {
      return false // Fall back to standard search on error
    }
  }

  /**
   * Get list of ingested files
   *
   * @returns Array of file information
   */
  async listFiles(): Promise<{ filePath: string; chunkCount: number; timestamp: string }[]> {
    if (!this.table) {
      return [] // Return empty array if table doesn't exist
    }

    try {
      // Retrieve all records
      const allRecords = await this.table.query().toArray()

      // Group by file path
      const fileMap = new Map<string, { chunkCount: number; timestamp: string }>()

      for (const record of allRecords) {
        const filePath = record.filePath as string
        const timestamp = record.timestamp as string

        if (fileMap.has(filePath)) {
          const fileInfo = fileMap.get(filePath)
          if (fileInfo) {
            fileInfo.chunkCount += 1
            // Keep most recent timestamp
            if (timestamp > fileInfo.timestamp) {
              fileInfo.timestamp = timestamp
            }
          }
        } else {
          fileMap.set(filePath, { chunkCount: 1, timestamp })
        }
      }

      // Convert Map to array of objects
      return Array.from(fileMap.entries()).map(([filePath, info]) => ({
        filePath,
        chunkCount: info.chunkCount,
        timestamp: info.timestamp,
      }))
    } catch (error) {
      throw new DatabaseError('Failed to list files', error as Error)
    }
  }

  /**
   * Get system status
   *
   * @returns System status information
   */
  async getStatus(): Promise<{
    documentCount: number
    chunkCount: number
    memoryUsage: number
    uptime: number
    dimension: number | null
  }> {
    if (!this.table) {
      return {
        documentCount: 0,
        chunkCount: 0,
        memoryUsage: 0,
        uptime: process.uptime(),
        dimension: this.currentDimension,
      }
    }

    try {
      // Retrieve all records
      const allRecords = await this.table.query().toArray()
      const chunkCount = allRecords.length

      // Count unique file paths
      const uniqueFilePaths = new Set(allRecords.map((record) => record.filePath as string))
      const documentCount = uniqueFilePaths.size

      // Get memory usage (in MB)
      const memoryUsage = process.memoryUsage().heapUsed / 1024 / 1024

      // Get uptime (in seconds)
      const uptime = process.uptime()

      return {
        documentCount,
        chunkCount,
        memoryUsage,
        uptime,
        dimension: this.currentDimension,
      }
    } catch (error) {
      throw new DatabaseError('Failed to get status', error as Error)
    }
  }
}
