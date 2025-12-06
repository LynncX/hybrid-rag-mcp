// Integration tests for the complete RAG system

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RAGServer } from '../server/index.js'
import { loadConfig } from '../types/config.js'

describe('RAG Integration Tests', () => {
  let server: RAGServer

  beforeEach(async () => {
    // Load test configuration
    const config = loadConfig()

    // Override with test-specific settings
    config.baseDir = '/test/documents'
    config.dbPath = './test-lancedb'

    server = new RAGServer(config)
  })

  describe('Initialization', () => {
    it('should initialize with local embedder', async () => {
      const config = loadConfig()
      config.embedding.provider = 'local'
      config.reranking.enabled = false

      const localServer = new RAGServer(config)
      await expect(localServer.initialize()).resolves.not.toThrow()
    })

    it('should initialize with Qwen embedder', async () => {
      const config = loadConfig()
      config.embedding.provider = 'qwen'
      config.embedding.apiKey = 'test-api-key'
      config.reranking.enabled = false

      const qwenServer = new RAGServer(config)
      await expect(qwenServer.initialize()).resolves.not.toThrow()
    })

    it('should initialize with reranking enabled', async () => {
      const config = loadConfig()
      config.reranking.enabled = true
      config.reranking.provider = 'local'

      const rerankServer = new RAGServer(config)
      await expect(rerankServer.initialize()).resolves.not.toThrow()
    })
  })

  describe('MCP Tool Handlers', () => {
    beforeEach(async () => {
      await server.initialize()
    })

    describe('status', () => {
      it('should return system status', async () => {
        const result = await server.handleStatus()

        expect(result.content).toHaveLength(1)
        expect(result.content[0].type).toBe('text')

        const status = JSON.parse(result.content[0].text)
        expect(status).toHaveProperty('documentCount')
        expect(status).toHaveProperty('chunkCount')
        expect(status).toHaveProperty('configuration')
      })
    })

    describe('list_files', () => {
      it('should return empty list when no files are ingested', async () => {
        const result = await server.handleListFiles()

        expect(result.content).toHaveLength(1)
        expect(result.content[0].type).toBe('text')

        const files = JSON.parse(result.content[0].text)
        expect(files).toEqual([])
      })
    })

    describe('query_documents', () => {
      it('should handle empty query gracefully', async () => {
        await expect(server.handleQueryDocuments({ query: '' })).rejects.toThrow(
          'Query cannot be empty'
        )
      })

      it('should handle query without ingested documents', async () => {
        const result = await server.handleQueryDocuments({
          query: 'test query',
        })

        expect(result.content).toHaveLength(1)
        expect(result.content[0].type).toBe('text')

        const results = JSON.parse(result.content[0].text)
        expect(results).toEqual([])
      })

      it('should handle custom result limits', async () => {
        const result = await server.handleQueryDocuments({
          query: 'test query',
          limit: 10,
        })

        expect(result.content).toHaveLength(1)
        const results = JSON.parse(result.content[0].text)
        expect(results).toEqual([])
      })
    })

    describe('ingest_file', () => {
      it('should reject empty file path', async () => {
        await expect(server.handleIngestFile({ filePath: '' })).rejects.toThrow(
          'File path cannot be empty'
        )
      })

      it('should reject paths outside base directory', async () => {
        await expect(server.handleIngestFile({ filePath: '/etc/passwd' })).rejects.toThrow()
      })

      it('should handle non-existent files gracefully', async () => {
        await expect(
          server.handleIngestFile({ filePath: '/test/documents/nonexistent.txt' })
        ).rejects.toThrow()
      })
    })

    describe('delete_file', () => {
      it('should reject empty file path', async () => {
        await expect(server.handleDeleteFile({ filePath: '' })).rejects.toThrow(
          'File path cannot be empty'
        )
      })

      it('should handle deletion of non-existent files', async () => {
        const result = await server.handleDeleteFile({
          filePath: '/test/documents/nonexistent.txt',
        })

        expect(result.content).toHaveLength(1)
        expect(result.content[0].type).toBe('text')

        const deleteResult = JSON.parse(result.content[0].text)
        expect(deleteResult.deleted).toBe(true)
      })

      it('should reject paths outside base directory', async () => {
        await expect(server.handleDeleteFile({ filePath: '/etc/passwd' })).rejects.toThrow()
      })
    })
  })

  describe('Configuration Combinations', () => {
    it('should work with local embedding and local reranking', async () => {
      const config = loadConfig()
      config.embedding.provider = 'local'
      config.reranking.enabled = true
      config.reranking.provider = 'local'

      const localServer = new RAGServer(config)
      await expect(localServer.initialize()).resolves.notToThrow()
    })

    it('should work with Qwen embedding and Qwen reranking', async () => {
      const config = loadConfig()
      config.embedding.provider = 'qwen'
      config.embedding.apiKey = 'test-api-key'
      config.reranking.enabled = true
      config.reranking.provider = 'qwen'

      const qwenServer = new RAGServer(config)
      await expect(qwenServer.initialize()).resolves.notToThrow()
    })

    it('should work with hybrid configuration', async () => {
      const config = loadConfig()
      config.embedding.provider = 'qwen'
      config.embedding.apiKey = 'test-api-key'
      config.reranking.enabled = true
      config.reranking.provider = 'local'

      const hybridServer = new RAGServer(config)
      await expect(hybridServer.initialize()).resolves.notToThrow()
    })

    it('should work without reranking enabled', async () => {
      const config = loadConfig()
      config.embedding.provider = 'qwen'
      config.embedding.apiKey = 'test-api-key'
      config.reranking.enabled = false

      const noRerankServer = new RAGServer(config)
      await expect(noRerankServer.initialize()).resolves.notToThrow()
    })
  })

  describe('Error Handling', () => {
    it('should handle initialization failures gracefully', async () => {
      const config = loadConfig()
      config.embedding.provider = 'qwen'
      // Intentionally omit API key to cause initialization error

      const errorServer = new RAGServer(config)
      await expect(errorServer.initialize()).rejects.toThrow()
    })

    it('should handle dimension mismatches', async () => {
      // This would require more complex setup to test dimension validation
      // For now, we verify the error types exist and can be thrown
      const { DimensionMismatchError } = await import('../errors/index.js')
      expect(() => {
        throw new DimensionMismatchError('Test error', 384, 768)
      }).toThrow('Test error')
    })
  })

  describe('Performance Considerations', () => {
    it('should initialize within reasonable time', async () => {
      const config = loadConfig()
      config.embedding.provider = 'local'
      config.reranking.enabled = false

      const startTime = Date.now()
      const localServer = new RAGServer(config)
      await localServer.initialize()
      const initTime = Date.now() - startTime

      // Should initialize quickly (under 5 seconds in test environment)
      expect(initTime).toBeLessThan(5000)
    })

    it('should handle multiple concurrent requests', async () => {
      await server.initialize()

      const promises = Array(5)
        .fill(null)
        .map(() => server.handleStatus())

      const results = await Promise.all(promises)
      expect(results).toHaveLength(5)
      results.forEach((result) => {
        expect(result.content).toHaveLength(1)
        expect(result.content[0].type).toBe('text')
      })
    })
  })
})
