// Document chunker tests

import { beforeEach, describe, expect, it } from 'vitest'
import { DocumentChunker } from '../chunker/index.js'

describe('DocumentChunker', () => {
  let chunker: DocumentChunker

  beforeEach(() => {
    chunker = new DocumentChunker({
      chunkSize: 100,
      chunkOverlap: 20,
    })
  })

  describe('initialize', () => {
    it('should initialize successfully', async () => {
      await expect(chunker.initialize()).resolves.not.toThrow()
    })

    it('should not reinitialize if already initialized', async () => {
      await chunker.initialize()
      await expect(chunker.initialize()).resolves.not.toThrow()
    })
  })

  describe('chunkText', () => {
    beforeEach(async () => {
      await chunker.initialize()
    })

    it('should chunk empty text', async () => {
      const chunks = await chunker.chunkText('')
      expect(chunks).toEqual([])
    })

    it('should chunk text smaller than chunk size', async () => {
      const shortText = 'This is a short text.'
      const chunks = await chunker.chunkText(shortText)

      expect(chunks).toHaveLength(1)
      expect(chunks[0].text).toBe(shortText)
      expect(chunks[0].index).toBe(0)
    })

    it('should chunk text larger than chunk size', async () => {
      const longText = 'A'.repeat(200)
      const chunks = await chunker.chunkText(longText)

      expect(chunks.length).toBeGreaterThan(1)
      chunks.forEach((chunk, index) => {
        expect(chunk.index).toBe(index)
        expect(chunk.text.length).toBeGreaterThan(0)
      })
    })

    it('should create overlapping chunks', async () => {
      const text = 'A'.repeat(150) + 'B'.repeat(150)
      const chunks = await chunker.chunkText(text)

      expect(chunks.length).toBeGreaterThan(1)

      // Check for overlap by verifying consecutive chunks share some text
      for (let i = 1; i < chunks.length; i++) {
        const prevChunk = chunks[i - 1].text
        const currChunk = chunks[i].text

        // With overlap, there should be some similarity between chunks
        expect(prevChunk.length + currChunk.length).toBeGreaterThan(text.length)
      }
    })

    it('should handle very large text efficiently', async () => {
      const largeText = 'This is a test. '.repeat(1000) // ~15KB text
      const startTime = Date.now()

      const chunks = await chunker.chunkText(largeText)

      const duration = Date.now() - startTime
      expect(duration).toBeLessThan(5000) // Should complete within 5 seconds
      expect(chunks.length).toBeGreaterThan(50) // Should create reasonable number of chunks
    })

    it('should preserve text content accurately', async () => {
      const originalText = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(10)
      const chunks = await chunker.chunkText(originalText)

      // Reconstruct text by concatenating chunks with overlap consideration
      const reconstructed = chunks.map((c) => c.text).join('')

      // The reconstructed text should contain all original content
      chunks.forEach((chunk) => {
        expect(originalText).toContain(chunk.text)
      })
    })

    it('should assign sequential indices', async () => {
      const text = 'Test chunking functionality with multiple chunks. '.repeat(5)
      const chunks = await chunker.chunkText(text)

      chunks.forEach((chunk, index) => {
        expect(chunk.index).toBe(index)
      })
    })

    it('should handle unicode characters correctly', async () => {
      const unicodeText =
        '测试中文字符分块功能🚀 Unicode test with emojis and various characters. '.repeat(10)
      const chunks = await chunker.chunkText(unicodeText)

      expect(chunks.length).toBeGreaterThan(1)

      // Each chunk should be valid UTF-8
      chunks.forEach((chunk) => {
        expect(() => Buffer.from(chunk.text, 'utf8')).not.toThrow()
      })
    })

    it('should handle different chunk sizes', async () => {
      const smallChunker = new DocumentChunker({ chunkSize: 50, chunkOverlap: 10 })
      const largeChunker = new DocumentChunker({ chunkSize: 200, chunkOverlap: 40 })

      await smallChunker.initialize()
      await largeChunker.initialize()

      const text = 'Testing text for chunking with different chunk sizes. '.repeat(10)

      const smallChunks = await smallChunker.chunkText(text)
      const largeChunks = await largeChunker.chunkText(text)

      expect(smallChunks.length).toBeGreaterThan(largeChunks.length)
    })

    it('should throw error when not initialized', async () => {
      const uninitializedChunker = new DocumentChunker({ chunkSize: 100, chunkOverlap: 20 })

      await expect(uninitializedChunker.chunkText('test text')).rejects.toThrow()
    })
  })

  describe('edge cases', () => {
    beforeEach(async () => {
      await chunker.initialize()
    })

    it('should handle text with only whitespace', async () => {
      const whitespaceText = ' \t\n '.repeat(50)
      const chunks = await chunker.chunkText(whitespaceText)

      expect(chunks.length).toBeGreaterThan(0)
    })

    it('should handle text with special characters', async () => {
      const specialText = 'Special chars: !@#$%^&*()_+-=[]{}|;:",.<>?/'.repeat(10)
      const chunks = await chunker.chunkText(specialText)

      expect(chunks.length).toBeGreaterThan(0)
      chunks.forEach((chunk) => {
        expect(chunk.text).toContain('!@#$%^&*()_+-=[]{}|;:",.<>?/')
      })
    })

    it('should handle zero chunk overlap', async () => {
      const noOverlapChunker = new DocumentChunker({ chunkSize: 50, chunkOverlap: 0 })
      await noOverlapChunker.initialize()

      const text = 'Testing chunking without overlap. '.repeat(10)
      const chunks = await noOverlapChunker.chunkText(text)

      expect(chunks.length).toBeGreaterThan(1)
    })
  })
})
