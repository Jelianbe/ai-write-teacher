import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

export interface ParsedFile {
  title: string;
  genre: string;
  chapters: { title: string; content: string }[];
}

export async function pickDocument(): Promise<DocumentPicker.DocumentPickerResult | null> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['text/plain', 'text/markdown'],
      copyToCacheDirectory: true,
    });
    return result;
  } catch (error) {
    console.error('Document picker error:', error);
    return null;
  }
}

export async function readFileContent(uri: string): Promise<string> {
  return FileSystem.readAsStringAsync(uri, { encoding: 'utf8' });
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
    
    if (chapterPattern.test(trimmed) && trimmed.length < 50) {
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
    if (line.startsWith('# ') && line.length < 80) {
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
