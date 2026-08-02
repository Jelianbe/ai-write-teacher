/**
 * MarkdownRender 组件单元测试
 *
 * 覆盖：表格、列表、代码块、引用块、标题、行内样式、流式模式、空内容
 */
import { render, screen } from '@testing-library/react-native';
import '@testing-library/jest-native/extend-expect';
import { MarkdownRender } from '../MarkdownRender';

describe('MarkdownRender', () => {
  // ── 基础渲染 ──

  it('空内容不崩溃', () => {
    render(<MarkdownRender content="" />);
  });

  it('纯文本正常渲染', () => {
    render(<MarkdownRender content="这是一段普通文本" />);
    expect(screen.getByText('这是一段普通文本')).toBeOnTheScreen();
  });

  // ── 行内样式 ──

  it('加粗文本正确渲染', () => {
    render(<MarkdownRender content="这是**加粗**文本" />);
    expect(screen.getByText('加粗')).toBeOnTheScreen();
  });

  it('斜体文本正确渲染', () => {
    render(<MarkdownRender content="这是*斜体*文本" />);
    expect(screen.getByText('斜体')).toBeOnTheScreen();
  });

  it('行内代码正确渲染', () => {
    render(<MarkdownRender content="使用 `console.log` 输出" />);
    expect(screen.getByText('console.log')).toBeOnTheScreen();
  });

  it('删除线正确渲染', () => {
    render(<MarkdownRender content="这是~~删除线~~文本" />);
    expect(screen.getByText('删除线')).toBeOnTheScreen();
  });

  // ── 块级元素 ──

  it('标题正确渲染', () => {
    render(<MarkdownRender content="## 二级标题" />);
    expect(screen.getByText('二级标题')).toBeOnTheScreen();
  });

  it('无序列表正确渲染', () => {
    render(<MarkdownRender content={'- 项目一\n- 项目二\n- 项目三'} />);
    expect(screen.getByText('项目一')).toBeOnTheScreen();
    expect(screen.getByText('项目二')).toBeOnTheScreen();
    expect(screen.getByText('项目三')).toBeOnTheScreen();
  });

  it('有序列表正确渲染', () => {
    render(<MarkdownRender content={'1. 第一步\n2. 第二步\n3. 第三步'} />);
    expect(screen.getByText('第一步')).toBeOnTheScreen();
    expect(screen.getByText('第二步')).toBeOnTheScreen();
    expect(screen.getByText('第三步')).toBeOnTheScreen();
  });

  it('代码块正确渲染', () => {
    render(<MarkdownRender content={'```javascript\nconst x = 1;\n```'} />);
    expect(screen.getByText('const x = 1;')).toBeOnTheScreen();
  });

  it('引用块正确渲染', () => {
    render(<MarkdownRender content="> 这是一段引用" />);
    expect(screen.getByText('这是一段引用')).toBeOnTheScreen();
  });

  it('表格正确渲染', () => {
    const tableMd = '| 名称 | 类型 |\n|------|------|\n| P003 | 情绪标签化 |\n| P008 | 语言堆砌 |';
    render(<MarkdownRender content={tableMd} />);
    expect(screen.getByText('名称')).toBeOnTheScreen();
    expect(screen.getByText('类型')).toBeOnTheScreen();
    expect(screen.getByText('P003')).toBeOnTheScreen();
    expect(screen.getByText('情绪标签化')).toBeOnTheScreen();
    expect(screen.getByText('P008')).toBeOnTheScreen();
    expect(screen.getByText('语言堆砌')).toBeOnTheScreen();
  });

  // ── 混合内容 ──

  it('混合内容正确渲染（标题+列表+代码块）', () => {
    const mixed = [
      '## 修改建议',
      '',
      '1. 检查角色动机',
      '2. 优化对话节奏',
      '',
      '```text',
      '他说："你好。"',
      '```',
      '',
      '> 注意：保持角色一致性',
    ].join('\n');
    render(<MarkdownRender content={mixed} />);
    expect(screen.getByText('修改建议')).toBeOnTheScreen();
    expect(screen.getByText('检查角色动机')).toBeOnTheScreen();
    expect(screen.getByText('优化对话节奏')).toBeOnTheScreen();
    expect(screen.getByText('他说："你好。"')).toBeOnTheScreen();
    expect(screen.getByText('注意：保持角色一致性')).toBeOnTheScreen();
  });

  // ── 流式模式 ──

  it('流式模式下用纯文本渲染', () => {
    render(<MarkdownRender content="**加粗**文本" isStreaming={true} />);
    expect(screen.getByText('**加粗**文本')).toBeOnTheScreen();
  });

  // ── 边界情况 ──

  it('未闭合的加粗标记按普通文本渲染', () => {
    render(<MarkdownRender content="这是**未闭合的文本" />);
    expect(screen.getByText('这是**未闭合的文本')).toBeOnTheScreen();
  });

  it('只有空行的内容不崩溃', () => {
    render(<MarkdownRender content={'\n\n\n'} />);
  });

  it('水平分割线渲染', () => {
    render(<MarkdownRender content={'上半部分\n---\n下半部分'} />);
    expect(screen.getByText('上半部分')).toBeOnTheScreen();
    expect(screen.getByText('下半部分')).toBeOnTheScreen();
  });
});
