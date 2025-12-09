// RAGServer implementation with MCP tools (Hybrid RAG)

import { randomUUID } from 'node:crypto'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { DocumentChunker } from '../chunker/index.js'
import { RAGError } from '../errors/index.js'
import type { IEmbedder } from '../interfaces/IEmbedder.js'
import type { IReranker } from '../interfaces/IReranker.js'
import { DocumentParser } from '../parser/index.js'
import { EmbedderFactory } from '../services/embedder/EmbedderFactory.js'
import { PathUtils } from '../services/path/PathUtils.js'
import { RerankerFactory } from '../services/reranker/RerankerFactory.js'
import {
  ConfigMigration,
  type LegacyRAGServerConfig,
  type RAGServerConfig,
} from '../types/config.js'
import type { UnifiedEmbedderConfig } from '../services/embedder/EmbedderFactory.js'
import type { UnifiedRerankerConfig } from '../services/reranker/RerankerFactory.js'
import { type VectorChunk, VectorStore } from '../vectordb/index.js'

/**
 * query_documents tool input
 */
export interface QueryDocumentsInput {
  /** Natural language query */
  query: string
  /** Number of results to retrieve (default 5) */
  limit?: number
}

/**
 * ingest_file tool input
 */
export interface IngestFileInput {
  /** File path */
  filePath: string
}

/**
 * delete_file tool input
 */
export interface DeleteFileInput {
  /** File path */
  filePath: string
}

/**
 * ingest_file tool output
 */
export interface IngestResult {
  /** File path */
  filePath: string
  /** Chunk count */
  chunkCount: number
  /** Timestamp */
  timestamp: string
}

/**
 * query_documents tool output
 */
export interface QueryResult {
  /** File path */
  filePath: string
  /** Chunk index */
  chunkIndex: number
  /** Text with enhanced context */
  text: string
  /** Similarity score */
  score: number
  /** File metadata for context */
  metadata?: {
    fileName: string
    fileType: string
    fileExtension?: string | undefined
    parentSection?: string | undefined
    coreType?: string | undefined
  }
}

// ============================================
// RAGServer Class
// ============================================

/**
 * RAG server compliant with MCP Protocol (Hybrid RAG)
 *
 * Responsibilities:
 * - MCP tool integration (5 tools)
 * - Tool handler implementation
 * - Error handling
 * - Initialization (LanceDB, Transformers.js, API services)
 * - Hybrid embedding (Local + Qwen API)
 * - Two-stage retrieval with reranking
 * - Cross-platform Windows support
 */
export class RAGServer {
  private readonly server: Server
  private readonly vectorStore: VectorStore
  private readonly embedder: IEmbedder
  private readonly reranker: IReranker
  private readonly chunker: DocumentChunker
  private readonly parser: DocumentParser
  private readonly config: RAGServerConfig

  constructor(config: RAGServerConfig | LegacyRAGServerConfig) {
    this.server = new Server(
      { name: 'hybrid-rag-mcp-server', version: '3.0.0' },
      { capabilities: { tools: {} } }
    )

    // Auto-migrate legacy configuration if needed
    this.config = this.isLegacyConfig(config) ? ConfigMigration.migrateLegacy(config) : config

    // Component initialization
    this.vectorStore = new VectorStore({ dbPath: this.config.dbPath, tableName: 'chunks' })

    // Create embedder based on configuration
    const embedderConfig: UnifiedEmbedderConfig = {
      provider: this.config.embedding.provider,
      modelName: this.config.embedding.modelName,
      cacheDir: this.config.embedding.cacheDir || './models/',
      batchSize: this.config.embedding.batchSize || 8,
    }
    if (this.config.embedding.apiKey) embedderConfig.apiKey = this.config.embedding.apiKey
    if (this.config.embedding.dimension) embedderConfig.dimension = this.config.embedding.dimension

    this.embedder = EmbedderFactory.createFromUnified(embedderConfig)

    // Create reranker based on configuration
    const rerankerConfig: UnifiedRerankerConfig = {
      provider: this.config.reranking.enabled ? this.config.reranking.provider : 'none',
      cacheDir: this.config.reranking.cacheDir || './models/',
      batchSize: this.config.reranking.batchSize || 8,
      maxDocuments: this.config.reranking.maxDocuments || 500,
    }
    if (this.config.reranking.modelName) rerankerConfig.modelName = this.config.reranking.modelName
    if (this.config.reranking.apiKey) rerankerConfig.apiKey = this.config.reranking.apiKey
    if (this.config.reranking.instruct) rerankerConfig.instruct = this.config.reranking.instruct

    this.reranker = RerankerFactory.createFromUnified(rerankerConfig)

    this.chunker = new DocumentChunker({
      chunkSize: this.config.chunkSize,
      chunkOverlap: this.config.chunkOverlap,
    })
    this.parser = new DocumentParser({
      baseDir: this.config.baseDir,
      maxFileSize: this.config.maxFileSize,
    })

    this.setupHandlers()
  }

  /**
   * Check if configuration is legacy format
   */
  private isLegacyConfig(
    config: RAGServerConfig | LegacyRAGServerConfig
  ): config is LegacyRAGServerConfig {
    return config && typeof config === 'object' && 'modelName' in config && !('embedding' in config)
  }

  /**
   * Set up MCP handlers
   */
  private setupHandlers(): void {
    // Tool list
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'query_documents',
          description:
            'Search through previously ingested documents (PDF, DOCX, TXT, MD) using semantic search. Returns relevant passages from documents in the BASE_DIR. Documents must be ingested first using ingest_file. Supports hybrid embedding with local or cloud models and optional reranking for improved relevance.',
          inputSchema: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description:
                  'Natural language search query (e.g., "transformer architecture", "API documentation")',
              },
              limit: {
                type: 'number',
                description:
                  'Maximum number of results to return (default: 5, max recommended: 20)',
              },
            },
            required: ['query'],
          },
        },
        {
          name: 'ingest_file',
          description:
            'Ingest a document file (PDF, DOCX, TXT, MD) into the vector database for semantic search. File path must be an absolute path. Supports re-ingestion to update existing documents. Uses the configured embedding provider (local or cloud API).',
          inputSchema: {
            type: 'object',
            properties: {
              filePath: {
                type: 'string',
                description:
                  'Absolute path to the file to ingest. Example: "/Users/user/documents/manual.pdf"',
              },
            },
            required: ['filePath'],
          },
        },
        {
          name: 'delete_file',
          description:
            'Delete a previously ingested file from the vector database. Removes all chunks and embeddings associated with the specified file. File path must be an absolute path. This operation is idempotent - deleting a non-existent file completes without error.',
          inputSchema: {
            type: 'object',
            properties: {
              filePath: {
                type: 'string',
                description:
                  'Absolute path to the file to delete from the database. Example: "/Users/user/documents/manual.pdf"',
              },
            },
            required: ['filePath'],
          },
        },
        {
          name: 'list_files',
          description:
            'List all ingested files in the vector database. Returns file paths, chunk counts, and ingestion timestamps for each document.',
          inputSchema: { type: 'object', properties: {} },
        },
        {
          name: 'status',
          description:
            'Get system status including total documents, total chunks, database information, memory usage, uptime, and current configuration details including embedding provider and reranking settings.',
          inputSchema: { type: 'object', properties: {} },
        },
      ],
    }))

    // Tool invocation
    this.server.setRequestHandler(
      CallToolRequestSchema,
      async (request: { params: { name: string; arguments?: unknown } }) => {
        switch (request.params.name) {
          case 'query_documents':
            return await this.handleQueryDocuments(
              request.params.arguments as unknown as QueryDocumentsInput
            )
          case 'ingest_file':
            return await this.handleIngestFile(
              request.params.arguments as unknown as IngestFileInput
            )
          case 'delete_file':
            return await this.handleDeleteFile(
              request.params.arguments as unknown as DeleteFileInput
            )
          case 'list_files':
            return await this.handleListFiles()
          case 'status':
            return await this.handleStatus()
          default:
            throw new RAGError(`Unknown tool: ${request.params.name}`)
        }
      }
    )
  }

  /**
   * Initialization
   */
  async initialize(): Promise<void> {
    try {
      await this.vectorStore.initialize()
      await this.chunker.initialize()
      await this.embedder.initialize()
      await this.reranker.initialize()

      // Validate vector dimension compatibility
      await this.vectorStore.validateDimension(this.embedder.getDimension())

      console.log('Hybrid RAGServer initialized')
      console.log(
        `Embedding: ${this.config.embedding.provider} (${this.embedder.getDimension()} dimensions)`
      )
      console.log(
        `Reranking: ${this.config.reranking.enabled ? `enabled (${this.config.reranking.provider})` : 'disabled'}`
      )
    } catch (error) {
      throw new RAGError('Failed to initialize RAGServer', error as Error)
    }
  }

  /**
   * query_documents tool handler (with two-stage retrieval if reranking enabled)
   */
  async handleQueryDocuments(
    args: QueryDocumentsInput
  ): Promise<{ content: [{ type: 'text'; text: string }] }> {
    try {
      if (!args.query || args.query.trim().length === 0) {
        throw new RAGError('Query cannot be empty')
      }

      // Generate query embedding
      const queryVector = await this.embedder.embed(args.query.trim())

      // Determine how many candidates to retrieve (expanded for better symbol matching)
      const limit = Math.min(Math.max(args.limit || 5, 1), 20) // Clamp between 1 and 20
      const candidateLimit = this.config.reranking.enabled
        ? Math.min(limit * 6, 120)
        : Math.min(limit * 3, 60)

      // Vector search (retrieve more candidates if reranking is enabled)
      let searchResults = await this.vectorStore.search(queryVector, candidateLimit)

      // Apply reranking if enabled and we have results
      if (this.config.reranking.enabled && searchResults.length > 1) {
        searchResults = await this.reranker.rerank(args.query.trim(), searchResults)
      }

      // Take only the requested number of results
      searchResults = searchResults.slice(0, limit)

      // Format results with enhanced context injection
      const results: QueryResult[] = searchResults.map((result) => {
        // Build context-enhanced text
        let contextText = result.text

        // Add file source information
        if (result.metadata.fileName) {
          contextText = `[Source: ${result.metadata.fileName}]\n[Type: ${result.metadata.fileType}]`
          if (result.metadata.coreType && result.metadata.coreType !== 'UNKNOWN') {
            contextText += `\n[Core: ${result.metadata.coreType}]`
          }
          if (result.metadata.parentSection) {
            contextText += `\n[Section: ${result.metadata.parentSection}]`
          }
          contextText += `\n\n${result.text}`
        }

        // Add dependency hints for header files
        if (result.metadata.fileType === '.h' || result.metadata.fileExtension === '.h') {
          const fileName = result.metadata.fileName.toLowerCase()
          if (
            fileName.includes('sys') ||
            fileName.includes('uart') ||
            fileName.includes('timer') ||
            fileName.includes('gpio')
          ) {
            contextText += '\n\n[Note: Include this header file when using these definitions]'
          }
        }

        return {
          filePath: result.filePath,
          chunkIndex: result.chunkIndex,
          text: contextText,
          score: result.score,
          metadata: {
            fileName: result.metadata.fileName,
            fileType: result.metadata.fileType,
            fileExtension: result.metadata.fileExtension,
            parentSection: result.metadata.parentSection,
            coreType: result.metadata.coreType,
          },
        }
      })

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(results, null, 2),
          },
        ],
      }
    } catch (error) {
      console.error('Failed to query documents:', error)
      throw new RAGError(`Failed to query documents: ${(error as Error).message}`, error as Error)
    }
  }

  /**
   * ingest_file tool handler (re-ingestion support, transaction processing)
   */
  async handleIngestFile(
    args: IngestFileInput
  ): Promise<{ content: [{ type: 'text'; text: string }] }> {
    try {
      if (!args.filePath || args.filePath.trim().length === 0) {
        throw new RAGError('File path cannot be empty')
      }

      const filePath = args.filePath.trim()

      // Parse file
      const text = await this.parser.parseFile(filePath)

      if (text.length === 0) {
        throw new RAGError('File is empty or could not be parsed')
      }

      // Split text into chunks with file path for type-aware chunking
      const chunks = await this.chunker.chunkText(text, filePath)

      if (chunks.length === 0) {
        throw new RAGError('No chunks could be created from the file')
      }

      // Generate embeddings
      const embeddings = await this.embedder.embedBatch(chunks.map((chunk) => chunk.text))

      if (embeddings.length !== chunks.length) {
        throw new RAGError(
          `Embedding count mismatch: expected ${chunks.length}, got ${embeddings.length}`
        )
      }

      // Delete existing data (transaction-like operation)
      await this.vectorStore.deleteChunks(filePath)

      // Determine core type for T5L embedded development
      const determineCoreType = (filePath: string): 'C51' | 'DGUS' | 'UNKNOWN' => {
        const pathLower = filePath.toLowerCase()
        if (
          pathLower.includes('c51') ||
          pathLower.includes('t5l') ||
          pathLower.includes('8051') ||
          pathLower.endsWith('.h') ||
          pathLower.endsWith('.c')
        ) {
          return 'C51'
        }
        if (
          pathLower.includes('dgus') ||
          pathLower.includes('gui') ||
          pathLower.includes('display') ||
          pathLower.includes('touch')
        ) {
          return 'DGUS'
        }
        return 'UNKNOWN'
      }

      // Create vector chunks with enhanced metadata
      const timestamp = new Date().toISOString()
      const coreType = determineCoreType(filePath)
      const vectorChunks: VectorChunk[] = chunks.map((chunk, index) => {
        const embedding = embeddings[index]
        if (!embedding || embedding.length === 0) {
          throw new RAGError(`Missing or empty embedding for chunk ${index}`)
        }
        return {
          id: randomUUID(),
          filePath,
          chunkIndex: chunk.index,
          text: chunk.text,
          vector: embedding,
          metadata: {
            fileName: PathUtils.getFileName(filePath),
            fileSize: text.length,
            fileType: PathUtils.getFileExtension(filePath),
            fileExtension: chunk.fileExtension,
            parentSection: chunk.parentSection,
            coreType,
          },
          timestamp,
        }
      })

      // Insert vectors
      await this.vectorStore.insertChunks(vectorChunks)

      // Result
      const result: IngestResult = {
        filePath,
        chunkCount: chunks.length,
        timestamp,
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    } catch (error) {
      console.error('Failed to ingest file:', error)
      throw new RAGError(`Failed to ingest file: ${(error as Error).message}`, error as Error)
    }
  }

  /**
   * list_files tool handler
   */
  async handleListFiles(): Promise<{ content: [{ type: 'text'; text: string }] }> {
    try {
      const files = await this.vectorStore.listFiles()
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(files, null, 2),
          },
        ],
      }
    } catch (error) {
      console.error('Failed to list files:', error)
      throw new RAGError(`Failed to list files: ${(error as Error).message}`, error as Error)
    }
  }

  /**
   * status tool handler
   */
  async handleStatus(): Promise<{ content: [{ type: 'text'; text: string }] }> {
    try {
      const status = await this.vectorStore.getStatus()
      const enhancedStatus = {
        ...status,
        configuration: {
          embeddingProvider: this.config.embedding.provider,
          embeddingModel: this.config.embedding.modelName,
          rerankingEnabled: this.config.reranking.enabled,
          rerankerProvider: this.config.reranking.provider,
          baseDir: this.config.baseDir,
          chunkSize: this.config.chunkSize,
          chunkOverlap: this.config.chunkOverlap,
          maxFileSize: this.config.maxFileSize,
        },
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(enhancedStatus, null, 2),
          },
        ],
      }
    } catch (error) {
      console.error('Failed to get status:', error)
      throw new RAGError(`Failed to get status: ${(error as Error).message}`, error as Error)
    }
  }

  /**
   * delete_file tool handler
   */
  async handleDeleteFile(
    args: DeleteFileInput
  ): Promise<{ content: [{ type: 'text'; text: string }] }> {
    try {
      if (!args.filePath || args.filePath.trim().length === 0) {
        throw new RAGError('File path cannot be empty')
      }

      const filePath = args.filePath.trim()

      // Validate and normalize file path
      this.parser.validateFilePath(filePath)

      // Delete chunks from vector database
      await this.vectorStore.deleteChunks(filePath)

      // Return success message
      const result = {
        filePath,
        deleted: true,
        timestamp: new Date().toISOString(),
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      }
    } catch (error) {
      console.error('Failed to delete file:', error)
      throw new RAGError(`Failed to delete file: ${(error as Error).message}`, error as Error)
    }
  }

  /**
   * Start the server
   */
  async run(): Promise<void> {
    try {
      const transport = new StdioServerTransport()
      await this.server.connect(transport)
      console.log('Hybrid RAGServer running on stdio transport')
    } catch (error) {
      throw new RAGError('Failed to start server', error as Error)
    }
  }
}
