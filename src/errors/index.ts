// Unified error hierarchy for Hybrid RAG

// ============================================
// Base Error Classes
// ============================================

/**
 * Base application error
 */
export class RAGError extends Error {
  constructor(
    message: string,
    public readonly cause?: Error
  ) {
    super(message)
    this.name = this.constructor.name
  }
}

/**
 * Configuration error
 */
export class ConfigurationError extends RAGError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * File operation error
 */
export class FileOperationError extends RAGError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * Validation error (equivalent to 400)
 */
export class ValidationError extends RAGError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * API communication error
 */
export class ApiError extends RAGError {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

// ============================================
// Component-Specific Errors
// ============================================

/**
 * Embedding generation error
 */
export class EmbeddingError extends RAGError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * Reranking error
 */
export class RerankingError extends RAGError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * Database error
 */
export class DatabaseError extends RAGError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * Factory error
 */
export class FactoryError extends ConfigurationError {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * Dimension mismatch error
 */
export class DimensionMismatchError extends DatabaseError {
  constructor(
    message: string,
    public readonly expected: number,
    public readonly actual: number,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

/**
 * Provider not supported error
 */
export class ProviderNotSupportedError extends ConfigurationError {
  constructor(
    message: string,
    public readonly provider: string,
    public override readonly cause?: Error
  ) {
    super(message, cause)
  }
}

// ============================================
// Error Utilities
// ============================================

/**
 * Check if error is an API error
 */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

/**
 * Check if error is a configuration error
 */
export function isConfigurationError(error: unknown): error is ConfigurationError {
  return error instanceof ConfigurationError
}

/**
 * Check if error is a validation error
 */
export function isValidationError(error: unknown): error is ValidationError {
  return error instanceof ValidationError
}

/**
 * Get error message for display (production-safe)
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof RAGError) {
    return error.message
  }
  if (error instanceof Error) {
    return process.env['NODE_ENV'] === 'production' ? error.message : error.stack || error.message
  }
  return String(error)
}
