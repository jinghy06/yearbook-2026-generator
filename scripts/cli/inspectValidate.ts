import { existsSync, readFileSync, statSync } from 'node:fs';
import { STORY_SCENE_KEYS, type StorySceneKey, type YearbookData } from '../../src/types/yearbook';
import { isSafeStoryPhotoSrc, validateYearbookData } from '../../src/lib/import';
import { buildStoryScenes, STORY_SCENE_SPECS } from '../../src/lib/story';
import type { WorkspacePaths } from './workspace';

const SCENE_QUESTIONS: Record<StorySceneKey, { missingLabel: string; question: string }> = {
  cover: { missingLabel: '年度基础记录（账单、Git、Agent 或记忆任一信号）', question: '今年最想从哪一类记录开始整理：账单、Git、Agent 日志，还是手动记忆？' },
  beginning: { missingLabel: '年内“第一次”证据（首笔非刚需消费 / 第一条人类 prompt / 首个非 Bot commit）', question: '你还记得今年第一件印象深刻的小事发生在哪天、做了什么吗？' },
  ritual: { missingLabel: '可识别的重复消费品类记录', question: '今年有没有一件经常重复的小事（如咖啡、早餐、通勤），大概从什么时候开始？' },
  night: { missingLabel: '年内夜间（22:00–06:00）真实动作记录', question: '有没有记得特别晚还在处理某件事的具体日期或大致月份？（只记事实，不推断睡眠）' },
  'ordinary-day': { missingLabel: '同时具备两类以上信号的日常生活日记录', question: '挑一个普通工作日或周末，那天除了花钱/敲代码/和 Agent 说话还做了什么？' },
  footprint: { missingLabel: '明确的 Transaction.city 或 MonthlyMemory.city 城市字段', question: '今年去过的城市有哪些？没有 city 字段时我不会根据商户名猜城市，你愿意补录哪几座？' },
  objects: { missingLabel: 'durableItems 物件事件或本人 reviewVerdict 四选判词', question: '今年有没有买、修、退或转手过什么物件？回头看你会给它哪个判词？' },
  delegation: { missingLabel: '人类 Agent prompt 轮次或 permission_decision 记录', question: '今年交给 Agent 做过印象最深的一件事是什么？结果是你点头的多还是叫停的多？' },
  rescue: { missingLabel: '工具失败 outcome=failure 与后续验证/重试记录', question: '今年 Agent 有没有哪次翻车后来被你救回来了？大概是在做什么事时？' },
  'keep-release': { missingLabel: 'projects 项目清单（可用 import --type project 导入）', question: '今年做过哪些项目？哪些想继续、哪些已经冬眠或放下？' },
  memory: { missingLabel: '未跳过（skipped≠true）的 memories 记忆原文', question: '有没有一个月或某一天，你想亲自写一句话留下来？' },
  signature: { missingLabel: '无（固定落款页）', question: '落款页已就绪，要用 story set --scene signature 写一句给自己的年度落款吗？' },
};

function sceneMissing(data: YearbookData, sceneId: StorySceneKey, status: string): string[] {
  const nonBotHumanPrompts = data.agentEvents.filter(
    (e) => e.kind === 'prompt' && e.inputKind !== 'tool_result' && e.inputKind !== 'system_reminder' && !e.isSidechain,
  ).length;
  switch (sceneId) {
    case 'cover':
      return status === 'ready'
        ? []
        : ['账单 transactions、Git gitCommits、Agent agentEvents 或 memories 均为空'];
    case 'beginning': {
      const missing: string[] = [];
      if (!data.transactions.some((t) => t.kind === 'purchase')) missing.push('首笔非刚需消费（purchase 且 essential=false）');
      if (nonBotHumanPrompts === 0) missing.push('非空人类 prompt 记录');
      if (data.gitCommits.length === 0) missing.push('非 Bot Git commit 记录');
      return missing.length === 0 && status !== 'ready' ? [SCENE_QUESTIONS[sceneId].missingLabel] : missing;
    }
    case 'ritual':
    case 'ordinary-day':
    case 'night':
    case 'objects':
    case 'delegation':
    case 'rescue':
    case 'memory':
      return status === 'ready' ? [] : [SCENE_QUESTIONS[sceneId].missingLabel];
    case 'footprint': {
      const hasCity =
        data.transactions.some((t) => Boolean(t.city?.trim())) || data.memories.some((m) => Boolean(m.city?.trim()));
      if (status === 'ready' && hasCity) return [];
      return hasCity ? [] : [SCENE_QUESTIONS.footprint.missingLabel];
    }
    case 'keep-release':
      return data.projects.length === 0 ? [SCENE_QUESTIONS['keep-release'].missingLabel] : [];
    case 'signature':
      return [];
  }
}

export function buildInspectReport(data: YearbookData): Record<string, unknown> {
  const scenes = buildStoryScenes(data, 'self');
  const items = scenes.map((scene) => {
    const missing = sceneMissing(data, scene.id, scene.status);
    return {
      id: scene.id,
      number: scene.number,
      title: scene.title,
      status: scene.status,
      ready: scene.status === 'ready',
      missing,
      nextQuestion: SCENE_QUESTIONS[scene.id].question,
      headline: scene.headline,
      photoCount: scene.photos.length,
      hasOverride: Boolean(data.storyOverrides?.some((o) => o.sceneId === scene.id && o.text.trim())),
    };
  });
  const missingSources = data.sources
    .filter((s) => !s.connected)
    .map((s) => ({ id: s.id, kind: s.kind, label: s.label }));
  const nextQuestions = items.filter((s) => s.missing.length > 0).map((s) => `${s.number}. ${s.title}：${s.nextQuestion}`);
  return {
    year: data.year,
    title: data.title,
    isFictionalDemo: data.isFictionalDemo,
    summary: {
      total: items.length,
      ready: items.filter((s) => s.ready).length,
      degraded: items.filter((s) => s.status === 'degraded_cases').length,
      awaitingInput: items.filter((s) => s.status === 'awaiting_input').length,
    },
    photoCount: data.storyPhotos?.length ?? 0,
    overrideCount: data.storyOverrides?.length ?? 0,
    missingSources,
    scenes: items,
    nextQuestions,
    nextSteps: [
      missingSources.length > 0 ? '按缺口导入对应 CSV/JSON（import --type ...）或手动补录' : '核对已接入来源的时间覆盖范围',
      '把本人确认后的短句用 story set 写入，本人显式照片用 photo add（最多 3 张）',
      '运行 validate --json 确认无错误后，用 render --format html --audience self 导出私享版审阅',
    ],
  };
}

interface ValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function buildValidateReport(paths: WorkspacePaths): { report: Record<string, unknown>; ok: boolean } {
  const issues: ValidationIssue[] = [];
  const add = (severity: ValidationIssue['severity'], code: string, path: string, message: string) => {
    issues.push({ severity, code, path, message });
  };

  const dirStat = existsSync(paths.dir) ? statSync(paths.dir) : undefined;
  if (!dirStat || !dirStat.isDirectory()) {
    add('error', 'file.dirMissing', paths.dir, '工作目录不存在或不是目录');
  }

  let rawText: string | undefined;
  try {
    if (existsSync(paths.dataPath) && statSync(paths.dataPath).isFile()) {
      rawText = readFileSync(paths.dataPath, 'utf8');
    }
  } catch {
    add('error', 'file.yearbookUnreadable', 'yearbook.json', 'yearbook.json 无法读取');
  }
  if (rawText === undefined) {
    add('error', 'file.yearbookMissing', 'yearbook.json', 'yearbook.json 不存在或不是文件；先运行 init');
  }

  let parsed: unknown;
  if (rawText !== undefined) {
    try {
      parsed = JSON.parse(rawText);
    } catch (error) {
      add('error', 'schema.json', 'yearbook.json', `JSON 语法错误：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const schemaResult = parsed === undefined ? undefined : validateYearbookData(parsed);
  if (schemaResult && !schemaResult.ok) {
    for (const issue of schemaResult.issues) {
      add('error', 'schema.invalid', issue.path || 'root', issue.message);
    }
  }
  const data = schemaResult?.ok ? schemaResult.data : undefined;

  let sceneCount = 0;
  let overrideCount = 0;
  let photoCount = 0;

  if (data) {
    const scenes = buildStoryScenes(data, 'self');
    sceneCount = scenes.length;
    const orderOk = scenes.length === 12 && scenes.every((s, i) => s.id === STORY_SCENE_SPECS[i]?.key && s.number === i + 1);
    if (!orderOk) {
      add('error', 'scenes12.order', 'story', '故事场景必须恰好是按固定顺序排列的 12 屏');
    }

    overrideCount = data.storyOverrides?.length ?? 0;
    const seenOverrides = new Set<string>();
    (data.storyOverrides ?? []).forEach((o, index) => {
      if (!(STORY_SCENE_KEYS as readonly string[]).includes(o.sceneId)) {
        add('error', 'overrides.scene', `storyOverrides[${index}].sceneId`, `未知场景 ${o.sceneId}`);
      }
      if (seenOverrides.has(o.sceneId)) {
        add('error', 'overrides.duplicate', `storyOverrides[${index}].sceneId`, `覆盖重复：${o.sceneId}`);
      }
      seenOverrides.add(o.sceneId);
      if (!o.text.trim()) {
        add('warning', 'overrides.empty', `storyOverrides[${index}].text`, '空白覆盖不会生效，可用 story reset 清除');
      }
    });

    const photos = data.storyPhotos ?? [];
    photoCount = photos.length;
    if (photos.length > 3) add('error', 'photos.limit', 'storyPhotos', `用户照片最多 3 张，当前 ${photos.length} 张`);
    const photoIds = new Set<string>();
    photos.forEach((p, index) => {
      if (photoIds.has(p.id)) add('error', 'photos.duplicateId', `storyPhotos[${index}].id`, `照片 id 重复：${p.id}`);
      photoIds.add(p.id);
      if (!isSafeStoryPhotoSrc(p.src)) add('error', 'photos.src', `storyPhotos[${index}].src`, '照片 src 必须是安全的 PNG/JPEG data URI');
      if (p.sceneId && !(STORY_SCENE_KEYS as readonly string[]).includes(p.sceneId)) {
        add('error', 'photos.scene', `storyPhotos[${index}].sceneId`, `未知场景：${p.sceneId}`);
      }
    });

    data.memories.forEach((m, index) => {
      const dark = Boolean(m.isDarkCard || !m.allowEvidenceLink);
      if (dark && m.visibility !== 'self') {
        add('error', 'privacy.darkCardVisibility', `memories[${index}].visibility`, '暗卡记忆必须保持 visibility=self');
      }
      if (m.whoAlias?.trim() && m.visibility !== 'self' && !m.bystanderConsent) {
        add('error', 'privacy.bystanderConsent', `memories[${index}].bystanderConsent`, '带 whoAlias 的记忆在非 self 档位需旁观者同意 bystanderConsent=true');
      }
      if (dark && m.linkedIds.length > 0) {
        add('warning', 'privacy.darkCardEvidence', `memories[${index}].linkedIds`, '暗卡建议不挂 linkedIds（导出器会自动省略）');
      }
    });
  } else if (isRecord(parsed)) {
    if (Array.isArray(parsed.storyPhotos)) photoCount = parsed.storyPhotos.length;
    if (Array.isArray(parsed.storyOverrides)) overrideCount = parsed.storyOverrides.length;
  }

  for (const [name, dirPath] of [
    ['data', paths.dataDir],
    ['photos', paths.photosDir],
    ['out', paths.outDir],
  ] as const) {
    if (!existsSync(dirPath)) {
      add('warning', `file.${name}Missing`, name, `缺少 ${name}/ 目录（重新运行 init 可补齐）`);
    } else if (!statSync(dirPath).isDirectory()) {
      add('error', `file.${name}NotDirectory`, name, `${name} 存在但不是目录`);
    }
  }
  if (existsSync(paths.guidePath) && !statSync(paths.guidePath).isFile()) {
    add('error', 'file.guideNotFile', 'agent-guide.md', 'agent-guide.md 存在但不是文件');
  } else if (!existsSync(paths.guidePath)) {
    add('warning', 'file.guideMissing', 'agent-guide.md', '缺少 agent-guide.md，可运行 agent-guide 生成');
  }

  const hasCodePrefix = (prefixes: string[]) =>
    issues.some((i) => i.severity === 'error' && prefixes.some((p) => i.code.startsWith(p)));

  const hasIssuePath = (prefix: string) =>
    issues.some((i) => i.severity === 'error' && i.path.startsWith(prefix));

  const checks = {
    schema: hasCodePrefix(['schema.']) ? 'fail' : 'pass',
    scenes12: hasCodePrefix(['scenes12.']) ? 'fail' : 'pass',
    overrides: hasCodePrefix(['overrides.']) || hasIssuePath('storyOverrides') ? 'fail' : 'pass',
    photos: hasCodePrefix(['photos.']) || hasIssuePath('storyPhotos') ? 'fail' : 'pass',
    privacy: hasCodePrefix(['privacy.']) ? 'fail' : 'pass',
    files: hasCodePrefix(['file.']) ? 'fail' : 'pass',
  };

  const ok = issues.every((i) => i.severity !== 'error');
  return {
    ok,
    report: {
      ok,
      valid: ok,
      command: 'validate',
      year: data?.year ?? (isRecord(parsed) && typeof parsed.year === 'number' ? parsed.year : undefined),
      sceneCount,
      photoCount,
      overrideCount,
      checks,
      issues,
      errors: issues.filter((i) => i.severity === 'error').map((i) => `${i.path}: ${i.message}`),
      warnings: issues.filter((i) => i.severity === 'warning').map((i) => `${i.path}: ${i.message}`),
    },
  };
}
