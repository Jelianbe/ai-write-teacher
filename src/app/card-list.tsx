import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { spacing, useThemeColors, type ThemeColors } from '@/config/theme';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { CardListItem } from '@/components/cards/CardListItem';
import { CardEditor } from '@/components/cards/CardEditor';
import { TemplatePickerSheet } from '@/components/cards/TemplatePickerSheet';
import { CustomTemplateEditor } from '@/components/cards/CustomTemplateEditor';
import {
  listCardsByBook,
  getCard,
  createCard,
  updateCard,
  deleteCard,
} from '@/db/dao/character-card-dao';
import type { CharacterCard } from '@/types/db';

type ViewMode = 'list' | 'editor' | 'customTemplate';

export default function CardListPage() {
  const router = useRouter();
  const { bookId } = useLocalSearchParams<{ bookId: string; title: string }>();
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const [cards, setCards] = useState<CharacterCard[]>([]);
  const [view, setView] = useState<ViewMode>('list');
  const [editingCard, setEditingCard] = useState<CharacterCard | null>(null);
  const [editingFields, setEditingFields] = useState<Record<string, string>>({});
  const [editingTemplateId, setEditingTemplateId] = useState<string>('character');
  const [showPicker, setShowPicker] = useState(false);
  const [, setCustomTemplateDef] = useState<{
    label: string;
    description: string;
    fields: { key: string; label: string; placeholder: string }[];
  } | null>(null);

  const loadCards = useCallback(async () => {
    if (!bookId) return;
    try {
      const data = await listCardsByBook(bookId);
      setCards(data);
    } catch {
      setCards([]);
    }
  }, [bookId]);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const handleAdd = () => {
    setShowPicker(true);
  };

  const handleSelectTemplate = (templateId: string) => {
    setEditingCard(null);
    setEditingFields({});
    setEditingTemplateId(templateId);
    setView('editor');
  };

  const handleCustomTemplate = () => {
    setCustomTemplateDef(null);
    setView('customTemplate');
  };

  const handleCustomTemplateSave = (def: { label: string; description: string; fields: { key: string; label: string; placeholder: string }[] }) => {
    setCustomTemplateDef(def);
    setEditingCard(null);
    setEditingFields({});
    setEditingTemplateId('custom');
    setView('editor');
  };

  const handleEdit = async (card: CharacterCard) => {
    const full = await getCard(card.id);
    if (!full) return;
    setEditingCard(card);
    setEditingFields(full.fields);
    setEditingTemplateId(card.template_id);
    setView('editor');
  };

  const handleSave = async (input: {
    bookId: string;
    templateId: string;
    name: string;
    fields: Record<string, string>;
    sortOrder?: number;
  }) => {
    if (!bookId) return;
    try {
      if (editingCard) {
        await updateCard(editingCard.id, {
          name: input.name,
          fields: input.fields,
          sortOrder: input.sortOrder,
        });
      } else {
        await createCard({
          bookId: input.bookId,
          templateId: input.templateId,
          name: input.name,
          fields: input.fields,
          sortOrder: input.sortOrder ?? 0,
        });
      }
      await loadCards();
      setView('list');
      setEditingCard(null);
      setEditingFields({});
    } catch (e) {
      Alert.alert('保存失败', e instanceof Error ? e.message : '请稍后重试');
    }
  };

  const handleDelete = (card: CharacterCard) => {
    Alert.alert('确认删除', `删除「${card.name || '未命名卡片'}」？此操作不可恢复。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCard(card.id);
            await loadCards();
          } catch (e) {
            Alert.alert('删除失败', e instanceof Error ? e.message : '请稍后重试');
          }
        },
      },
    ]);
  };

  const buildFieldSummary = (_card: CharacterCard): string => {
    // 简单摘要：优先取 age / personality / core_difference 等核心字段
    // 这里不查库，仅用卡片元数据；更丰富的摘要可在后续迭代中加入
    return '';
  };

  if (!bookId) {
    return (
      <View style={styles.container}>
        <PageHeader title="卡片管理" showBack onBack={() => router.back()} />
        <EmptyState icon="🃏" title="缺少作品 ID" description="无法识别当前作品" />
      </View>
    );
  }

  if (view === 'editor') {
    return (
      <CardEditor
        bookId={bookId}
        card={editingCard}
        initialFields={editingFields}
        templateId={editingTemplateId}
        onSave={handleSave}
        onCancel={() => {
          setView('list');
          setEditingCard(null);
          setEditingFields({});
        }}
      />
    );
  }

  if (view === 'customTemplate') {
    return (
      <CustomTemplateEditor
        onSave={handleCustomTemplateSave}
        onCancel={() => setView('list')}
      />
    );
  }

  return (
    <View style={styles.container}>
      <PageHeader
        title="卡片管理"
        showBack
        onBack={() => router.back()}
        rightAction={{ label: '新建', onPress: handleAdd }}
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        {cards.length === 0 ? (
          <EmptyState
            icon="🃏"
            title="暂无卡片"
            description="为作品创建角色、世界观、势力或地点卡片，方便后续创作与 AI 上下文注入"
          />
        ) : (
          <View style={styles.list}>
            {cards.map((card) => (
              <CardListItem
                key={card.id}
                card={card}
                fieldSummary={buildFieldSummary(card)}
                onPress={() => handleEdit(card)}
                onLongPress={() => handleDelete(card)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <TemplatePickerSheet
        visible={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={handleSelectTemplate}
        onCustom={handleCustomTemplate}
      />
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgApp,
    },
    scroll: {
      padding: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    list: {
      marginTop: spacing.base,
    },
  });
}
