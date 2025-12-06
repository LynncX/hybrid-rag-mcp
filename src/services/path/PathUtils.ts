// Path utilities for cross-platform compatibility

import { resolve } from 'node:path'

// ============================================
// Type Definitions
// ============================================

/**
 * Path utilities for Windows compatibility
 */
export class PathUtils {
  /**
   * Normalize path separators to forward slashes for consistency
   * @param path - Input path
   * @returns Normalized path with forward slashes
   */
  static normalizePath(path: string): string {
    return path.replace(/\\/g, '/')
  }

  /**
   * Resolve path with consistent separator handling
   * @param paths - Path segments
   * @returns Resolved path with forward slashes
   */
  static resolvePath(...paths: string[]): string {
    const resolved = resolve(...paths)
    return PathUtils.normalizePath(resolved)
  }

  /**
   * Check if a target path is safe (within base directory)
   * @param base - Base directory path
   * @param target - Target path to validate
   * @returns True if safe, false otherwise
   */
  static isSafePath(base: string, target: string): boolean {
    const normalizedBase = PathUtils.normalizePath(resolve(base).toLowerCase())
    const normalizedTarget = PathUtils.normalizePath(resolve(target).toLowerCase())

    // On Windows, handle drive letter case sensitivity
    const windowsBase = normalizedBase.replace(/^([a-z]):/, (_, drive) => `${drive.toUpperCase()}:`)
    const windowsTarget = normalizedTarget.replace(
      /^([a-z]):/,
      (_, drive) => `${drive.toUpperCase()}:`
    )

    return windowsTarget.startsWith(windowsBase)
  }

  /**
   * Convert file:// URL to file path
   * @param fileUrl - file:// URL
   * @returns File path
   */
  static fileUrlToPath(fileUrl: string): string {
    if (!fileUrl.startsWith('file://')) {
      throw new Error('Invalid file:// URL')
    }

    let path = fileUrl.substring(7) // Remove 'file://'

    // Handle Windows UNC paths
    if (path.startsWith('//')) {
      path = path.substring(2)
    }

    // Handle Windows drive letters
    if (path.startsWith('/') && /^[a-zA-Z]:/.test(path.substring(1))) {
      path = path.substring(1)
    }

    return PathUtils.normalizePath(decodeURIComponent(path))
  }

  /**
   * Get file extension
   * @param filePath - File path
   * @returns File extension (without dot)
   */
  static getFileExtension(filePath: string): string {
    const normalized = PathUtils.normalizePath(filePath)
    const parts = normalized.split('/')
    const fileName = parts[parts.length - 1]
    if (!fileName) return ''
    const lastDot = fileName.lastIndexOf('.')
    return lastDot > 0 ? fileName.substring(lastDot + 1).toLowerCase() : ''
  }

  /**
   * Get file name from path
   * @param filePath - File path
   * @returns File name with extension
   */
  static getFileName(filePath: string): string {
    const normalized = PathUtils.normalizePath(filePath)
    const parts = normalized.split('/')
    const fileName = parts[parts.length - 1]
    return fileName || ''
  }
}
