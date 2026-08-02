import { useMemo } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';
import { showToast } from '@/store/toast-store';

interface MoreMenuSheetProps {
  visible: boolean;
  onClose: () => void;
  manuscriptId: string;
  manuscriptTitle: string;
  onDelete: () => void;
}

/** 更多菜单未开发功能文案 */
const MENU_TEXT = {
  exportWip: '导出功能开发中，敬请期待',
  shareWip: '分享功能开发中，敬请期待',
  wipTag: '开发中',
} as const;

export function MoreMenuSheet({
  visible,
  onClose,
  manuscriptId,
  manuscriptTitle,
  onDelete,
}: MoreMenuSheetProps) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => getStyles(colors), [colors]);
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

  const handleWip = (msg: string) => {
    showToast(msg, 'info');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity accessibilityRole="button"
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={[styles.sheet, { paddingBottom: Math.max(spacing.xxl, insets.bottom) }]}>
          {/* Handle bar */}
          <View style={styles.handleBar} />

          {/* Menu items */}
          <TouchableOpacity accessibilityRole="button"
            style={styles.menuItem}
            onPress={() => handleWip(MENU_TEXT.exportWip)}
            activeOpacity={0.5}
            hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
          >
            <View style={[styles.menuIcon, styles.wipIcon]}>
              <Icon name="share" size={20} color={colors.textDisabled} />
            </View>
            <Text style={[styles.menuText, styles.wipText]}>导出项目</Text>
            <View style={styles.wipTag}>
              <Text style={styles.wipTagText}>{MENU_TEXT.wipTag}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={styles.menuItem}
            onPress={() => handleWip(MENU_TEXT.shareWip)}
            activeOpacity={0.5}
            hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
          >
            <View style={[styles.menuIcon, styles.wipIcon]}>
              <Icon name="link" size={20} color={colors.textDisabled} />
            </View>
            <Text style={[styles.menuText, styles.wipText]}>分享</Text>
            <View style={styles.wipTag}>
              <Text style={styles.wipTagText}>{MENU_TEXT.wipTag}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" style={styles.menuItem} onPress={handleSettings} hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}>
            <View style={styles.menuIcon}>
              <Icon name="cog" size={20} color={colors.textPrimary} />
            </View>
            <Text style={styles.menuText}>项目设置</Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity accessibilityRole="button" style={styles.menuItem} onPress={handleDelete} hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}>
            <View style={[styles.menuIcon, styles.dangerIcon]}>
              <Icon name="trash" size={20} color={colors.danger} />
            </View>
            <Text style={styles.dangerText}>删除项目</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>取消</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlayMedium,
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
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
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
  wipIcon: {
    opacity: 0.45,
  },
  wipText: {
    color: colors.textDisabled,
  },
  wipTag: {
    marginLeft: 'auto',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.bgMuted,
  },
  wipTagText: {
    fontSize: typography.sm.fontSize,
    color: colors.textTertiary,
    fontWeight: '500',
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
}
