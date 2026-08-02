import { memo, useMemo, useState, useCallback } from 'react';
import {
  Text,
  View,
  StyleSheet,
  ScrollView,
  LayoutChangeEvent,
} from 'react-native';
import { spacing, typography, useThemeColors, type ThemeColors } from '@/config/theme';

// ── 类型定义 ──

interface MarkdownProps {
  content: string;
  isStreaming?: boolean;
}

type InlineNode =
  | { type: 'text'; content: string }
  | { type: 'bold'; content: InlineNode[] }
  | { type: 'italic'; content: InlineNode[] }
  | { type: 'strikethrough'; content: InlineNode[] }
  | { type: 'code'; content: string }
  | { type: 'link'; href: string; content: InlineNode[] };

type BlockNode =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; content: InlineNode[] }
  | { type: 'paragraph'; content: InlineNode[] }
  | { type: 'code_block'; language?: string; content: string }
  | { type: 'blockquote'; content: BlockNode[] }
  | { type: 'bullet_list'; items: BlockNode[][] }
  | { type: 'ordered_list'; items: BlockNode[][] }
  | { type: 'table'; headers: InlineNode[][]; rows: InlineNode[][][] }
  | { type: 'hr' };

// ── 行内解析 ──

/** 解析行内 Markdown 为节点树 */
function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let pos = 0;
  let textBuffer = '';

  const flushText = () => {
    if (textBuffer) {
      nodes.push({ type: 'text', content: textBuffer });
      textBuffer = '';
    }
  };

  while (pos < text.length) {
    // 行内代码 `code`
    if (text[pos] === '`') {
      const end = text.indexOf('`', pos + 1);
      if (end !== -1) {
        flushText();
        nodes.push({ type: 'code', content: text.slice(pos + 1, end) });
        pos = end + 1;
        continue;
      }
    }

    // 加粗 **text**
    if (text[pos] === '*' && text[pos + 1] === '*') {
      const end = text.indexOf('**', pos + 2);
      if (end !== -1) {
        flushText();
        const inner = text.slice(pos + 2, end);
        nodes.push({ type: 'bold', content: parseInline(inner) });
        pos = end + 2;
        continue;
      }
    }

    // 删除线 ~~text~~
    if (text[pos] === '~' && text[pos + 1] === '~') {
      const end = text.indexOf('~~', pos + 2);
      if (end !== -1) {
        flushText();
        const inner = text.slice(pos + 2, end);
        nodes.push({ type: 'strikethrough', content: parseInline(inner) });
        pos = end + 2;
        continue;
      }
    }

    // 斜体 *text*（不与加粗冲突，因为加粗已处理）
    if (text[pos] === '*' && text[pos + 1] !== '*') {
      const end = text.indexOf('*', pos + 1);
      if (end !== -1 && end > pos + 1) {
        flushText();
        const inner = text.slice(pos + 1, end);
        nodes.push({ type: 'italic', content: parseInline(inner) });
        pos = end + 1;
        continue;
      }
    }

    // 链接 [text](url)
    if (text[pos] === '[') {
      const closeBracket = text.indexOf(']', pos + 1);
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          flushText();
          const linkText = text.slice(pos + 1, closeBracket);
          const href = text.slice(closeBracket + 2, closeParen);
          nodes.push({ type: 'link', href, content: parseInline(linkText) });
          pos = closeParen + 1;
          continue;
        }
      }
    }

    textBuffer += text[pos];
    pos++;
  }

  flushText();
  return nodes;
}

// ── 块级解析 ──

/** 解析块级 Markdown 为块节点数组 */
function parseBlocks(text: string): BlockNode[] {
  const lines = text.split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 空行跳过
    if (line.trim() === '') {
      i++;
      continue;
    }

    // 代码块 ```
    if (line.trimStart().startsWith('```')) {
      const lang = line.trim().slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // 跳过结束的 ```
      blocks.push({ type: 'code_block', language: lang, content: codeLines.join('\n') });
      continue;
    }

    // 水平分割线
    if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // 标题
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({ type: 'heading', level, content: parseInline(headingMatch[2]) });
      i++;
      continue;
    }

    // 引用块 >
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', content: parseBlocks(quoteLines.join('\n')) });
      continue;
    }

    // 表格 | col1 | col2 |
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]+\s*$/.test(lines[i + 1])) {
      const parseTableRow = (row: string): InlineNode[][] => {
        let trimmed = row.trim();
        if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
        if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
        return trimmed.split('|').map(cell => parseInline(cell.trim()));
      };
      const headers = parseTableRow(line);
      i += 2; // 跳过表头和分隔行
      const rows: InlineNode[][][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // 无序列表 - * +
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: BlockNode[][] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*[-*+]\s+/, '');
        i++;
        items.push(parseBlocks(itemText));
      }
      blocks.push({ type: 'bullet_list', items });
      continue;
    }

    // 有序列表 1.
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: BlockNode[][] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
        i++;
        items.push(parseBlocks(itemText));
      }
      blocks.push({ type: 'ordered_list', items });
      continue;
    }

    // 普通段落（连续非空非特殊行）
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trimStart().startsWith('```') &&
      !lines[i].trimStart().startsWith('>') &&
      !/^#{1,6}\s/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^---+\s*$/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', content: parseInline(paraLines.join(' ')) });
    }
  }

  return blocks;
}

// ── 行内渲染 ──

function renderInlineNodes(nodes: InlineNode[], colors: ThemeColors, styles: ReturnType<typeof getStyles>): React.ReactNode[] {
  return nodes.map((node, idx) => {
    switch (node.type) {
      case 'text':
        return <Text key={idx} style={styles.inlineText}>{node.content}</Text>;
      case 'bold':
        return <Text key={idx} style={styles.bold}>{renderInlineNodes(node.content, colors, styles)}</Text>;
      case 'italic':
        return <Text key={idx} style={styles.italic}>{renderInlineNodes(node.content, colors, styles)}</Text>;
      case 'strikethrough':
        return <Text key={idx} style={styles.strikethrough}>{renderInlineNodes(node.content, colors, styles)}</Text>;
      case 'code':
        return <Text key={idx} style={styles.inlineCode}>{node.content}</Text>;
      case 'link':
        return (
          <Text key={idx} style={styles.link} onPress={() => { /* TODO: 链接打开 */ }}>
            {renderInlineNodes(node.content, colors, styles)}
          </Text>
        );
      default:
        return null;
    }
  });
}

// ── 表格渲染 ──

function TableBlock({ block, colors, styles }: { block: Extract<BlockNode, { type: 'table' }>; colors: ThemeColors; styles: ReturnType<typeof getStyles> }) {
  const colCount = block.headers.length;
  const [maxWidths, setMaxWidths] = useState<number[]>(new Array(colCount).fill(0));

  const onCellLayout = useCallback((colIdx: number, e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    setMaxWidths(prev => {
      const next = [...prev];
      if (width > next[colIdx]) next[colIdx] = width;
      return next;
    });
  }, []);

  const cellMinWidth = 60;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScroll}>
      <View style={styles.tableContainer}>
        {/* 表头 */}
        <View style={styles.tableHeaderRow}>
          {block.headers.map((header, colIdx) => (
            <View
              key={colIdx}
              style={[styles.tableHeaderCell, { minWidth: Math.max(maxWidths[colIdx], cellMinWidth) }]}
              onLayout={(e) => onCellLayout(colIdx, e)}
            >
              <Text style={styles.tableHeaderText}>
                {renderInlineNodes(header, colors, styles)}
              </Text>
            </View>
          ))}
        </View>
        {/* 数据行 */}
        {block.rows.map((row, rowIdx) => (
          <View key={rowIdx} style={[styles.tableRow, rowIdx % 2 === 1 && styles.tableRowAlt]}>
            {row.map((cell, colIdx) => (
              <View
                key={colIdx}
                style={[styles.tableCell, { minWidth: Math.max(maxWidths[colIdx], cellMinWidth) }]}
                onLayout={(e) => onCellLayout(colIdx, e)}
              >
                <Text style={styles.tableCellText}>
                  {renderInlineNodes(cell, colors, styles)}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// ── 代码块渲染 ──

function CodeBlock({ block, styles }: { block: Extract<BlockNode, { type: 'code_block' }>; styles: ReturnType<typeof getStyles> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.codeBlockScroll}>
      <View style={styles.codeBlockContainer}>
        {block.language && (
          <Text style={styles.codeLanguage}>{block.language}</Text>
        )}
        <Text style={styles.codeBlockText}>{block.content}</Text>
      </View>
    </ScrollView>
  );
}

// ── 块级渲染 ──

function renderBlocks(blocks: BlockNode[], colors: ThemeColors, styles: ReturnType<typeof getStyles>): React.ReactNode[] {
  return blocks.map((block, idx) => {
    switch (block.type) {
      case 'heading': {
        const headingStyle = [
          styles.heading,
          block.level <= 2 && styles.headingLarge,
          block.level === 3 && styles.headingMedium,
          block.level >= 4 && styles.headingSmall,
        ];
        return (
          <Text key={idx} style={headingStyle}>
            {renderInlineNodes(block.content, colors, styles)}
          </Text>
        );
      }

      case 'paragraph':
        return (
          <Text key={idx} style={styles.paragraph}>
            {renderInlineNodes(block.content, colors, styles)}
          </Text>
        );

      case 'code_block':
        return <CodeBlock key={idx} block={block} styles={styles} />;

      case 'blockquote':
        return (
          <View key={idx} style={styles.blockquote}>
            {renderBlocks(block.content, colors, styles)}
          </View>
        );

      case 'bullet_list':
        return (
          <View key={idx} style={styles.listContainer}>
            {block.items.map((item, itemIdx) => (
              <View key={itemIdx} style={styles.listItem}>
                <Text style={styles.bulletMarker}>•</Text>
                <View style={styles.listItemContent}>
                  {renderBlocks(item, colors, styles)}
                </View>
              </View>
            ))}
          </View>
        );

      case 'ordered_list':
        return (
          <View key={idx} style={styles.listContainer}>
            {block.items.map((item, itemIdx) => (
              <View key={itemIdx} style={styles.listItem}>
                <Text style={styles.orderedMarker}>{itemIdx + 1}.</Text>
                <View style={styles.listItemContent}>
                  {renderBlocks(item, colors, styles)}
                </View>
              </View>
            ))}
          </View>
        );

      case 'table':
        return <TableBlock key={idx} block={block} colors={colors} styles={styles} />;

      case 'hr':
        return <View key={idx} style={styles.hr} />;

      default:
        return null;
    }
  });
}

// ── 主组件 ──

function MarkdownRenderImpl({ content, isStreaming }: MarkdownProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  // 流式消息时用纯文本渲染，避免频繁解析导致卡顿
  if (isStreaming) {
    return <Text style={styles.streamingText}>{content}</Text>;
  }

  const blocks = useMemo(() => parseBlocks(content), [content]);

  if (blocks.length === 0) {
    return <Text style={styles.streamingText}>{content}</Text>;
  }

  return (
    <View style={styles.container}>
      {renderBlocks(blocks, colors, styles)}
    </View>
  );
}

export const MarkdownRender = memo(MarkdownRenderImpl);

// ── 样式 ──

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flexShrink: 1,
    },

    // ── 行内样式 ──
    inlineText: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textPrimary,
    },
    bold: {
      fontWeight: '700' as const,
    },
    italic: {
      fontStyle: 'italic' as const,
    },
    strikethrough: {
      textDecorationLine: 'line-through' as const,
    },
    inlineCode: {
      fontFamily: 'monospace',
      fontSize: typography.sm.fontSize,
      backgroundColor: colors.bgSubtle,
      color: colors.brand,
      paddingHorizontal: spacing.xs,
      paddingVertical: 1,
      borderRadius: 3,
    },
    link: {
      color: colors.brand,
      textDecorationLine: 'underline' as const,
    },

    // ── 段落 ──
    paragraph: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textPrimary,
      marginVertical: spacing.xs,
    },

    // ── 标题 ──
    heading: {
      fontWeight: '700' as const,
      color: colors.textPrimary,
      marginVertical: spacing.md,
    },
    headingLarge: {
      fontSize: typography.lg.fontSize,
      lineHeight: typography.lg.lineHeight,
    },
    headingMedium: {
      fontSize: typography.base2.fontSize,
      lineHeight: typography.base2.lineHeight,
    },
    headingSmall: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
    },

    // ── 代码块 ──
    codeBlockScroll: {
      marginVertical: spacing.md,
      borderRadius: 6,
      backgroundColor: colors.bgSubtle,
    },
    codeBlockContainer: {
      padding: spacing.base,
    },
    codeLanguage: {
      fontSize: typography.xs.fontSize,
      color: colors.textTertiary,
      marginBottom: spacing.xs,
      fontFamily: 'monospace',
    },
    codeBlockText: {
      fontFamily: 'monospace',
      fontSize: typography.sm.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textPrimary,
    },

    // ── 引用块 ──
    blockquote: {
      borderLeftWidth: 3,
      borderLeftColor: colors.brand,
      paddingLeft: spacing.base,
      paddingVertical: spacing.xs,
      marginVertical: spacing.md,
      backgroundColor: colors.bgSubtle,
      borderRadius: 4,
    },

    // ── 列表 ──
    listContainer: {
      marginVertical: spacing.sm,
      gap: spacing.xs,
    },
    listItem: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    bulletMarker: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textSecondary,
      flexShrink: 0,
    },
    orderedMarker: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textSecondary,
      fontWeight: '500' as const,
      flexShrink: 0,
      minWidth: 20,
    },
    listItemContent: {
      flex: 1,
    },

    // ── 表格 ──
    tableScroll: {
      marginVertical: spacing.md,
    },
    tableContainer: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 4,
      overflow: 'hidden' as const,
    },
    tableHeaderRow: {
      flexDirection: 'row' as const,
      backgroundColor: colors.bgSubtle,
    },
    tableHeaderCell: {
      padding: spacing.sm + spacing.xs,
      borderRightWidth: 1,
      borderRightColor: colors.border,
    },
    tableHeaderText: {
      fontSize: typography.sm.fontSize,
      lineHeight: typography.base.lineHeight,
      fontWeight: '600' as const,
      color: colors.textPrimary,
    },
    tableRow: {
      flexDirection: 'row' as const,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    tableRowAlt: {
      backgroundColor: colors.bgSubtle,
    },
    tableCell: {
      padding: spacing.sm + spacing.xs,
      borderRightWidth: 1,
      borderRightColor: colors.border,
    },
    tableCellText: {
      fontSize: typography.sm.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textPrimary,
    },

    // ── 分割线 ──
    hr: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.base,
    },

    // ── 流式文本（未渲染 Markdown 时）──
    streamingText: {
      fontSize: typography.base.fontSize,
      lineHeight: typography.base.lineHeight,
      color: colors.textPrimary,
    },
  });
}
