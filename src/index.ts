#!/usr/bin/env node
// Entry point for Hybrid RAG MCP Server

import { RAGServer } from './server/index.js'
import { ConfigMigration } from './types/config.js'

/**
 * Entry point - Start Hybrid RAG MCP Server
 */
async function main(): Promise<void> {
  try {
    // Get configuration from environment variables (with migration from legacy)
    const config = ConfigMigration.fromEnvironment()

    console.log('Starting Hybrid RAG MCP Server...')
    console.log('Configuration:', {
      dbPath: config.dbPath,
      baseDir: config.baseDir,
      maxFileSize: config.maxFileSize,
      chunkSize: config.chunkSize,
      chunkOverlap: config.chunkOverlap,
      embedding: config.embedding,
      reranking: config.reranking,
    })

    // Start RAGServer
    const server = new RAGServer(config)
    await server.initialize()
    await server.run()

    console.log('Hybrid RAG MCP Server started successfully')
  } catch (error) {
    console.error('Failed to start Hybrid RAG MCP Server:', error)
    process.exit(1)
  }
}

// Global error handling
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error)
  process.exit(1)
})

// Execute main
main()
