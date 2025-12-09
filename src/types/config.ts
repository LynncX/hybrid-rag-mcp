// Configuration types for hybrid RAG architecture

// ============================================
// Type Definitions
// ============================================

/**
 * Embedding configuration
 */
export interface EmbeddingConfig {
  /** Embedding provider */
  provider: 'local' | 'qwen'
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

/**
 * Reranking configuration
 */
export interface RerankingConfig {
  /** Whether reranking is enabled */
  enabled: boolean
  /** Reranker provider */
  provider: 'local' | 'qwen' | 'none'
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
  instruct?: string | undefined
}

/**
 * Hybrid RAG server configuration
 */
export interface RAGServerConfig {
  /** LanceDB database path */
  dbPath: string
  /** Document base directory */
  baseDir: string
  /** Maximum file size (100MB) */
  maxFileSize: number
  /** Chunk size */
  chunkSize: number
  /** Chunk overlap */
  chunkOverlap: number
  /** Embedding configuration */
  embedding: EmbeddingConfig
  /** Reranking configuration */
  reranking: RerankingConfig
}

/**
 * Legacy configuration for backward compatibility
 */
export interface LegacyRAGServerConfig {
  /** LanceDB database path */
  dbPath: string
  /** Transformers.js model path */
  modelName: string
  /** Model cache directory */
  cacheDir: string
  /** Document base directory */
  baseDir: string
  /** Maximum file size (100MB) */
  maxFileSize: number
  /** Chunk size */
  chunkSize: number
  /** Chunk overlap */
  chunkOverlap: number
}

/**
 * Configuration migration utilities
 */
export class ConfigMigration {
  /**
   * Migrate legacy configuration to hybrid configuration
   * @param legacyConfig - Legacy configuration
   * @returns Hybrid configuration
   */
  static migrateLegacy(legacyConfig: LegacyRAGServerConfig): RAGServerConfig {
    return {
      dbPath: legacyConfig.dbPath,
      baseDir: legacyConfig.baseDir,
      maxFileSize: legacyConfig.maxFileSize,
      chunkSize: legacyConfig.chunkSize,
      chunkOverlap: legacyConfig.chunkOverlap,
      embedding: {
        provider: 'local',
        modelName: legacyConfig.modelName,
        cacheDir: legacyConfig.cacheDir,
        batchSize: 8,
      },
      reranking: {
        enabled: false,
        provider: 'none',
      },
    }
  }

  /**
   * Find the Claude Code project base directory by searching for .claude directory
   * @param startDir - Directory to start searching from (typically BASE_DIR)
   * @returns Path to the project base directory containing .claude
   * @throws Error if .claude directory is not found
   */
  private static findProjectBaseDirectory(startDir: string): string {
    const path = require('node:path')
    const fs = require('node:fs')

    let currentDir = path.resolve(startDir)

    // Search up the directory tree for .claude directory
    while (currentDir !== path.dirname(currentDir)) { // Stop at filesystem root
      const claudeDir = path.join(currentDir, '.claude')
      if (fs.existsSync(claudeDir) && fs.statSync(claudeDir).isDirectory()) {
        return currentDir
      }
      currentDir = path.dirname(currentDir)
    }

    // If we reach here, no .claude directory was found
    throw new Error(
      `Could not find .claude directory starting from ${startDir}. ` +
      'Please ensure you are running within a Claude Code project.'
    )
  }

  /**
   * Create a project-specific database path from base directory
   * @param baseDir - Base directory path (documents directory)
   * @param _dbPath - Original database path (unused - we place DB under project dir)
   * @returns Project-specific database path
   */
  private static createProjectSpecificDbPath(baseDir: string, _dbPath: string): string {
    const path = require('node:path')

    try {
      // Find the true project base by locating the .claude directory
      const projectBase = this.findProjectBaseDirectory(baseDir)
      const ragDataDir = path.join(projectBase, '.rag-data') // Create hidden .rag-data directory
      return path.join(ragDataDir, 'vector_db') // Database path inside project
    } catch (error) {
      // Fallback: if we can't find .claude directory, use the documents directory itself
      console.warn('Warning: Could not find .claude directory, using documents directory for database')
      const path = require('node:path')
      const normalizedBaseDir = path.normalize(baseDir)
      const ragDataDir = path.join(normalizedBaseDir, '.rag-data')
      return path.join(ragDataDir, 'vector_db')
    }
  }

  /**
   * Create configuration from environment variables
   * @returns Hybrid configuration
   */
  static fromEnvironment(): RAGServerConfig {
    // Check if using legacy environment variables
    const hasLegacyModelName = process.env['MODEL_NAME']
    const hasNewEmbeddingProvider = process.env['EMBEDDING_PROVIDER']

    if (hasLegacyModelName && !hasNewEmbeddingProvider) {
      // Migrate legacy configuration
      const baseDir = process.env['BASE_DIR'] || process.cwd()
      const dbPath = process.env['DB_PATH'] || './lancedb/'

      const legacyConfig: LegacyRAGServerConfig = {
        dbPath: ConfigMigration.createProjectSpecificDbPath(baseDir, dbPath),
        modelName: process.env['MODEL_NAME'] || 'Xenova/all-MiniLM-L6-v2',
        cacheDir: process.env['CACHE_DIR'] || './models/',
        baseDir,
        maxFileSize: Number.parseInt(process.env['MAX_FILE_SIZE'] || '104857600', 10),
        chunkSize: Number.parseInt(process.env['CHUNK_SIZE'] || '512', 10),
        chunkOverlap: Number.parseInt(process.env['CHUNK_OVERLAP'] || '100', 10),
      }
      return ConfigMigration.migrateLegacy(legacyConfig)
    }

    // New hybrid configuration (optimized for T5L/C51 embedded development)
    const defaultProvider = process.env['DASHSCOPE_API_KEY'] ? 'qwen' : 'local'
    const baseDir = process.env['BASE_DIR'] || process.cwd()
    const dbPath = process.env['DB_PATH'] || './lancedb/'

    return {
      dbPath: ConfigMigration.createProjectSpecificDbPath(baseDir, dbPath),
      baseDir,
      maxFileSize: Number.parseInt(process.env['MAX_FILE_SIZE'] || '104857600', 10),
      chunkSize: Number.parseInt(process.env['CHUNK_SIZE'] || '512', 10),
      chunkOverlap: Number.parseInt(process.env['CHUNK_OVERLAP'] || '100', 10),
      embedding: {
        provider: (process.env['EMBEDDING_PROVIDER'] as 'local' | 'qwen') || defaultProvider,
        modelName:
          process.env['EMBEDDING_MODEL_NAME'] ||
          ((process.env['EMBEDDING_PROVIDER'] || defaultProvider) === 'qwen'
            ? 'text-embedding-v4'
            : 'Xenova/all-MiniLM-L6-v2'),
        ...(process.env['DASHSCOPE_API_KEY'] && { apiKey: process.env['DASHSCOPE_API_KEY'] }),
        cacheDir: process.env['CACHE_DIR'] || './models/',
        batchSize: Number.parseInt(
          process.env['EMBEDDING_BATCH_SIZE'] ||
            ((process.env['EMBEDDING_PROVIDER'] || defaultProvider) === 'qwen' ? '10' : '8'),
          10
        ),
        ...(process.env['EMBEDDING_DIMENSION'] && {
          dimension: Number.parseInt(process.env['EMBEDDING_DIMENSION'], 10),
        }),
      },
      reranking: {
        enabled: process.env['RERANKING_ENABLED'] === 'true' || defaultProvider === 'qwen',
        provider:
          (process.env['RERANKING_PROVIDER'] as 'local' | 'qwen' | 'none') ||
          (defaultProvider === 'qwen' ? 'qwen' : 'none'),
        ...(process.env['RERANKING_MODEL_NAME'] && {
          modelName: process.env['RERANKING_MODEL_NAME'],
        }),
        ...(process.env['DASHSCOPE_API_KEY'] && { apiKey: process.env['DASHSCOPE_API_KEY'] }),
        cacheDir: process.env['CACHE_DIR'] || './models/',
        batchSize: Number.parseInt(process.env['RERANKING_BATCH_SIZE'] || '8', 10),
        maxDocuments: Number.parseInt(process.env['RERANKING_MAX_DOCUMENTS'] || '500', 10),
        instruct:
          process.env['RERANKING_INSTRUCT'] ||
          (defaultProvider === 'qwen'
            ? `你是T5L芯片C51嵌入式开发专家。请根据查询的相关性对文档块进行排序。

优先级排序规则：
1. 保留包含精确寄存器地址定义（SFR）、特定十六进制指令代码（0x5A, 0xA5等）的完整块
2. 保留包含完整结构体定义（struct ... { ... }）的代码块
3. 保留包含宏定义（#define）及其数值的完整定义
4. 优先选择包含函数原型和实现的代码块
5. 注意区分C51核（OS核）和DGUS核（GUI核）的相关内容
6. 对于UART、定时器、GPIO等外设相关查询，优先保留包含寄存器配置的块

请确保不要将有依赖关系的代码片段分离。`
            : undefined),
      },
    }
  }
}
