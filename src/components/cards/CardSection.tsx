import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';
import { sectionHeaderStyles, headerActionsStyles } from '@/components/shared/styles';
import { EmptyState } from '@/components/shared/EmptyState';
import { CardListItem } from './CardListItem';
import { TemplatePickerSheet } from './TemplatePickerSheet';
import { CardEditor } from './CardEditor';
import { CustomTemplateEditor } from './CustomTemplateEditor';
import { listCardsByBook, getCard, createCard, updateCard, deleteCard } from '@/db/dao/character-card-dao';
import type { CharacterCard } from '@/types/db';

type ViewMode = 'list' | 'editor' | 'customTemplate';

interface CardSectionProps {
  manuscriptId: string;
  manuscriptTitle: string;
}

export function CardSection({ manuscriptId, manuscriptTitle }: CardSectionProps) {
  const router = useRouter();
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
    try {
      const data = await listCardsByBook(manuscriptId);
      setCards(data);
    } catch {
      setCards([]);
    }
  }, [manuscriptId]);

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
    } catch {
      // 错误在 CardEditor 内部已 Alert，这里仅兜底
      setView('list');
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
          } catch {
            // 静默处理
          }
        },
      },
    ]);
  };

  if (view === 'editor') {
    return (
      <CardEditor
        bookId={manuscriptId}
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
      {/* Section Header */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>创作卡片</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="添加卡片"
            accessibilityHint="创建新的角色、世界观等卡片"
            style={styles.actionBtn}
            onPress={handleAdd}
            activeOpacity={0.7}
          >
            <Ionicons name="add-outline" size={iconSize.md} color={colors.brand} />
            <Text style={styles.actionBtnText}>添加</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="查看全部卡片"
            accessibilityHint="跳转到卡片管理页面"
            style={styles.actionBtn}
            onPress={() => router.push({ pathname: '/card-list', params: { bookId: manuscriptId, title: manuscriptTitle } })}
            activeOpacity={0.7}
          >
            <Text style={styles.actionBtnText}>查看全部</Text>
            <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.brand} />
          </TouchableOpacity>
        </View>
      </View>

      {cards.length === 0 ? (
        <EmptyState
          icon="🃏"
          title="还没有创作卡片"
          description="为作品创建角色、世界观、势力或地点卡片，方便后续创作与 AI 上下文注入"
          ctaText="创建第一张卡片"
          onCtaPress={handleAdd}
        />
      ) : (
        <View style={styles.list}>
          {cards.slice(0, 6).map((card) => (
            <CardListItem
              key={card.id}
              card={card}
              onPress={() => handleEdit(card)}
              onLongPress={() => handleDelete(card)}
            />
          ))}
          {cards.length > 6 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="查看更多卡片"
              accessibilityHint="跳转到卡片管理页面查看全部"
              style={styles.moreBtn}
              onPress={() => router.push({ pathname: '/card-list', params: { bookId: manuscriptId, title: manuscriptTitle } })}
              activeOpacity={0.7}
            >
              <Text style={styles.moreText}>还有 {cards.length - 6} 张卡片 ›</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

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
    ...sectionHeaderStyles(colors),
    ...headerActionsStyles(),
    container: {
      minHeight: 300,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      backgroundColor: colors.brandSoft,
      borderRadius: radius.md,
      gap: spacing.xs,
    },
    actionBtnText: {
      fontSize: typography.md.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
    list: {
      marginTop: spacing.base,
    },
    moreBtn: {
      paddingVertical: spacing.base,
      alignItems: 'center',
    },
    moreText: {
      fontSize: typography.base.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
  });
}
