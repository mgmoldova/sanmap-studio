import { GTAFolderInfo } from '../types/project';

/**
 * Validates whether a file/folder path is safe and free from path traversal vulnerabilities.
 */
export function isSafePath(inputPath: string): boolean {
  if (!inputPath || typeof inputPath !== 'string') {
    return false;
  }

  const trimmed = inputPath.trim();
  if (trimmed.length === 0) {
    return false;
  }

  // Prevent path traversal attempts
  if (trimmed.includes('..') || trimmed.includes('\0')) {
    return false;
  }

  // Windows path validation (e.g. C:\... or relative valid name)
  const isWindowsAbsolute = /^[a-zA-Z]:[\\/]/;
  const isUNC = /^\\\\[^\\]+\\[^\\]+/;

  return isWindowsAbsolute.test(trimmed) || isUNC.test(trimmed) || !/[<>:"|?*]/.test(trimmed);
}

/**
 * Sanitizes a filename by stripping invalid operating system characters.
 */
export function sanitizeFileName(fileName: string): string {
  if (!fileName) return 'untitled';
  // eslint-disable-next-line no-control-regex
  return fileName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
}

/**
 * Validates GTA San Andreas installation directory structure.
 */
export function validateGTAFolder(
  folderPath: string,
  checkFileExistsFn?: (fullPath: string) => boolean
): GTAFolderInfo {
  if (!isSafePath(folderPath)) {
    return {
      path: folderPath,
      isValid: false,
      hasGta3Img: false,
      missingFiles: ['Invalid path format']
    };
  }

  const requiredFiles = ['models/gta3.img'];
  const missingFiles: string[] = [];

  if (checkFileExistsFn) {
    for (const relFile of requiredFiles) {
      // Normalize slashes for Windows
      const sep = folderPath.includes('/') ? '/' : '\\';
      const fullPath = `${folderPath.replace(/[\\/]+$/, '')}${sep}${relFile.replace('/', sep)}`;
      if (!checkFileExistsFn(fullPath)) {
        missingFiles.push(relFile);
      }
    }
  }

  const hasGta3Img = !missingFiles.includes('models/gta3.img');
  const isValid = missingFiles.length === 0;

  return {
    path: folderPath,
    isValid,
    hasGta3Img,
    missingFiles
  };
}
