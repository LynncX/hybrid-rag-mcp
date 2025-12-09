(based on https://github.com/LynncX/hybrid-rag-mcp.git, assisted by claude code)
# MCP Hybrid RAG

A privacy-first document search server with hybrid embedding and reranking support, **optimized for embedded development**. Run entirely locally or combine with cloud APIs for enhanced performance.

Built for the Model Context Protocol (MCP), this lets you use Cursor, Codex, Claude Code, or any MCP client to search through your documents using semantic search. Choose between local-only processing for maximum privacy or hybrid mode for better accuracy with API services.

## 📚 Table of Contents

- [🚀 New in v0.3.0: T5L/C51 Embedded Development Optimization](#-new-in-v030-t5lc51-embedded-development-optimization)
- [🏗️ Directory Structure & Project Isolation](#️-directory-structure--project-isolation)
- [🚀 Quick Start](#-quick-start)
- [⚙️ Configuration](#️-configuration)
- [💻 Usage](#-usage)
- [🔧 Development](#-development)
- [🛡️ Security](#️-security)
- [🔍 Troubleshooting](#-troubleshooting)
- [🤝 Contributing](#-contributing)

## 🚀 New in v0.3.0: T5L/C51 Embedded Development Optimization

### ✨ Major Features

- **🔧 Code-Aware Chunking**: Intelligent splitting that preserves SFR registers, struct definitions, and macro declarations
- **📚 Embedded Context Enhancement**: Automatic file source injection and core type detection (C51 vs DGUS)
- **🔄 Hybrid Embedding Engine**: Choose between `Transformers.js` (Local) and `Alibaba Cloud Qwen` (API) via a unified interface
- **🎯 Two-Stage Retrieval**: Optional reranking with T5L-specific instructions for better accuracy
- **🪟 Cross-Platform Core**: Full Windows filesystem compatibility with normalized path handling
- **⚡ Enhanced Search**: Expanded candidate retrieval and symbol-aware ranking

### 🎯 Perfect for Embedded Development

**Solves Key Problems for T5L/C51 Developers:**
- ✅ **Preserves Register Definitions**: `sfr P0 = 0x80;` stays intact in single chunks
- ✅ **Maintains Struct Integrity**: Complete `struct Touch_Command_0x05_KeyReturn` definitions
- ✅ **Context-Rich Results**: Search results include file sources, sections, and dependency hints
- ✅ **Symbol-Aware Search**: Enhanced understanding of hex values like `0x5A`, `0xA5`, register addresses
- ✅ **Core Type Detection**: Automatically distinguishes between C51 (OS) and DGUS (GUI) content

## 🏗️ Directory Structure & Project Isolation

The RAG server automatically detects your project structure and creates isolated vector databases for each project:

### **Project Detection Logic**
```
🔍 Automatic Detection:
1. Start from BASE_DIR (documents directory)
2. Search upward for .claude directory
3. Use .claude directory location as project root
4. Place vector database in ProjectRoot/.rag-data/
```

### **Directory Structure Examples**

#### **Standard T5L Project**
```
DwinProject/                    ← Project Root (.claude detected here)
├── .claude/                    ← Claude Code project marker
├── .rag-data/                  ← 🆕 Vector database stored here
│   └── vector_db/              ← Isolated for this project
├── reference/                  ← Your BASE_DIR
│   └── documents/              ← Document files
│       ├── T5LOS8051.h
│       ├── uart_config.c
│       └── dgus_manual.pdf
└── src/                        ← Your source code
```

#### **Alternative Project Structure**
```
EmbeddedProject/                ← Project Root (.claude detected here)
├── .claude/                    ← Claude Code project marker
├── .rag-data/                  ← 🆕 Vector database stored here
│   └── vector_db/
├── docs/                       ← Your BASE_DIR
│   ├── api_specs/
│   └── manuals/
└── firmware/
```

### **Project Isolation Benefits**
- **✅ Complete Isolation**: Each project has its own vector database
- **✅ No Cross-Contamination**: Documents from Project A won't appear in Project B searches
- **✅ Portable**: Move projects and their RAG data stays together
- **✅ Clean**: Use `.rag-data/` in `.gitignore` to exclude from version control

### **Fallback Behavior**
If no `.claude` directory is found, the system places the database in the documents directory itself:
```
Documents/                      ← BASE_DIR
├── .rag-data/                  ← Fallback database location
│   └── vector_db/
└── project_files.pdf
```

## 🚀 Quick Start

### Method 1: Local Build (Recommended for Control)

**Step 1: Clone and Build**
```bash
git clone https://github.com/shinpr/mcp-local-rag.git
cd mcp-local-rag
npm install
npm run build
```

**Step 2: Configure Claude Code**
```bash
claude mcp add embedded-rag --scope user \
  --env BASE_DIR=/path/to/your/documents \
  --env EMBEDDING_PROVIDER=qwen \
  --env DASHSCOPE_API_KEY=your-api-key \
  --env RERANKING_ENABLED=true \
  --env RERANKING_PROVIDER=qwen \
  -- node /path/to/mcp-local-rag/dist/index.js
```

**Step 3: Start Using**
```
"Ingest all .h and .c files in the project"
"Find UART register definitions"
"Show me Touch Command structure definitions"
```

### Method 2: Direct NPM Install (Quick & Simple)

```bash
claude mcp add embedded-rag --scope user \
  --env BASE_DIR=/path/to/your/documents \
  --env EMBEDDING_PROVIDER=qwen \
  --env DASHSCOPE_API_KEY=your-api-key \
  -- npx -y mcp-local-rag
```

## ⚙️ Configuration

### Environment Variables

#### Core Settings
| Variable | Default | Description | Required |
|----------|---------|-------------|----------|
| `BASE_DIR` | Current directory | Document root directory | ✅ |
| `DASHSCOPE_API_KEY` | - | Qwen API key | ✅ for Qwen |

#### Performance Settings
| Variable | Default | Description |
|----------|---------|-------------|
| `EMBEDDING_PROVIDER` | `local` | `local` or `qwen` |
| `EMBEDDING_MODEL_NAME` | `Xenova/all-MiniLM-L6-v2` | Model name |
| `RERANKING_ENABLED` | `false` | Enable reranking |
| `RERANKING_PROVIDER` | `none` | `local`, `qwen`, or `none` |
| `CHUNK_SIZE` | `512` | Text chunk size |
| `CHUNK_OVERLAP` | `100` | Context overlap |

### Recommended Configurations

#### **T5L/C51 Development (High Accuracy)**
```json
{
  "BASE_DIR": "/path/to/embedded/project",
  "EMBEDDING_PROVIDER": "qwen",
  "DASHSCOPE_API_KEY": "your-api-key",
  "EMBEDDING_MODEL_NAME": "text-embedding-v4",
  "RERANKING_ENABLED": "true",
  "RERANKING_PROVIDER": "qwen",
  "CHUNK_SIZE": "512"
}
```

#### **Privacy-First (Local Only)**
```json
{
  "BASE_DIR": "/path/to/documents",
  "EMBEDDING_PROVIDER": "local",
  "RERANKING_ENABLED": "false"
}
```

## 💻 Usage

### Embedded Development
```
"Ingest T5LOS8051.h header file"
"Find UART SFR register definitions"
"Search for Touch Command structure definitions"
"Show me GPIO register addresses"
```

### General Documents
```
"Ingest api-specification.pdf"
"What does the documentation say about authentication?"
"Find information about error handling"
```

### Management Commands
```
"List all ingested files"
"Delete /path/to/old-file.pdf from the RAG system"
"Show the RAG server status"
```

## 🔧 Development

```bash
# Build
npm run build

# Type check
npm run type-check

# Code quality
npm run check:fix

# Tests
npm test
```

## 🛡️ Security

- **Path Restriction**: Only accesses files within `BASE_DIR`
- **Local Processing**: All local embedding happens on your machine
- **API Security**: HTTPS connections with timeout protections
- **Dimension Validation**: Prevents vector dimension mismatches

## 🔍 Troubleshooting

### Common Issues

**"No results found"**
- Documents must be ingested first: `"Ingest /path/to/document.pdf"`
- Check with: `"List all ingested files"`

**"Dimension mismatch" error**
- Delete database: `rm -rf .rag-data/` (or your project's `.rag-data/`)
- Re-ingest documents

**"API key required for Qwen"**
- Get key from [Alibaba Cloud Console](https://dashscope.console.aliyun.com/)
- Set `DASHSCOPE_API_KEY` environment variable

### MCP Client Issues

**Claude Code:**
```bash
claude mcp list  # Verify server
claude mcp remove embedded-rag  # Remove if needed
# Re-add with correct configuration
```

## 🤝 Contributing

Contributions welcome! Before submitting PRs:

1. Run tests: `npm test`
2. Code quality: `npm run check:all`
3. Add tests for new features
4. Update documentation

## 📄 License

MIT License - see LICENSE file for details.

## 🙏 Acknowledgments

Built with:
- [Model Context Protocol](https://modelcontextprotocol.io/) by Anthropic
- [LanceDB](https://lancedb.com/) for vector storage
- [Transformers.js](https://huggingface.co/docs/transformers.js) by HuggingFace
- [Alibaba Cloud Qwen](https://help.aliyun.com/zh/dashscope/) for API services