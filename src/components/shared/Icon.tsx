import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '@/config/theme';

/** 统一图标映射：emoji → Ionicons 名称
 *  T-112: 逐步替换全局 emoji 为矢量图标
 */
const ICON_MAP: Record<string, keyof typeof Ionicons.glyphMap> = {
  // 通用
  '👋': 'hand-left',
  '✨': 'sparkles',
  '🚀': 'rocket',
  '💬': 'chatbubble',
  '🔍': 'search',
  '📥': 'download',
  '💾': 'save',
  '⚠': 'warning',
  '⚠️': 'warning',
  '✓': 'checkmark',
  '✗': 'close',
  '✕': 'close',
  '←': 'arrow-back',
  '→': 'arrow-forward',
  '➡️': 'arrow-forward',
  '▾': 'chevron-down',
  '↑': 'arrow-up',
  '↓': 'arrow-down',
  '⬆️': 'arrow-up',
  '⬇️': 'arrow-down',
  '↩': 'arrow-undo',
  '↪': 'arrow-redo',
  // 诊断
  '📊': 'bar-chart',
  '📈': 'trending-up',
  '📉': 'trending-down',
  '🎯': 'ribbon',
  // 文件/书籍
  '📁': 'folder',
  '📂': 'folder-open',
  '📖': 'book',
  '📚': 'library',
  '📄': 'document',
  '📋': 'clipboard',
  '🖼️': 'image',
  '🔖': 'bookmark',
  '📌': 'pin',
  '📎': 'attach',
  '📤': 'share',
  '🔗': 'link',
  '➕': 'add',
  '➖': 'remove',
  // 章节/编辑
  '📝': 'create',
  '✍️': 'pencil',
  '🗑️': 'trash',
  '⚙️': 'cog',
  '👤': 'person',
  '🚪': 'log-out',
  // 状态/反馈
  '✅': 'checkmark-circle',
  '❌': 'close-circle',
  '💪': 'barbell',
  '📭': 'file-tray',
  '🗂': 'file-tray-stacked',
  // 庆祝
  '🎉': 'happy',
};

interface IconProps {
  name: string;
  size?: number;
  color?: string;
}

/** 统一图标组件：支持 emoji 自动映射或直接使用 Ionicons 名称 */
export function Icon({ name, size = 20, color }: IconProps) {
  const { colors: themeColors } = useThemeColors();
  const finalColor = color ?? themeColors.textPrimary;
  const ionName = ICON_MAP[name] ?? (name as keyof typeof Ionicons.glyphMap);
  return <Ionicons name={ionName} size={size} color={finalColor} />;
}

/** 判断某个字符是否为已映射的 emoji */
export function isMappedEmoji(char: string): boolean {
  return char in ICON_MAP;
}