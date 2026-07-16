import { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { pickDocument, readFileContent, parseDocument, type ParsedFile } from '@/services/file-parser';
import { createManuscript, createChapter } from '@/db/dao/basic-dao';
import { addReference } from '@/db/dao/reference-dao';
import { useChatStore } from '@/store/chat-store';

interface FileUploadModalProps {
  visible: boolean;
  onClose: () => void;
  onUploadComplete: (manuscriptId: string, firstChapterId: string) => void;
}

export function FileUploadModal({ visible, onClose, onUploadComplete }: FileUploadModalProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { currentSessionId, createAndSwitchSession } = useChatStore();

  const handlePickFile = async () => {
    try {
      setError(null);
      setUploading(true);
      setProgressText('正在选择文件...');
      setProgress(10);

      const result = await pickDocument();
      if (!result || result.canceled) {
        setUploading(false);
        setProgress(0);
        return;
      }

      const doc = result.assets?.[0];
      if (!doc || !doc.uri) {
        throw new Error('文件读取失败');
      }

      setProgressText(`正在读取: ${doc.name}`);
      setProgress(25);

      const content = await readFileContent(doc.uri);
      
      setProgressText('正在解析内容...');
      setProgress(40);

      const parsed = parseDocument(content, doc.name);
      if (!parsed.chapters || parsed.chapters.length === 0) {
        throw new Error('未识别到有效章节内容');
      }

      await handleCreateWork(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
      setUploading(false);
    }
  };

  const handleCreateWork = async (parsed: ParsedFile) => {
    try {
      setProgressText(`正在创建作品: ${parsed.title}`);
      setProgress(50);

      const manuscriptId = await createManuscript({
        title: parsed.title,
        description: `从文件导入的作品（${parsed.chapters.length}章）`,
        genre: parsed.genre,
      });

      let firstChapterId: string | null = null;
      for (let i = 0; i < parsed.chapters.length; i++) {
        const chapter = parsed.chapters[i];
        setProgressText(`正在创建章节 ${i + 1}/${parsed.chapters.length}`);
        setProgress(50 + Math.floor((i / parsed.chapters.length) * 40));
        
        const chapterId = await createChapter(
          manuscriptId,
          chapter.title,
          chapter.content,
          i + 1
        );
        if (i === 0) {
          firstChapterId = chapterId;
        }
      }

      let sessionId = currentSessionId;
      if (!sessionId) {
        await createAndSwitchSession();
        const sid = useChatStore.getState().currentSessionId;
        sessionId = sid;
      }

      if (firstChapterId && sessionId) {
        setProgressText('正在设置引用...');
        setProgress(95);
        await addReference(sessionId, 'chapter', firstChapterId, { isPrimary: true });
      }

      setProgress(100);
      setProgressText('上传完成！');

      setTimeout(() => {
        if (manuscriptId && firstChapterId) {
          onUploadComplete(manuscriptId, firstChapterId);
        }
        onClose();
        setUploading(false);
        setProgress(0);
      }, 500);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建作品失败');
      setUploading(false);
    }
  };

  const handlePasteText = () => {
    Alert.alert('提示', '粘贴文本功能开发中，敬请期待');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          style={styles.bottomSheet}
          activeOpacity={1}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>上传作品</Text>
          <Text style={styles.subtitle}>从文件导入或粘贴文本</Text>

          {uploading ? (
            <View style={styles.progressContainer}>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${progress}%` }]} />
              </View>
              <Text style={styles.progressPercent}>{progress}%</Text>
              <Text style={styles.progressText}>{progressText}</Text>
            </View>
          ) : (
            <View style={styles.optionsContainer}>
              <TouchableOpacity
                style={styles.optionButton}
                onPress={handlePickFile}
                activeOpacity={0.7}
              >
                <Text style={styles.optionIcon}>📁</Text>
                <View style={styles.optionContent}>
                  <Text style={styles.optionTitle}>选择文件</Text>
                  <Text style={styles.optionDesc}>支持 .txt .md 格式</Text>
                </View>
                <Text style={styles.optionArrow}>›</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.optionButton, styles.optionDisabled]}
                onPress={handlePasteText}
                activeOpacity={0.7}
              >
                <Text style={styles.optionIcon}>📋</Text>
                <View style={styles.optionContent}>
                  <Text style={styles.optionTitle}>粘贴文本</Text>
                  <Text style={styles.optionDesc}>直接粘贴小说内容</Text>
                </View>
                <Text style={styles.optionTag}>开发中</Text>
              </TouchableOpacity>
            </View>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {!uploading && (
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>取消</Text>
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e5e7eb',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 20,
  },
  optionsContainer: {
    paddingHorizontal: 16,
    gap: 12,
  },
  optionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    gap: 12,
  },
  optionDisabled: {
    opacity: 0.5,
  },
  optionIcon: {
    fontSize: 28,
  },
  optionContent: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1f2937',
    marginBottom: 2,
  },
  optionDesc: {
    fontSize: 13,
    color: '#6b7280',
  },
  optionArrow: {
    fontSize: 24,
    color: '#9ca3af',
  },
  optionTag: {
    fontSize: 11,
    color: '#f59e0b',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  progressContainer: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: 'center',
  },
  progressBar: {
    width: '100%',
    height: 8,
    backgroundColor: '#e5e7eb',
    borderRadius: 4,
    marginBottom: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#6366f1',
    borderRadius: 4,
  },
  progressPercent: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 8,
  },
  progressText: {
    fontSize: 14,
    color: '#6b7280',
  },
  errorBox: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    backgroundColor: '#fef2f2',
    borderRadius: 8,
  },
  errorText: {
    fontSize: 13,
    color: '#dc2626',
    textAlign: 'center',
  },
  cancelBtn: {
    marginHorizontal: 16,
    marginTop: 20,
    paddingVertical: 14,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
});
