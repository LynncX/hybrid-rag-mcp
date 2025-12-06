// Embedder interface for hybrid RAG architecture

// ============================================
// Type Definitions
// ============================================

/**
 * Embedder interface supporting both local and API-based embedding generation
 */
export interface IEmbedder {
  /**
   * Initialize the embedder (download models, setup API connections, etc.)
   */
  initialize(): Promise<void>

  /**
   * Generate embedding vector for a single text
   * @param text - Input text to embed
   * @returns Embedding vector
   */
  embed(text: string): Promise<number[]>

  /**
   * Generate embedding vectors for multiple texts (batch processing)
   * @param texts - Array of input texts to embed
   * @returns Array of embedding vectors
   */
  embedBatch(texts: string[]): Promise<number[][]>

  /**
   * Get the dimension of the embedding vectors
   * @returns Vector dimension (e.g., 384 for MiniLM, 1536 for Qwen)
   */
  getDimension(): number
}
