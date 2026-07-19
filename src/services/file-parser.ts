// isMock removed — not exported by expo-document-picker SDK 57
const isDocumentPickerMock = false;

import { FILE_PARSER_LIMITS } from '@/config/shared-constants';

export interface ParsedFile {
  title: string;
  genre: string;
  chapters: { title: string; content: string }[];
}

export interface DocumentPickerAsset {
  uri: string;
  name: string;
  size?: number;
  mimeType?: string;
}

export interface DocumentPickerResult {
  canceled: boolean;
  assets?: DocumentPickerAsset[];
}

let cachedDocumentPicker: typeof import('expo-document-picker') | null = null;
async function loadDocumentPicker() {
  if (cachedDocumentPicker) return cachedDocumentPicker;
  cachedDocumentPicker = await import('expo-document-picker');
  return cachedDocumentPicker;
}

export const isDocumentPickerAvailable = !isDocumentPickerMock;

/**
 * Opens the system file picker. Returns null when the user cancels or when
 * the underlying native module is unavailable in the current build.
 */
export async function pickDocument(): Promise<DocumentPickerResult | null> {
  if (isDocumentPickerMock) return null;
  try {
    const DocumentPicker = await loadDocumentPicker();
    const result = await DocumentPicker.getDocumentAsync({
      type: ['text/plain', 'text/markdown'],
      copyToCacheDirectory: true,
    });
    return result as DocumentPickerResult;
  } catch (error) {
    console.error('Document picker error:', error);
    return null;
  }
}

/**
 * Reads a text file from a content:// or file:// URI using the platform fetch
 * implementation. We intentionally avoid `expo-file-system` here so this code
 * path works on prebuilt APKs that don't ship the FileSystem native module.
 */
export async function readFileContent(uri: string): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`读取文件失败 (HTTP ${response.status})`);
  }
  return await response.text();
}

export function parseTxtFile(content: string, fileName: string): ParsedFile {
  const title = fileName.replace(/\.[^/.]+$/, '') || '未命名作品';

  const chapters: { title: string; content: string }[] = [];
  const lines = content.split(/\r?\n/);

  let currentChapterTitle = '第一章';
  let currentChapterContent = '';

  const chapterPattern = /^(第[一二三四五六七八九十百千万\d]+[章节回幕篇]|Chapter\s*\d+)/i;

  for (const line of lines) {
    const trimmed = line.trim();

    if (chapterPattern.test(trimmed) && trimmed.length < FILE_PARSER_LIMITS.CHAPTER_TITLE_MAX_LENGTH) {
      if (currentChapterContent.trim()) {
        chapters.push({
          title: currentChapterTitle,
          content: currentChapterContent.trim(),
        });
      }
      currentChapterTitle = trimmed;
      currentChapterContent = '';
    } else {
      currentChapterContent += line + '\n';
    }
  }

  if (currentChapterContent.trim()) {
    chapters.push({
      title: currentChapterTitle,
      content: currentChapterContent.trim(),
    });
  }

  if (chapters.length === 0) {
    chapters.push({
      title: '第一章',
      content: content.trim(),
    });
  }

  return {
    title,
    genre: '未知',
    chapters,
  };
}

export function parseMdFile(content: string, fileName: string): ParsedFile {
  const title = fileName.replace(/\.[^/.]+$/, '') || '未命名作品';

  const chapters: { title: string; content: string }[] = [];
  const lines = content.split(/\r?\n/);

  let currentChapterTitle = '第一章';
  let currentChapterContent = '';

  for (const line of lines) {
    if (line.startsWith('# ') && line.length < FILE_PARSER_LIMITS.HEADING1_MAX_LENGTH) {
      if (currentChapterContent.trim()) {
        chapters.push({
          title: currentChapterTitle,
          content: currentChapterContent.trim(),
        });
      }
      currentChapterTitle = line.replace(/^#\s*/, '');
      currentChapterContent = '';
    } else {
      currentChapterContent += line + '\n';
    }
  }

  if (currentChapterContent.trim()) {
    chapters.push({
      title: currentChapterTitle,
      content: currentChapterContent.trim(),
    });
  }

  if (chapters.length === 0) {
    chapters.push({
      title: '第一章',
      content: content.trim(),
    });
  }

  return {
    title,
    genre: '未知',
    chapters,
  };
}

export function parseDocument(content: string, fileName: string): ParsedFile {
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith('.md') || lowerName.endsWith('.markdown')) {
    return parseMdFile(content, fileName);
  }

  return parseTxtFile(content, fileName);
}
