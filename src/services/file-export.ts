/**
 * 文件导出服务
 *
 * 支持将章节、素材、整部作品导出为 .txt / .md 文件。
 * 使用 expo-file-system (Next API: File/Paths) 写入临时文件 + Share API 让用户选择保存位置。
 */

import { Platform, Share } from 'react-native';
import { File, Paths } from 'expo-file-system';

// ── 类型定义 ──

export type ExportFormat = 'txt' | 'md';

export interface ExportResult {
  success: boolean;
  filePath?: string;
  error?: string;
}

interface ChapterData {
  title: string;
  content: string;
}

interface ManuscriptData {
  title: string;
  chapters: ChapterData[];
}

interface MaterialData {
  file_name: string;
  content: string;
}

// ── 临时文件管理 ──

/**
 * 写入临时文件到 cache 目录
 */
async function writeTempFile(
  fileName: string,
  content: string,
): Promise<string | null> {
  try {
    const file = new File(Paths.cache, fileName);
    file.write(content);
    return file.uri;
  } catch {
    return null;
  }
}

/**
 * 删除临时文件
 */
async function cleanupTempFile(filePath: string): Promise<void> {
  try {
    const file = new File(filePath);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // 清理失败不影响主流程
  }
}

// ── 内容组装 ──

/**
 * 将章节组装为 .txt 格式
 */
function formatChapterAsTxt(chapter: ChapterData): string {
  return `${chapter.title}\n\n${chapter.content}\n`;
}

/**
 * 将章节组装为 .md 格式
 */
function formatChapterAsMd(chapter: ChapterData): string {
  return `# ${chapter.title}\n\n${chapter.content}\n`;
}

/**
 * 将整部作品组装为文本
 */
function formatManuscript(
  manuscript: ManuscriptData,
  format: ExportFormat,
): string {
  const separator = format === 'md' ? '\n---\n\n' : '\n\n';
  const formatter = format === 'md' ? formatChapterAsMd : formatChapterAsTxt;
  return manuscript.chapters
    .map(formatter)
    .join(separator)
    .trim();
}

/**
 * 生成安全的文件名
 */
function sanitizeFileName(name: string): string {
  return name
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 50) || 'export';
}

// ── 导出函数 ──

/**
 * 导出单章节
 */
export async function exportChapter(
  chapter: ChapterData,
  format: ExportFormat,
): Promise<ExportResult> {
  const ext = format === 'md' ? 'md' : 'txt';
  const fileName = `${sanitizeFileName(chapter.title)}.${ext}`;
  const content = format === 'md'
    ? formatChapterAsMd(chapter)
    : formatChapterAsTxt(chapter);

  return doExport(fileName, content);
}

/**
 * 导出整部作品
 */
export async function exportManuscript(
  manuscript: ManuscriptData,
  format: ExportFormat,
): Promise<ExportResult> {
  const ext = format === 'md' ? 'md' : 'txt';
  const fileName = `${sanitizeFileName(manuscript.title)}.${ext}`;
  const content = formatManuscript(manuscript, format);

  return doExport(fileName, content);
}

/**
 * 导出素材文件
 */
export async function exportMaterial(
  file: MaterialData,
  format: ExportFormat,
): Promise<ExportResult> {
  const ext = format === 'md' ? 'md' : 'txt';
  const baseName = sanitizeFileName(file.file_name.replace(/\.[^/.]+$/, ''));
  const fileName = `${baseName}.${ext}`;
  const content = file.content;

  return doExport(fileName, content);
}

/**
 * 导出纯文本（通用）
 */
export async function exportText(
  fileName: string,
  content: string,
  format: ExportFormat,
): Promise<ExportResult> {
  const ext = format === 'md' ? 'md' : 'txt';
  const safeName = sanitizeFileName(fileName.replace(/\.[^/.]+$/, ''));
  const finalName = `${safeName}.${ext}`;

  return doExport(finalName, content);
}

/**
 * 核心导出逻辑：写入临时文件 → Share API → 清理
 */
async function doExport(
  fileName: string,
  content: string,
): Promise<ExportResult> {
  try {
    // 写入临时文件
    const filePath = await writeTempFile(fileName, content);
    if (!filePath) {
      // 回退方案：直接用 Share API 分享纯文本
      await Share.share({
        message: content,
        title: fileName,
      });
      return { success: true };
    }

    // 调用 Share API
    // mimeType 是 Android Share API 的扩展字段，TypeScript ShareContent 类型未包含
    const mimeType = fileName.endsWith('.md')
      ? 'text/markdown'
      : 'text/plain';

    const shareOptions = {
      url: Platform.OS === 'android' ? `file://${filePath}` : filePath,
      title: fileName,
      mimeType,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await Share.share(shareOptions as any);

    // 清理临时文件
    await cleanupTempFile(filePath);

    return { success: true, filePath };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { success: false, error: message };
  }
}

/**
 * 检查导出功能是否可用
 */
export async function isExportAvailable(): Promise<boolean> {
  return true;
}
