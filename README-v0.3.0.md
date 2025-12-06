# MCP Hybrid RAG

A privacy-first document search server with hybrid embedding and reranking support. Run entirely locally or combine with cloud APIs for enhanced performance.

Built for the Model Context Protocol (MCP), this lets you use Cursor, Codex, Claude Code, or any MCP client to search through your documents using semantic search. Choose between local-only processing for maximum privacy or hybrid mode for better accuracy with API services.

## New in v0.3.0: Hybrid RAG

- **Hybrid Embedding Engine**: Choose between `Transformers.js` (Local) and `Alibaba Cloud Qwen` (API) via a unified interface.
- **Two-Stage Retrieval**: Optional reranker support to refine vector search results for better accuracy.
- **Cross-Platform Core**: Full Windows filesystem compatibility with normalized path handling.

### Key Features

- **Privacy-First**: Local processing keeps your data on your machine
- **Hybrid Modes**: Mix local and cloud services as needed
- **Windows Support**: Full compatibility with Windows paths and filesystems
- **Reranking**: Optional second-stage retrieval for improved relevance
- **Dimension Safety**: Automatic validation to prevent vector dimension mismatches

## Quick Start

Add the MCP server to your AI coding tool. Choose your tool below:

**For Cursor** - Add to `~/.cursor/mcp.json`:
```json
{
  "mcpServers": {
    "hybrid-rag": {
      "command": "npx",
      "args": ["-y", "mcp-local-rag"],
      "env": {
        "BASE_DIR": "/path/to/your/documents"
      }
    }
  }
}
```

**For Codex** - Add to `~/.codex/config.toml`:
```toml
[mcp_servers.hybrid-rag]
command = "npx"
args = ["-y", "mcp-local-rag"]

[mcp_servers.hybrid-rag.env]
BASE_DIR = "/path/to/your/documents"
```

**For Claude Code** - Run this command:
```bash
claude mcp add hybrid-rag --scope user --env BASE_DIR=/path/to/your/documents -- npx -y mcp-local-rag
```

Restart your tool, then start using:
```
"Ingest api-spec.pdf"
"What does this document say about authentication?"
```

That's it. No installation, no Docker, no complex setup.

## Configuration

The server works out of the box with sensible defaults, but you can customize it through environment variables. Version 0.3.0 introduces new configuration options for hybrid mode.

### New Environment Variables (v0.3.0)

| Variable | Default | Description |
|----------|---------|-------------|
| `EMBEDDING_PROVIDER` | `local` | Choose `local` for Transformers.js or `qwen` for Alibaba Cloud Qwen API |
| `EMBEDDING_MODEL_NAME` | `Xenova/all-MiniLM-L6-v2` (local) or `text-embedding-v4` (qwen) | Model name for the selected provider |
| `EMBEDDING_DIMENSION` | 384 (local) or 1024 (qwen) | Vector dimension (automatically set, but can be overridden) |
| `EMBEDDING_BATCH_SIZE` | 8 (local) or 10 (qwen) | Batch size for embedding generation |
| `RERANKING_ENABLED` | `false` | Enable two-stage retrieval with reranking |
| `RERANKING_PROVIDER` | `none` | Choose `local`, `qwen`, or `none` |
| `RERANKING_MODEL_NAME` | `Xenova/bge-reranker-base` (local) or `qwen3-rerank` (qwen) | Reranker model name |
| `RERANKING_MAX_DOCUMENTS` | 500 | Maximum documents to send to reranker API |
| `RERANKING_INSTRUCT` | (default instruction) | Custom instruction for reranking (Qwen only) |

**Note**: For Qwen API, you must set `DASHSCOPE_API_KEY` environment variable.

### Legacy Configuration

If you're upgrading from v0.2.x, the server automatically migrates your legacy configuration:
- `MODEL_NAME` → `EMBEDDING_MODEL_NAME` (with provider set to `local`)
- `CACHE_DIR` → Used for both local embedder and reranker cache

All other settings remain compatible.

### Example Hybrid Configuration

```bash
# Local embedding with Qwen reranking
EMBEDDING_PROVIDER=local
EMBEDDING_MODEL_NAME=Xenova/all-MiniLM-L6-v2
RERANKING_ENABLED=true
RERANKING_PROVIDER=qwen
RERANKING_MODEL_NAME=qwen3-rerank
DASHSCOPE_API_KEY=your_api_key_here

# Qwen embedding with local reranking
EMBEDDING_PROVIDER=qwen
EMBEDDING_MODEL_NAME=text-embedding-v4
EMBEDDING_DIMENSION=1024
RERANKING_ENABLED=true
RERANKING_PROVIDER=local
RERANKING_MODEL_NAME=Xenova/bge-reranker-base
DASHSCOPE_API_KEY=your_api_key_here
```

## Architecture Overview

The hybrid RAG architecture implements a strategy pattern with clear interfaces:

```
src/
├── interfaces/                 # Contracts for modularity
│   ├── IEmbedder.ts           # Embedder interface
│   ├── IReranker.ts           # Reranker interface
│   └── IVectorStore.ts        # VectorStore interface
├── services/                   # Concrete implementations
│   ├── embedder/
│   │   ├── LocalEmbedder.ts   # Transformers.js based
│   │   ├── QwenEmbedder.ts    # Alibaba Cloud Qwen API
│   │   └── EmbedderFactory.ts # Factory pattern
│   ├── reranker/
│   │   ├── LocalReranker.ts   # Transformers.js based
│   │   ├── QwenReranker.ts    # Alibaba Cloud Qwen API
│   │   └── RerankerFactory.ts # Factory pattern
│   └── path/
│       └── PathUtils.ts       # Windows normalization
├── types/
│   └── config.ts              # Configuration types
└── ...                        # Existing components
```

### Component Design

**Embedder Interface (Strategy Pattern)**
```typescript
interface IEmbedder {
  initialize(): Promise<void>;
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
  getDimension(): number; // Crucial for DB validation
}
```

**Reranker Interface**
```typescript
interface IReranker {
  initialize(): Promise<void>;
  rerank(query: string, documents: SearchResult[]): Promise<SearchResult[]>;
}
```

## How It Works

When you ingest a document, the parser extracts text based on the file type. PDFs use `pdf-parse`, DOCX uses `mammoth`, and text files are read directly. Path normalization ensures cross-platform compatibility.

The chunker splits the text using LangChain's RecursiveCharacterTextSplitter. It tries to break on natural boundaries (paragraphs, sentences) while keeping chunks around 512 characters. Adjacent chunks overlap by 100 characters to preserve context.

Each chunk goes through the selected embedding model:
- **Local Mode**: Transformers.js converts text into 384-dimensional vectors
- **Qwen API Mode**: Alibaba Cloud API converts text into 1024+ dimensional vectors

The system automatically validates vector dimension compatibility to prevent database corruption.

Vectors are stored in LanceDB, a columnar vector database that works with local files. No server process, no complex setup.

When you search, your query becomes a vector using the same model. LanceDB finds the chunks with vectors most similar to your query vector (using cosine similarity). If reranking is enabled, the top candidates (4x your limit) are sent to the reranker for refined scoring. The final top matches return to your MCP client with their original text and metadata.

## Security

**Path Restriction**: This server only accesses files within your `BASE_DIR`. Any attempt to access files outside this directory (e.g., via `../` path traversal) will be rejected. Uses cross-platform path normalization for Windows compatibility.

**Local Privacy**: In local mode, after the initial model download, nothing leaves your machine. You can verify with network monitoring tools—no outbound requests during ingestion or search.

**API Mode**: In hybrid mode with Qwen API, your document text and queries are sent to Alibaba Cloud for processing. Use local mode for maximum privacy, or hybrid mode when you need higher accuracy and are comfortable with cloud processing.

**Dimension Safety**: The VectorStore validates that all vectors have compatible dimensions, preventing database corruption when switching between embedding models.

## Performance Considerations

**Local Mode**:
- Query: ~1.2 seconds for 10,000 indexed chunks
- Embedding: ~30 seconds for 10MB document
- Memory: ~200MB idle, ~800MB peak

**Qwen API Mode**:
- Query: Network latency + API processing time
- Embedding: Network latency + API processing time
- Cost: $0.0005 per 1K tokens (text-embedding-v4)
- Rate limits: Refer to Alibaba Cloud documentation

**Reranking Impact**:
- Retrieves 4x more candidates initially
- Adds API call for Qwen reranking or local model processing
- Typically improves top-5 accuracy by 10-20%

## Development

### Building from Source

```bash
git clone https://github.com/shinpr/mcp-local-rag.git
cd mcp-local-rag
npm install
npm run build
```

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode for development
npm run test:watch
```

### New Dependencies

Version 0.3.0 adds:
- `axios`: HTTP client for API calls
- `cross-env`: Cross-platform environment variable handling

## FAQ

**Is this really private?**

Yes, in local mode. After the initial model download, nothing leaves your machine. You can verify with network monitoring tools—no outbound requests during ingestion or search.

In hybrid mode with Qwen API, your document text and queries are sent to Alibaba Cloud for processing. Use local mode for maximum privacy, or hybrid mode when you need higher accuracy and are comfortable with cloud processing.

**Can I use this offline?**

Yes, in local mode once the model is cached. The first run needs internet to download the model (~90MB), but after that, everything works offline.

**What happens if I switch embedding providers?**

The system includes dimension validation. If you switch from local (384 dimensions) to Qwen (1024 dimensions), the VectorStore will detect the mismatch and throw an error. You'll need to delete and recreate your database.

**How does reranking improve results?**

Reranking takes the top N results from vector search and re-scores them using a more sophisticated model. This is particularly helpful when:
- Keyword overlap is low but semantic meaning is high
- Documents have similar embedding vectors but different relevance
- You need precise ranking of the top results

**What are the costs for Qwen API?**

- Embedding: $0.0005 per 1K tokens (text-embedding-v4)
- Reranking: $0.0005 per 1K tokens (qwen3-rerank)
- Free tier: 1M tokens for 90 days after activation

**Can I use other API providers?**

The architecture is extensible. Currently supports Alibaba Cloud Qwen, but additional providers can be added by implementing the `IEmbedder` and `IReranker` interfaces.

## License

MIT License - see LICENSE file for details.

Free for personal and commercial use. No attribution required, but appreciated.

## Acknowledgments

Built with:
- [Model Context Protocol](https://modelcontextprotocol.io/) by Anthropic
- [LanceDB](https://lancedb.com/) for vector storage
- [Transformers.js](https://huggingface.co/docs/transformers.js) by HuggingFace
- [Alibaba Cloud Qwen](https://www.alibabacloud.com/product/dashscope) for API services
- [LangChain.js](https://js.langchain.com/) for text splitting

Created as a practical tool for developers who want flexible AI-powered document search with privacy options.