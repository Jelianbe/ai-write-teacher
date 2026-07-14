import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { ReferencedItem, RefType } from '@/types/db';
import { setPrimaryReference, removeReference } from '@/db/dao/reference-dao';

interface ReferenceBarProps {
  references: ReferencedItem[];
  sessionId: string;
  onPressPicker: () => void;
  onReferencesChanged: () => void;
}

export function ReferenceBar({ references, sessionId, onPressPicker, onReferencesChanged }: ReferenceBarProps) {
  const [expanded, setExpanded] = useState(false);

  const primaryRef = references.find(r => r.is_primary === 1) || null;
  const otherRefs = references.filter(r => r.is_primary !== 1);

  const handleSetPrimary = async (refType: RefType, refId: string) => {
    await setPrimaryReference(sessionId, refType, refId);
    onReferencesChanged();
  };

  const handleRemove = async (refType: RefType, refId: string) => {
    await removeReference(sessionId, refType, refId);
    onReferencesChanged();
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.mainRow}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}
      >
        <Text style={styles.icon}>📚</Text>
        {primaryRef ? (
          <View style={styles.mainInfo}>
            <Text style={styles.mainLabel} numberOfLines={1}>
              {primaryRef.ref_type === 'chapter' ? '章节' : '作品'}（主引用）
            </Text>
            <Text style={styles.mainTitle} numberOfLines={1}>
              {primaryRef.title || '未命名'}
            </Text>
          </View>
        ) : (
          <Text style={styles.placeholder}>点击添加作品或章节引用</Text>
        )}
        {otherRefs.length > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>+{otherRefs.length}</Text>
          </View>
        )}
        <Text style={styles.arrow}>{expanded ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.expandedSection}>
          {references.map((ref) => (
            <View key={`${ref.ref_type}-${ref.ref_id}`} style={styles.refRow}>
              <TouchableOpacity
                style={styles.refInfo}
                onPress={() => handleSetPrimary(ref.ref_type, ref.ref_id)}
                activeOpacity={0.7}
              >
                <Text style={styles.refTypeTag}>
                  {ref.ref_type === 'chapter' ? '章节' : '作品'}
                </Text>
                <Text style={styles.refTitle} numberOfLines={1}>
                  {ref.title}
                </Text>
                {ref.is_primary === 1 && (
                  <Text style={styles.primaryBadge}>主引用</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleRemove(ref.ref_type, ref.ref_id)}
                style={styles.removeBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.removeText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity
            style={styles.addRefBtn}
            onPress={onPressPicker}
            activeOpacity={0.7}
          >
            <Text style={styles.addRefText}>+ 添加引用</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  icon: {
    fontSize: 18,
  },
  mainInfo: {
    flex: 1,
  },
  mainLabel: {
    fontSize: 11,
    color: '#6366f1',
    fontWeight: '500',
    marginBottom: 1,
  },
  mainTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1f2937',
  },
  placeholder: {
    flex: 1,
    fontSize: 14,
    color: '#9ca3af',
  },
  badge: {
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 12,
    color: '#6366f1',
    fontWeight: '500',
  },
  arrow: {
    fontSize: 12,
    color: '#9ca3af',
  },
  expandedSection: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#fafafa',
    gap: 8,
  },
  refRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  refTypeTag: {
    fontSize: 11,
    color: '#6b7280',
    backgroundColor: '#e5e7eb',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  refTitle: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
  },
  primaryBadge: {
    fontSize: 10,
    color: '#6366f1',
    backgroundColor: '#eef2ff',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
    fontWeight: '500',
  },
  removeBtn: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeText: {
    fontSize: 14,
    color: '#9ca3af',
  },
  addRefBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderStyle: 'dashed',
  },
  addRefText: {
    fontSize: 13,
    color: '#6366f1',
    fontWeight: '500',
  },
});
