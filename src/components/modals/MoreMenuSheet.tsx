import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, spacing, radius, typography } from '@/config/theme';

interface MoreMenuSheetProps {
  visible: boolean;
  onClose: () => void;
  manuscriptId: string;
  manuscriptTitle: string;
  onDelete: () => void;
}

export function MoreMenuSheet({
  visible,
  onClose,
  manuscriptId,
  manuscriptTitle,
  onDelete,
}: MoreMenuSheetProps) {
  const router = useRouter();

  const handleSettings = () => {
    onClose();
    router.push({
      pathname: '/project-settings',
      params: { manuscriptId, title: manuscriptTitle },
    });
  };

  const handleDelete = () => {
    onClose();
    onDelete();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={styles.sheet}>
          {/* Handle bar */}
          <View style={styles.handleBar} />

          {/* Menu items */}
          <TouchableOpacity style={styles.menuItem} onPress={() => { onClose(); }}>
            <Text style={styles.menuIcon}>📤</Text>
            <Text style={styles.menuText}>导出项目</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={() => { onClose(); }}>
            <Text style={styles.menuIcon}>🔗</Text>
            <Text style={styles.menuText}>分享</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={handleSettings}>
            <Text style={styles.menuIcon}>⚙️</Text>
            <Text style={styles.menuText}>项目设置</Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity style={styles.menuItem} onPress={handleDelete}>
            <Text style={[styles.menuIcon, styles.dangerIcon]}>🗑️</Text>
            <Text style={styles.dangerText}>删除项目</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>取消</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bgApp,
    borderTopLeftRadius: radius.xl2,
    borderTopRightRadius: radius.xl2,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.bgMuted,
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: radius.base,
    gap: spacing.base,
  },
  menuIcon: {
    fontSize: 20,
  },
  menuText: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  dangerIcon: {
    opacity: 0.7,
  },
  dangerText: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.danger,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.sm,
  },
  cancelBtn: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radius.xl,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  cancelText: {
    fontSize: typography.base.fontSize,
    fontWeight: '500',
    color: colors.textSecondary,
  },
});
