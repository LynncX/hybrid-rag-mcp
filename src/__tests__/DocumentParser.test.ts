// Document parser tests

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ValidationError } from '../errors/index.js'
import { DocumentParser } from '../parser/index.js'
import { PathUtils } from '../services/path/PathUtils.js'

describe('DocumentParser', () => {
  let parser: DocumentParser

  beforeEach(() => {
    parser = new DocumentParser({
      baseDir: '/test/documents',
      maxFileSize: 1024 * 1024, // 1MB
    })
  })

  describe('validateFilePath', () => {
    it('should allow absolute paths within base directory', () => {
      const validPath = '/test/documents/subfolder/file.txt'
      expect(() => parser.validateFilePath(validPath)).not.toThrow()
    })

    it('should reject relative paths', () => {
      const relativePath = 'documents/file.txt'
      expect(() => parser.validateFilePath(relativePath)).toThrow(ValidationError)
    })

    it('should reject paths outside base directory', () => {
      const outsidePath = '/etc/passwd'
      expect(() => parser.validateFilePath(outsidePath)).toThrow(ValidationError)
    })

    it('should reject path traversal attempts', () => {
      const traversalPath = '/test/documents/../../../etc/passwd'
      expect(() => parser.validateFilePath(traversalPath)).toThrow(ValidationError)
    })
  })

  describe('parseFile', () => {
    it('should validate file path before parsing', async () => {
      const invalidPath = '/etc/passwd'
      await expect(parser.parseFile(invalidPath)).rejects.toThrow(ValidationError)
    })

    it('should handle file extension detection correctly', async () => {
      // Test that the extension detection works
      expect(PathUtils.getFileExtension('document.pdf')).toBe('pdf')
      expect(PathUtils.getFileExtension('document.docx')).toBe('docx')
      expect(PathUtils.getFileExtension('document.txt')).toBe('txt')
      expect(PathUtils.getFileExtension('document.md')).toBe('md')
      expect(PathUtils.getFileExtension('document.markdown')).toBe('markdown')
    })
  })
})
