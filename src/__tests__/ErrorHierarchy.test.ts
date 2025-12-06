// Error hierarchy tests

import { describe, expect, it } from 'vitest'
import {
  ApiError,
  ConfigurationError,
  DatabaseError,
  DimensionMismatchError,
  EmbeddingError,
  FactoryError,
  FileOperationError,
  ProviderNotSupportedError,
  RAGError,
  RerankingError,
  ValidationError,
} from '../errors/index.js'

describe('Error Hierarchy', () => {
  describe('RAGError', () => {
    it('should create base RAGError with message and cause', () => {
      const cause = new Error('Underlying error')
      const error = new RAGError('Test error', cause)

      expect(error.message).toBe('Test error')
      expect(error.cause).toBe(cause)
      expect(error.name).toBe('RAGError')
    })

    it('should create RAGError without cause', () => {
      const error = new RAGError('Test error')

      expect(error.message).toBe('Test error')
      expect(error.cause).toBeUndefined()
    })
  })

  describe('ConfigurationError', () => {
    it('should extend RAGError', () => {
      const error = new ConfigurationError('Config error')

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('ConfigurationError')
      expect(error.message).toBe('Config error')
    })
  })

  describe('ValidationError', () => {
    it('should extend RAGError', () => {
      const error = new ValidationError('Validation failed')

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('ValidationError')
    })
  })

  describe('FileOperationError', () => {
    it('should extend RAGError', () => {
      const error = new FileOperationError('File operation failed')

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('FileOperationError')
    })
  })

  describe('ApiError', () => {
    it('should extend RAGError with status code', () => {
      const error = new ApiError('API request failed', 404)

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('ApiError')
      expect(error.statusCode).toBe(404)
    })

    it('should create ApiError without status code', () => {
      const error = new ApiError('API request failed')

      expect(error.statusCode).toBeUndefined()
    })
  })

  describe('EmbeddingError', () => {
    it('should extend RAGError', () => {
      const error = new EmbeddingError('Embedding failed')

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('EmbeddingError')
    })
  })

  describe('RerankingError', () => {
    it('should extend RAGError', () => {
      const error = new RerankingError('Reranking failed')

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('RerankingError')
    })
  })

  describe('DatabaseError', () => {
    it('should extend RAGError', () => {
      const error = new DatabaseError('Database error')

      expect(error).toBeInstanceOf(RAGError)
      expect(error.name).toBe('DatabaseError')
    })
  })

  describe('FactoryError', () => {
    it('should extend ConfigurationError', () => {
      const error = new FactoryError('Factory error')

      expect(error).toBeInstanceOf(RAGError)
      expect(error).toBeInstanceOf(ConfigurationError)
      expect(error.name).toBe('FactoryError')
    })
  })

  describe('DimensionMismatchError', () => {
    it('should extend DatabaseError with dimension info', () => {
      const error = new DimensionMismatchError('Dimension mismatch', 384, 768)

      expect(error).toBeInstanceOf(RAGError)
      expect(error).toBeInstanceOf(DatabaseError)
      expect(error.name).toBe('DimensionMismatchError')
      expect(error.expected).toBe(384)
      expect(error.actual).toBe(768)
    })
  })

  describe('ProviderNotSupportedError', () => {
    it('should extend ConfigurationError with provider info', () => {
      const error = new ProviderNotSupportedError('Provider not supported', 'unknown')

      expect(error).toBeInstanceOf(RAGError)
      expect(error).toBeInstanceOf(ConfigurationError)
      expect(error.name).toBe('ProviderNotSupportedError')
      expect(error.provider).toBe('unknown')
    })
  })

  describe('Error Chain', () => {
    it('should maintain error chain correctly', () => {
      const underlyingError = new Error('Network timeout')
      const apiError = new ApiError('API request failed', 500, underlyingError)
      const embeddingError = new EmbeddingError('Failed to generate embeddings', apiError)

      expect(embeddingError.cause).toBe(apiError)
      expect((embeddingError.cause as ApiError).statusCode).toBe(500)
      expect((embeddingError.cause as ApiError).cause).toBe(underlyingError)
    })
  })
})
