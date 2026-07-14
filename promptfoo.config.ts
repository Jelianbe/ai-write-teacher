import { PromptfooConfig } from 'promptfoo';

const config: PromptfooConfig = {
  prompts: [
    `你是月笙写作教练的诊断引擎。请分析以下文本，识别其中的写作症候。

参考症候：P003情绪标签化、P004信息倾泻症、P005视角漂移

输出格式：[YS_DIAGNOSIS] JSON格式，包含syndromes数组、suggested_actions数组、confidence字段。

文本：{{text}}`,
  ],
  providers: [
    {
      id: 'openai',
      config: {
        baseUrl: process.env.OPENAI_BASE_URL || 'https://api.deepseek.com',
        apiKey: process.env.OPENAI_API_KEY,
        model: 'deepseek-v4-flash',
      },
    },
  ],
  tests: [
    {
      vars: {
        text: '她很难过。她很孤独。她觉得很无助。她不知道自己该怎么办。她想要有人陪她。',
      },
      assertions: [
        'contains: P003',
        'contains: 情绪标签化',
        'jsonpath: $.syndromes[0].severity == "L2"',
      ],
    },
    {
      vars: {
        text: '天元大陆有四大帝国，东有天元帝国，西有云荒帝国，南有星落帝国，北有冰原帝国。四大帝国之间经常发生战争。',
      },
      assertions: [
        'contains: P004',
        'contains: 信息倾泻',
        'jsonpath: $.syndromes[0].severity == "L2"',
      ],
    },
    {
      vars: {
        text: '林远推开门，看到屋里坐着三个人。他不知道的是，最左边那个男人刚刚在口袋里攥紧了刀。林远觉得很紧张。那个男人心里想：今晚必须动手。',
      },
      assertions: [
        'contains: P005',
        'contains: 视角漂移',
        'jsonpath: $.syndromes[0].severity == "L2"',
      ],
    },
    {
      vars: {
        text: '她很难过。但这难过里有一点说不清的释然——就像在机场送走了一个不该送的人。',
      },
      assertions: [
        'not_contains: P003',
      ],
    },
    {
      vars: {
        text: '老铁匠把刀放在灯下看了看，说："这是百炼钢。三百年前天启立国的时候，开国那批刀匠打的。现在没人会了。"',
      },
      assertions: [
        'not_contains: P004',
      ],
    },
    {
      vars: {
        text: '林远看着窗外。雨还在下。',
      },
      assertions: [
        'not_contains: P005',
      ],
    },
    {
      vars: {
        text: '我很害怕。真的很害怕。',
      },
      assertions: [
        'not_contains: P003',
      ],
    },
    {
      vars: {
        text: '他曾在这里待过三年。那是他人生中最黑暗的时光。',
      },
      assertions: [
        'not_contains: P005',
      ],
    },
  ],
  outputPath: 'dev-docs/artifacts/test-results/diagnosis-regression.json',
};

export default config;
