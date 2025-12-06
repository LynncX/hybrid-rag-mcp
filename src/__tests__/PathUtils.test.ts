// Cross-platform path utilities tests

import { describe, expect, it } from 'vitest'
import { PathUtils } from '../services/path/PathUtils.js'

describe('PathUtils', () => {
  describe('normalizePath', () => {
    it('should normalize Windows paths to forward slashes', () => {
      const windowsPath = 'C:\\Users\\user\\documents\\file.txt'
      const normalized = PathUtils.normalizePath(windowsPath)
      expect(normalized).toBe('C:/Users/user/documents/file.txt')
    })

    it('should leave Unix paths unchanged', () => {
      const unixPath = '/home/user/documents/file.txt'
      const normalized = PathUtils.normalizePath(unixPath)
      expect(normalized).toBe('/home/user/documents/file.txt')
    })

    it('should handle mixed separators', () => {
      const mixedPath = 'C:/Users\\user/documents/file.txt'
      const normalized = PathUtils.normalizePath(mixedPath)
      expect(normalized).toBe('C:/Users/user/documents/file.txt')
    })
  })

  describe('isSafePath', () => {
    it('should allow paths within base directory', () => {
      const base = '/home/user/documents'
      const target = '/home/user/documents/subfolder/file.txt'
      const isSafe = PathUtils.isSafePath(base, target)
      expect(isSafe).toBe(true)
    })

    it('should block paths outside base directory', () => {
      const base = '/home/user/documents'
      const target = '/home/user/other/secrets.txt'
      const isSafe = PathUtils.isSafePath(base, target)
      expect(isSafe).toBe(false)
    })

    it('should block path traversal attacks', () => {
      const base = '/home/user/documents'
      const target = '/home/user/documents/../../../etc/passwd'
      const isSafe = PathUtils.isSafePath(base, target)
      expect(isSafe).toBe(false)
    })

    it('should handle Windows drive case sensitivity', () => {
      const base = 'C:\\Users\\user\\documents'
      const target = 'c:\\users\\user\\documents\\subfolder\\file.txt'
      const isSafe = PathUtils.isSafePath(base, target)
      expect(isSafe).toBe(true)
    })
  })

  describe('getFileName', () => {
    it('should extract filename from Unix path', () => {
      const path = '/home/user/documents/file.txt'
      const fileName = PathUtils.getFileName(path)
      expect(fileName).toBe('file.txt')
    })

    it('should extract filename from Windows path', () => {
      const path = 'C:\\Users\\user\\documents\\file.txt'
      const fileName = PathUtils.getFileName(path)
      expect(fileName).toBe('file.txt')
    })

    it('should handle paths with trailing slash', () => {
      const path = '/home/user/documents/'
      const fileName = PathUtils.getFileName(path)
      expect(fileName).toBe('')
    })
  })

  describe('getFileExtension', () => {
    it('should extract extension without dot', () => {
      const path = '/home/user/documents/file.txt'
      const extension = PathUtils.getFileExtension(path)
      expect(extension).toBe('txt')
    })

    it('should handle multiple dots', () => {
      const path = '/home/user/documents/file.backup.txt'
      const extension = PathUtils.getFileExtension(path)
      expect(extension).toBe('txt')
    })

    it('should return empty string for no extension', () => {
      const path = '/home/user/documents/file'
      const extension = PathUtils.getFileExtension(path)
      expect(extension).toBe('')
    })

    it('should handle dotfiles', () => {
      const path = '/home/user/.gitignore'
      const extension = PathUtils.getFileExtension(path)
      expect(extension).toBe('gitignore')
    })
  })

  describe('resolvePath', () => {
    it('should resolve multiple path segments', () => {
      const resolved = PathUtils.resolvePath('/home', 'user', 'documents', 'file.txt')
      expect(resolved).toBe('/home/user/documents/file.txt')
    })

    it('should normalize paths after resolution', () => {
      const resolved = PathUtils.resolvePath('C:\\Users', 'user\\documents', 'file.txt')
      expect(resolved).toBe('C:/Users/user/documents/file.txt')
    })
  })

  describe('fileUrlToPath', () => {
    it('should convert file URL to path', () => {
      const url = 'file:///home/user/documents/file.txt'
      const path = PathUtils.fileUrlToPath(url)
      expect(path).toBe('/home/user/documents/file.txt')
    })

    it('should handle Windows file URLs', () => {
      const url = 'file:///C:/Users/user/documents/file.txt'
      const path = PathUtils.fileUrlToPath(url)
      expect(path).toBe('C:/Users/user/documents/file.txt')
    })

    it('should handle encoded URLs', () => {
      const url = 'file:///home/user/documents/file%20name.txt'
      const path = PathUtils.fileUrlToPath(url)
      expect(path).toBe('/home/user/documents/file name.txt')
    })

    it('should reject non-file URLs', () => {
      const url = 'https://example.com/file.txt'
      expect(() => PathUtils.fileUrlToPath(url)).toThrow('Unsupported URL protocol')
    })

    it('should reject invalid URLs', () => {
      const url = 'not-a-url'
      expect(() => PathUtils.fileUrlToPath(url)).toThrow('Invalid URL format')
    })
  })
})
