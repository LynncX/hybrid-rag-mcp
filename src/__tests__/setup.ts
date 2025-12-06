// Test setup file

import { vi } from 'vitest'

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}

// Set test environment
process.env.NODE_ENV = 'test'

// Mock file system operations if needed
vi.mock('fs', () => ({
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  existsSync: vi.fn(() => true),
  statSync: vi.fn(() => ({ size: 1024 })),
}))

// Mock LanceDB
vi.mock('@lancedb/lancedb', () => ({
  connect: vi.fn(() => ({
    tableNames: vi.fn(() => Promise.resolve(['chunks'])),
    openTable: vi.fn(() => ({
      query: vi.fn(() => ({
        limit: vi.fn(() => ({
          toArray: vi.fn(() => Promise.resolve([])),
        })),
      })),
      add: vi.fn(),
      delete: vi.fn(),
    })),
    createTable: vi.fn(),
  })),
}))

// Mock transformers.js
vi.mock('@huggingface/transformers', () => ({
  env: { cacheDir: './models' },
  pipeline: vi.fn(() => ({
    __call__: vi.fn(() =>
      Promise.resolve({
        data: new Float32Array([1, 2, 3, 4, 5]),
      })
    ),
  })),
}))

// Mock external libraries
vi.mock('mammoth', () => ({
  extractRawText: vi.fn(() => Promise.resolve({ value: 'test content' })),
}))

vi.mock('pdf-parse', () => ({
  __esModule: true,
  default: vi.fn(() => Promise.resolve({ text: 'test content' })),
}))

vi.mock('axios', () => ({
  create: vi.fn(() => ({
    post: vi.fn(() =>
      Promise.resolve({
        data: {
          data: [{ embedding: [1, 2, 3, 4, 5] }],
          output: { results: [{ index: 0, relevance_score: 0.9 }] },
        },
      })
    ),
  })),
}))
