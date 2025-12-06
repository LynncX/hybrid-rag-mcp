// DocumentChunker implementation with code-aware structure preservation

import * as path from 'node:path'
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'

// ============================================
// Type Definitions
// ============================================

/**
 * DocumentChunker configuration
 */
export interface ChunkerConfig {
  /** Chunk size (characters) */
  chunkSize: number
  /** Overlap (characters) */
  chunkOverlap: number
}

/**
 * Text chunk with enhanced metadata
 */
export interface TextChunk {
  /** Chunk text */
  text: string
  /** Chunk index (zero-based) */
  index: number
  /** File extension for context */
  fileExtension?: string
  /** Parent section title for markdown */
  parentSection?: string
}

// ============================================
// DocumentChunker Class
// ============================================

/**
 * Enhanced DocumentChunker with code-aware structure preservation
 *
 * Responsibilities:
 * - Code-aware chunking for C/H files (preserves registers, structs, macros)
 * - Markdown structure protection (maintains header hierarchy)
 * - File-type specific splitting strategies
 */
export class DocumentChunker {
  private splitter: RecursiveCharacterTextSplitter | null = null
  private readonly config: ChunkerConfig

  constructor(config: ChunkerConfig) {
    this.config = config
  }

  /**
   * Initialize RecursiveCharacterTextSplitter with default configuration
   */
  async initialize(): Promise<void> {
    this.splitter = new RecursiveCharacterTextSplitter({
      chunkSize: this.config.chunkSize,
      chunkOverlap: this.config.chunkOverlap,
    })

    console.log(
      `DocumentChunker initialized: chunkSize=${this.config.chunkSize}, chunkOverlap=${this.config.chunkOverlap}`
    )
  }

  /**
   * Split text into chunks with file-type awareness
   *
   * @param text - Text to split
   * @param filePath - Optional file path for type-aware chunking
   * @returns Array of chunks with enhanced metadata
   */
  async chunkText(text: string, filePath?: string): Promise<TextChunk[]> {
    if (!this.splitter) {
      throw new Error('DocumentChunker not initialized')
    }

    // Empty string handling: return empty array (no error)
    if (text.length === 0) {
      return []
    }

    const fileExtension = filePath ? path.extname(filePath).toLowerCase() : ''

    try {
      const startTime = Date.now()

      let chunks: TextChunk[]

      // Route to specialized chunker based on file type
      if (this.isCHeaderFile(fileExtension)) {
        chunks = await this.chunkCHeaderFile(text, fileExtension)
      } else if (this.isMarkdownFile(fileExtension)) {
        chunks = await this.chunkMarkdownFile(text, fileExtension)
      } else {
        chunks = await this.chunkGenericFile(text)
      }

      const duration = Date.now() - startTime
      console.log(
        `Chunked ${fileExtension || 'generic'} text into ${chunks.length} chunks in ${duration}ms`
      )

      return chunks
    } catch (error) {
      console.error('Failed to chunk text:', error)
      throw error
    }
  }

  /**
   * Check if file is C/C++ header or source
   */
  private isCHeaderFile(extension: string): boolean {
    return ['.h', '.c', '.hpp', '.cpp'].includes(extension)
  }

  /**
   * Check if file is Markdown
   */
  private isMarkdownFile(extension: string): boolean {
    return ['.md', '.markdown'].includes(extension)
  }

  /**
   * Chunk C/H files with structure preservation
   */
  private async chunkCHeaderFile(text: string, fileExtension: string): Promise<TextChunk[]> {
    const chunks: TextChunk[] = []

    // Define patterns that should not be split
    const preservePatterns = [
      // SFR register definitions: sfr P0 = 0x80;
      /\bsfr\s+\w+\s*=\s*0x[0-9A-Fa-f]+;/g,
      // Sbit definitions: sbit T0 = P0^1;
      /\bsbit\s+\w+\s*=\s*\w+\^\d+;/g,
      // Macro definitions with hex values
      /#define\s+\w+\s+0x[0-9A-Fa-f]+/g,
      // Complete struct definitions (preserve entire struct)
      /typedef\s+struct\s*\{[^}]*\}\s*\w*;/gs,
      /struct\s+\w+\s*\{[^}]*\}\s*;/gs,
      // Function prototypes
      /\w+\s+\w+\s*\([^)]*\)\s*;/g,
    ]

    // First, extract preserved blocks
    const preservedBlocks: Array<{ text: string; startIndex: number; endIndex: number }> = []
    const workingText = text

    for (const pattern of preservePatterns) {
      let match: RegExpExecArray | null
      while ((match = pattern.exec(workingText)) !== null) {
        preservedBlocks.push({
          text: match[0],
          startIndex: match.index,
          endIndex: match.index + match[0].length,
        })
      }
    }

    // Sort by position and remove overlaps
    preservedBlocks.sort((a, b) => a.startIndex - b.startIndex)
    const nonOverlappingBlocks = this.removeOverlappingBlocks(preservedBlocks)

    // Create chunks around preserved blocks
    let currentIndex = 0
    let chunkIndex = 0

    for (const block of nonOverlappingBlocks) {
      // Add text before the preserved block
      if (currentIndex < block.startIndex) {
        const beforeText = workingText.substring(currentIndex, block.startIndex).trim()
        if (beforeText.length > 0) {
          const beforeChunks = await this.splitWithFallback(beforeText)
          for (const chunk of beforeChunks) {
            chunks.push({
              text: chunk,
              index: chunkIndex++,
              fileExtension,
            })
          }
        }
      }

      // Add the preserved block as its own chunk
      chunks.push({
        text: block.text,
        index: chunkIndex++,
        fileExtension,
      })

      currentIndex = block.endIndex
    }

    // Add remaining text after last preserved block
    if (currentIndex < workingText.length) {
      const afterText = workingText.substring(currentIndex).trim()
      if (afterText.length > 0) {
        const afterChunks = await this.splitWithFallback(afterText)
        for (const chunk of afterChunks) {
          chunks.push({
            text: chunk,
            index: chunkIndex++,
            fileExtension,
          })
        }
      }
    }

    return chunks.length > 0 ? chunks : await this.chunkGenericFile(text)
  }

  /**
   * Chunk Markdown files with header hierarchy preservation
   */
  private async chunkMarkdownFile(text: string, fileExtension: string): Promise<TextChunk[]> {
    const chunks: TextChunk[] = []
    const lines = text.split('\n')
    let currentSection = ''
    let currentContent: string[] = []
    let chunkIndex = 0

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]

      // Detect headers (## or ###)
      const headerMatch = line?.match(/^(#{2,})\s+(.+)$/)
      if (headerMatch) {
        // Save previous section if exists
        if (currentContent.length > 0) {
          const content = currentContent.join('\n').trim()
          if (content.length > 0) {
            const contentChunks = await this.splitWithFallback(content)
            for (const chunk of contentChunks) {
              const chunkData: TextChunk = {
                text: currentSection ? `[${currentSection}]\n${chunk}` : chunk,
                index: chunkIndex++,
                fileExtension,
              }
              if (currentSection) {
                chunkData.parentSection = currentSection
              }
              chunks.push(chunkData)
            }
          }
        }

        // Start new section
        currentSection = headerMatch[2]?.trim() || ''
        currentContent = [line || '']
      } else {
        currentContent.push(line || '')
      }
    }

    // Handle final section
    if (currentContent.length > 0) {
      const content = currentContent.join('\n').trim()
      if (content.length > 0) {
        const contentChunks = await this.splitWithFallback(content)
        for (const chunk of contentChunks) {
          const chunkData: TextChunk = {
            text: currentSection ? `[${currentSection}]\n${chunk}` : chunk,
            index: chunkIndex++,
            fileExtension,
          }
          if (currentSection) {
            chunkData.parentSection = currentSection
          }
          chunks.push(chunkData)
        }
      }
    }

    return chunks.length > 0 ? chunks : await this.chunkGenericFile(text)
  }

  /**
   * Generic chunking fallback using the default splitter
   */
  private async chunkGenericFile(text: string): Promise<TextChunk[]> {
    const chunks = await this.splitter!.splitText(text)

    return chunks.map((chunk, index) => ({
      text: chunk,
      index,
    }))
  }

  /**
   * Remove overlapping blocks to avoid duplication
   */
  private removeOverlappingBlocks(
    blocks: Array<{ text: string; startIndex: number; endIndex: number }>
  ): Array<{ text: string; startIndex: number; endIndex: number }> {
    const nonOverlapping: Array<{ text: string; startIndex: number; endIndex: number }> = []

    for (const block of blocks) {
      if (nonOverlapping.length === 0) {
        nonOverlapping.push(block)
      } else {
        const lastBlock = nonOverlapping[nonOverlapping.length - 1]
        if (lastBlock && block.startIndex > lastBlock.endIndex) {
          nonOverlapping.push(block)
        }
        // If overlapping, skip this block (favor the first one found)
      }
    }

    return nonOverlapping
  }

  /**
   * Fallback splitter that respects chunk size limits
   */
  private async splitWithFallback(text: string): Promise<string[]> {
    if (text.length <= this.config.chunkSize) {
      return [text]
    }

    // Use the default splitter for oversized content
    return await this.splitter!.splitText(text)
  }
}
