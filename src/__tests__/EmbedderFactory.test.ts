// Embedder factory tests

import { beforeEach, describe, expect, it } from 'vitest'
import { FactoryError } from '../errors/index.js'
import { EmbedderFactory } from '../services/embedder/EmbedderFactory.js'

describe('EmbedderFactory', () => {
  describe('createFromUnified', () => {
    it('should create local embedder with minimal config', () => {
      const config = {
        provider: 'local' as const,
        modelName: 'Xenova/all-MiniLM-L6-v2',
      }

      const embedder = EmbedderFactory.createFromUnified(config)
      expect(embedder).toBeDefined()
      expect(embedder.getDimension()).toBe(384) // MiniLM dimension
    })

    it('should create qwen embedder with API key', () => {
      const config = {
        provider: 'qwen' as const,
        apiKey: 'test-api-key',
        modelName: 'text-embedding-v4',
      }

      const embedder = EmbedderFactory.createFromUnified(config)
      expect(embedder).toBeDefined()
    })

    it('should throw error for qwen provider without API key', () => {
      const config = {
        provider: 'qwen' as const,
        modelName: 'text-embedding-v4',
      }

      expect(() => EmbedderFactory.createFromUnified(config)).toThrow(FactoryError)
    })

    it('should throw error for unsupported provider', () => {
      const config = {
        provider: 'unsupported' as any,
        modelName: 'test-model',
      }

      expect(() => EmbedderFactory.createFromUnified(config)).toThrow(FactoryError)
    })
  })

  describe('getDefaultConfig', () => {
    it('should return local default config', () => {
      const config = EmbedderFactory.getDefaultConfig('local')

      expect(config.provider).toBe('local')
      expect(config.modelName).toBe('Xenova/all-MiniLM-L6-v2')
      expect(config.batchSize).toBe(8) // Default is 8, not 10
      expect(config.cacheDir).toBe('./models/')
    })

    it('should return qwen default config', () => {
      const config = EmbedderFactory.getDefaultConfig('qwen')

      expect(config.provider).toBe('qwen')
      expect(config.modelName).toBe('text-embedding-v4')
      expect(config.batchSize).toBe(10) // Qwen API uses batch size of 10
    })

    it('should throw error for unsupported provider', () => {
      expect(() => EmbedderFactory.getDefaultConfig('unsupported' as any)).toThrow(FactoryError)
    })
  })
})
