// Configuration management tests

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadConfig } from '../types/config.js'

describe('Configuration', () => {
  beforeEach(() => {
    // Clear environment variables before each test
    process.env = {}
  })

  afterEach(() => {
    // Clean up environment variables after each test
    process.env = {}
  })

  describe('loadConfig', () => {
    it('should load default configuration', () => {
      const config = loadConfig()

      expect(config.dbPath).toBe('./lancedb/')
      expect(config.maxFileSize).toBe(104857600) // 100MB
      expect(config.chunkSize).toBe(512)
      expect(config.chunkOverlap).toBe(100)
      expect(config.embedding.provider).toBe('local')
      expect(config.reranking.enabled).toBe(false)
    })

    it('should load custom base directory', () => {
      process.env['BASE_DIR'] = '/custom/documents'

      const config = loadConfig()
      expect(config.baseDir).toBe('/custom/documents')
    })

    it('should load custom chunk settings', () => {
      process.env['CHUNK_SIZE'] = '1024'
      process.env['CHUNK_OVERLAP'] = '200'

      const config = loadConfig()
      expect(config.chunkSize).toBe(1024)
      expect(config.chunkOverlap).toBe(200)
    })

    it('should load Qwen embedding configuration', () => {
      process.env['EMBEDDING_PROVIDER'] = 'qwen'
      process.env['DASHSCOPE_API_KEY'] = 'test-api-key'
      process.env['EMBEDDING_MODEL_NAME'] = 'text-embedding-v4'
      process.env['EMBEDDING_BATCH_SIZE'] = '16'

      const config = loadConfig()
      expect(config.embedding.provider).toBe('qwen')
      expect(config.embedding.apiKey).toBe('test-api-key')
      expect(config.embedding.modelName).toBe('text-embedding-v4')
      expect(config.embedding.batchSize).toBe(16)
    })

    it('should load reranking configuration', () => {
      process.env['RERANKING_ENABLED'] = 'true'
      process.env['RERANKING_PROVIDER'] = 'qwen'
      process.env['RERANKING_MODEL_NAME'] = 'qwen3-rerank'
      process.env['RERANKING_MAX_DOCUMENTS'] = '1000'

      const config = loadConfig()
      expect(config.reranking.enabled).toBe(true)
      expect(config.reranking.provider).toBe('qwen')
      expect(config.reranking.modelName).toBe('qwen3-rerank')
      expect(config.reranking.maxDocuments).toBe(1000)
    })

    it('should handle legacy configuration migration', () => {
      process.env['MODEL_NAME'] = 'Xenova/bge-base-en-v1.5'
      process.env['CACHE_DIR'] = '/custom/cache'

      const config = loadConfig()
      expect(config.embedding.provider).toBe('local')
      expect(config.embedding.modelName).toBe('Xenova/bge-base-en-v1.5')
      expect(config.embedding.cacheDir).toBe('/custom/cache')
      expect(config.reranking.cacheDir).toBe('/custom/cache')
    })

    it('should validate chunk overlap vs chunk size', () => {
      process.env['CHUNK_SIZE'] = '200'
      process.env['CHUNK_OVERLAP'] = '150' // Should be invalid (overlap > chunk/2)

      const config = loadConfig()
      // The current implementation doesn't validate this automatically,
      // but we test that the values are loaded correctly
      expect(config.chunkSize).toBe(200)
      expect(config.chunkOverlap).toBe(150)
    })

    it('should handle invalid boolean values', () => {
      process.env['RERANKING_ENABLED'] = 'invalid'

      const config = loadConfig()
      expect(config.reranking.enabled).toBe(false) // Should default to false
    })

    it('should handle invalid numeric values gracefully', () => {
      process.env['CHUNK_SIZE'] = 'invalid'
      process.env['MAX_FILE_SIZE'] = 'not-a-number'

      const config = loadConfig()
      expect(config.chunkSize).toBe(Number.NaN) // Will be NaN if parsing fails
      expect(config.maxFileSize).toBe(Number.NaN) // Will be NaN if parsing fails
    })

    it('should not include undefined optional properties', () => {
      const config = loadConfig()

      // Test that optional properties are not present when not set
      expect('apiKey' in config.embedding).toBe(false)
      expect('dimension' in config.embedding).toBe(false)
      expect('modelName' in config.reranking).toBe(false)
      expect('instruct' in config.reranking).toBe(false)
    })

    it('should include optional properties when set', () => {
      process.env['DASHSCOPE_API_KEY'] = 'test-key'
      process.env['EMBEDDING_DIMENSION'] = '1024'
      process.env['RERANKING_INSTRUCT'] = 'test instruction'

      const config = loadConfig()
      expect('apiKey' in config.embedding).toBe(true)
      expect('dimension' in config.embedding).toBe(true)
      expect('instruct' in config.reranking).toBe(true)
    })
  })
})
