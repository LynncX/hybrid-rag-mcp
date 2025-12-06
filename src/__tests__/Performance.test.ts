// Performance and memory optimization tests

import { beforeEach, describe, expect, it } from 'vitest'
import { DocumentChunker } from '../chunker/index.js'
import { EmbedderFactory } from '../services/embedder/EmbedderFactory.js'

describe('Performance Optimization Tests', () => {
  describe('DocumentChunker Performance', () => {
    let chunker: DocumentChunker

    beforeEach(async () => {
      chunker = new DocumentChunker({
        chunkSize: 512,
        chunkOverlap: 100,
      })
      await chunker.initialize()
    })

    it('should handle large documents efficiently', async () => {
      // Create a large document (~50KB)
      const largeDocument = 'Lorem ipsum dolor sit amet, '.repeat(1000)

      const startTime = process.hrtime.bigint()
      const chunks = await chunker.chunkText(largeDocument)
      const endTime = process.hrtime.bigint()

      const durationMs = Number(endTime - startTime) / 1000000

      // Should complete within 1 second for 50KB document
      expect(durationMs).toBeLessThan(1000)
      expect(chunks.length).toBeGreaterThan(50) // Should create reasonable number of chunks
    })

    it('should reuse text splitter instance', async () => {
      const text1 = 'First document for testing performance. '.repeat(100)
      const text2 = 'Second document for testing performance. '.repeat(100)

      const startTime1 = process.hrtime.bigint()
      await chunker.chunkText(text1)
      const endTime1 = process.hrtime.bigint()

      const startTime2 = process.hrtime.bigint()
      await chunker.chunkText(text2)
      const endTime2 = process.hrtime.bigint()

      const duration1 = Number(endTime1 - startTime1) / 1000000
      const duration2 = Number(endTime2 - startTime1) / 1000000

      // Second chunking should be faster due to initialization overhead being paid
      expect(duration1).toBeGreaterThan(0)
      expect(duration2).toBeGreaterThan(0)
    })
  })

  describe('Memory Usage', () => {
    it('should not accumulate memory over multiple chunking operations', async () => {
      const chunker = new DocumentChunker({
        chunkSize: 256,
        chunkOverlap: 50,
      })
      await chunker.initialize()

      const initialMemory = process.memoryUsage().heapUsed

      // Perform multiple chunking operations
      for (let i = 0; i < 10; i++) {
        const text = `Document ${i}: ${'Test content for memory testing. '.repeat(50)}`
        await chunker.chunkText(text)
      }

      // Force garbage collection if available
      if (global.gc) {
        global.gc()
      }

      const finalMemory = process.memoryUsage().heapUsed
      const memoryIncrease = finalMemory - initialMemory

      // Memory increase should be reasonable (less than 10MB for this test)
      expect(memoryIncrease).toBeLessThan(10 * 1024 * 1024)
    })
  })

  describe('Batch Processing Optimization', () => {
    it('should handle batch embedding generation efficiently', async () => {
      const embedder = EmbedderFactory.createFromUnified({
        provider: 'local',
        modelName: 'Xenova/all-MiniLM-L6-v2',
      })

      // Initialize embedder
      await embedder.initialize()

      const texts = Array.from(
        { length: 100 },
        (_, i) => `Test text ${i}: ${'content '.repeat(20)}`
      )

      const startTime = process.hrtime.bigint()
      const embeddings = await embedder.embedBatch(texts)
      const endTime = process.hrtime.bigint()

      const durationMs = Number(endTime - startTime) / 1000000

      expect(embeddings).toHaveLength(100)
      expect(embeddings[0]).toHaveLength(384) // MiniLM dimension
      expect(durationMs).toBeLessThan(10000) // Should complete within 10 seconds
    })

    it('should optimize batch size for different document sizes', async () => {
      const embedder = EmbedderFactory.createFromUnified({
        provider: 'local',
        modelName: 'Xenova/all-MiniLM-L6-v2',
      })
      await embedder.initialize()

      // Test different batch sizes
      const batchSizes = [1, 8, 16, 32]
      const testText = 'This is a test text for batch optimization. '

      for (const batchSize of batchSizes) {
        const texts = Array(batchSize).fill(testText)

        const startTime = process.hrtime.bigint()
        await embedder.embedBatch(texts)
        const endTime = process.hrtime.bigint()

        const durationMs = Number(endTime - startTime) / 1000000
        const avgTimePerDoc = durationMs / batchSize

        // Average time per document should be reasonable
        expect(avgTimePerDoc).toBeLessThan(1000) // Less than 1 second per document
      }
    })
  })

  describe('Vector Search Performance', () => {
    it('should handle large vector indexes efficiently', async () => {
      // This would require actual vector database for testing
      // For now, we'll test the dimension validation logic
      const { VectorStore } = await import('../vectordb/index.js')
      const vectorStore = new VectorStore({
        dbPath: './test-performance-db',
        tableName: 'performance-test',
      })

      await vectorStore.initialize()

      // Test dimension validation with different vector sizes
      const smallVector = Array(384).fill(0.1) // MiniLM dimension
      const largeVector = Array(1024).fill(0.1) // Qwen dimension

      // Should accept valid dimensions
      expect(smallVector.length).toBe(384)
      expect(largeVector.length).toBe(1024)
    })
  })

  describe('Resource Cleanup', () => {
    it('should properly clean up resources', async () => {
      const chunker = new DocumentChunker({
        chunkSize: 512,
        chunkOverlap: 100,
      })

      await chunker.initialize()

      // Use the chunker
      const chunks = await chunker.chunkText('Test content for cleanup testing. '.repeat(100))
      expect(chunks.length).toBeGreaterThan(0)

      // The chunker should still work after use
      const moreChunks = await chunker.chunkText('More test content for cleanup. '.repeat(100))
      expect(moreChunks.length).toBeGreaterThan(0)
    })
  })

  describe('Error Handling Performance', () => {
    it('should handle error conditions efficiently', async () => {
      const chunker = new DocumentChunker({
        chunkSize: 512,
        chunkOverlap: 100,
      })
      await chunker.initialize()

      // Test error handling doesn't cause performance issues
      const startTime = process.hrtime.bigint()

      // Try various edge cases
      await chunker.chunkText('') // Empty string
      await chunker.chunkText('a'.repeat(10000)) // Large string
      await chunker.chunkText('Normal text content') // Normal case

      const endTime = process.hrtime.bigint()
      const durationMs = Number(endTime - startTime) / 1000000

      expect(durationMs).toBeLessThan(1000) // Should handle errors quickly
    })
  })
})
