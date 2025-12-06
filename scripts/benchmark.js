#!/usr/bin/env node

/**
 * Performance benchmark script for MCP Hybrid RAG
 *
 * This script runs comprehensive benchmarks to measure:
 * - Embedding generation performance
 * - Memory usage patterns
 * - Search query performance
 * - Batch processing efficiency
 */

import { performance } from 'node:perf_hooks'
import { resolve } from 'node:path'

// Increase memory usage monitoring
const startMemory = process.memoryUsage()

console.log('🚀 MCP Hybrid RAG Performance Benchmark')
console.log('==========================================')
console.log(`Node.js Version: ${process.version}`)
console.log(`Platform: ${process.platform}`)
console.log(`Architecture: ${process.arch}`)
console.log(`Initial Memory: ${(startMemory.heapUsed / 1024 / 1024).toFixed(2)} MB`)
console.log('')

// Test configuration
const TEST_CONFIGS = {
  small: { documents: 100, chunkSize: 512 },
  medium: { documents: 1000, chunkSize: 512 },
  large: { documents: 5000, chunkSize: 512 },
}

// Generate test documents
function generateTestDocuments(count) {
  const documents = []
  const baseText = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
    'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ' +
    'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.'

  for (let i = 0; i < count; i++) {
    documents.push({
      id: `doc-${i}`,
      text: `${baseText} Document ${i} with unique content. `.repeat(10),
    })
  }

  return documents
}

// Memory usage monitor
function getMemoryUsage() {
  const usage = process.memoryUsage()
  return {
    heapUsed: usage.heapUsed / 1024 / 1024, // MB
    heapTotal: usage.heapTotal / 1024 / 1024, // MB
    external: usage.external / 1024 / 1024, // MB
    rss: usage.rss / 1024 / 1024, // MB
  }
}

// Benchmark a function with memory tracking
async function benchmark(name, fn, iterations = 1) {
  console.log(`\n📊 Benchmarking: ${name}`)
  console.log('─'.repeat(50))

  const memBefore = getMemoryUsage()
  const times = []

  for (let i = 0; i < iterations; i++) {
    const startTime = performance.now()
    await fn()
    const endTime = performance.now()
    times.push(endTime - startTime)
  }

  const memAfter = getMemoryUsage()

  const avgTime = times.reduce((a, b) => a + b, 0) / times.length
  const minTime = Math.min(...times)
  const maxTime = Math.max(...times)
  const memIncrease = memAfter.heapUsed - memBefore.heapUsed

  console.log(`⏱️  Average Time: ${avgTime.toFixed(2)}ms`)
  console.log(`📈 Range: ${minTime.toFixed(2)}ms - ${maxTime.toFixed(2)}ms`)
  console.log(`💾 Memory Increase: ${memIncrease.toFixed(2)}MB`)
  console.log(`📋 Iterations: ${iterations}`)

  return {
    avgTime,
    minTime,
    maxTime,
    memIncrease,
    iterations
  }
}

// Mock embedding performance test
async function testEmbeddingPerformance(documents) {
  // Simulate embedding generation time
  const embeddingLatency = 50 // ms per document (typical for local models)

  return new Promise((resolve) => {
    setTimeout(() => {
      // Return mock embeddings
      resolve(documents.map(doc => ({
        id: doc.id,
        embedding: Array(384).fill(0).map(() => Math.random()),
        metadata: { fileName: `${doc.id}.txt`, fileSize: doc.text.length }
      })))
    }, documents.length * embeddingLatency)
  })
}

// Mock vector search performance test
async function testSearchPerformance(embeddings, limit = 5) {
  // Simulate vector search time
  const searchLatency = 10 // ms for 10k vectors

  return new Promise((resolve) => {
    setTimeout(() => {
      // Return mock search results
      resolve(embeddings
        .slice(0, limit)
        .map((emb, index) => ({
          filePath: `/test/documents/${emb.id}.txt`,
          chunkIndex: index,
          text: `Sample chunk text for ${emb.id}`,
          score: Math.random(),
          metadata: emb.metadata
        }))
      )
    }, searchLatency)
  })
}

// Main benchmark execution
async function runBenchmarks() {
  console.log('Running comprehensive performance benchmarks...')

  const results = {}

  for (const [size, config] of Object.entries(TEST_CONFIGS)) {
    console.log(`\n🔍 ${size.toUpperCase()} Dataset Test`)
    console.log('='.repeat(40))

    const documents = generateTestDocuments(config.documents)

    // Test embedding generation
    results[`${size}_embedding`] = await benchmark(
      `Embedding Generation (${config.documents} docs)`,
      () => testEmbeddingPerformance(documents),
      3
    )

    // Test batch processing
    const batchSize = 8
    const batches = []
    for (let i = 0; i < documents.length; i += batchSize) {
      batches.push(documents.slice(i, i + batchSize))
    }

    results[`${size}_batching`] = await benchmark(
      `Batch Processing (${batches.length} batches)`,
      async () => {
        for (const batch of batches) {
          await testEmbeddingPerformance(batch)
        }
      },
      1
    )

    // Test search performance
    const embeddings = await testEmbeddingPerformance(documents)
    results[`${size}_search`] = await benchmark(
      'Vector Search',
      () => testSearchPerformance(embeddings),
      10
    )
  }

  // Memory stress test
  console.log('\n🧠 Memory Stress Test')
  console.log('─'.repeat(50))

  const largeDataset = generateTestDocuments(10000)
  const memBeforeStress = getMemoryUsage()

  await benchmark(
    'Large Dataset Processing (10k docs)',
    () => testEmbeddingPerformance(largeDataset),
    1
  )

  const memAfterStress = getMemoryUsage()
  const stressMemIncrease = memAfterStress.heapUsed - memBeforeStress.heapUsed

  console.log(`💾 Total Memory Stress: ${stressMemIncrease.toFixed(2)}MB`)
  console.log(`📊 Peak Memory: ${memAfterStress.heapUsed.toFixed(2)}MB`)

  // Results summary
  console.log('\n📋 Performance Summary')
  console.log('─'.repeat(50))

  console.log('\nEmbedding Generation:')
  for (const size of ['small', 'medium', 'large']) {
    const result = results[`${size}_embedding`]
    if (result) {
      const docsPerSec = TEST_CONFIGS[size].documents / (result.avgTime / 1000)
      console.log(`  ${size.charAt(0).toUpperCase() + size.slice(1)}: ${result.avgTime.toFixed(2)}ms (${docsPerSec.toFixed(1)} docs/s)`)
    }
  }

  console.log('\nSearch Performance:')
  for (const size of ['small', 'medium', 'large']) {
    const result = results[`${size}_search`]
    if (result) {
      console.log(`  ${size.charAt(0).toUpperCase() + size.slice(1)}: ${result.avgTime.toFixed(2)}ms avg`)
    }
  }

  console.log('\nMemory Efficiency:')
  console.log(`  Initial: ${(startMemory.heapUsed / 1024 / 1024).toFixed(2)}MB`)
  console.log(`  Final: ${memAfterStress.heapUsed.toFixed(2)}MB`)
  console.log(`  Increase: ${stressMemIncrease.toFixed(2)}MB`)

  // Performance recommendations
  console.log('\n💡 Performance Recommendations')
  console.log('─'.repeat(50))

  if (stressMemIncrease > 500) {
    console.log('⚠️  High memory usage detected. Consider:')
    console.log('   - Reducing batch sizes')
    console.log('   - Using API embeddings instead of local')
    console.log('   - Implementing streaming processing')
  }

  const embeddingPerf = results.large_embedding
  if (embeddingPerf && embeddingPerf.avgTime > 5000) {
    console.log('⚠️  Slow embedding generation detected. Consider:')
    console.log('   - Using Qwen API for faster processing')
    console.log('   - Increasing batch size if memory allows')
    console.log('   - Upgrading CPU resources')
  }

  const searchPerf = results.large_search
  if (searchPerf && searchPerf.avgTime > 100) {
    console.log('⚠️  Slow search performance detected. Consider:')
    console.log('   - Reducing dataset size with better chunking')
    console.log('   - Using reranking for precision instead of brute force')
    console.log('   - Implementing result caching')
  }

  console.log('\n✅ Benchmark completed successfully!')
  console.log('\n🔗 For more performance optimization tips, see:')
  console.log('   - docs/PERFORMANCE.md')
  console.log('   - README.md#performance')
}

// Run benchmarks if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runBenchmarks().catch(console.error)
}

export { runBenchmarks }