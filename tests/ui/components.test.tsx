import { renderToStaticMarkup } from 'react-dom/server';
import { vi } from 'vitest';
import appTsx from '../../src/App.tsx?raw';
import mainTsx from '../../src/main.tsx?raw';

import studioStateTs from '../../src/hooks/studioState.ts?raw';
import useYearbookTs from '../../src/hooks/useYearbookStudio.ts?raw';
import commonTsx from '../../src/components/common.tsx?raw';
import landingTsx from '../../src/components/LandingPage.tsx?raw';
import catalogTsx from '../../src/components/CatalogView.tsx?raw';
import cardStudioTsx from '../../src/components/CardStudio.tsx?raw';
import dataWorkbenchTsx from '../../src/components/DataWorkbench.tsx?raw';
import manualEntryTsx from '../../src/components/ManualEntry.tsx?raw';
import exportCenterTsx from '../../src/components/ExportCenter.tsx?raw';
import printBookletTsx from '../../src/components/PrintBooklet.tsx?raw';
import indexHtml from '../../index.html?raw';
import { describe, expect, it } from 'vitest';
import { createEmptyYearbook } from '../../src/data/empty';
import { createFictionalSampleYearbook } from '../../src/data/sample';
import { generateStoryCards } from '../../src/lib/cards';
import App from '../../src/App';
import LandingPage from '../../src/components/LandingPage';
import CatalogView from '../../src/components/CatalogView';
import CardStudio from '../../src/components/CardStudio';
import DataWorkbench from '../../src/components/DataWorkbench';
import ManualEntry from '../../src/components/ManualEntry';
import ExportCenter from '../../src/components/ExportCenter';
import PrintBooklet from '../../src/components/PrintBooklet';
import { ConfirmDiscardDialog, handleDialogKeydown } from '../../src/components/common';
import { applyCardOverride, getStudioCards } from '../../src/hooks/studioState';
import type { PrivacyLevel } from '../../src/types/yearbook';

const noop = () => undefined;
const noopDispatch = () => undefined;

function expectNoExternalResources(html: string) {
  expect(html).not.toMatch(/https?:\/\//i);
  expect(html).not.toContain('dangerouslySetInnerHTML');
  expect(html).not.toContain('role="tab"');
}

describe('UI component rendering and accessibility contracts', () => {
  it('renders App landing with slogan, demo notice and 12 numbered cards', () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('机器留痕，人来署名');
    expect(html).toContain('虚构演示');
    for (let n = 1; n <= 12; n += 1) {
      expect(html).toContain(`NO.${String(n).padStart(2, '0')}`);
    }
    expect(html).toContain('开门三笔');
    expect(html).toContain('补录与无痕卡');
    expectNoExternalResources(html);
  });

  it('LandingPage offers three entry paths, visible labels, local privacy statement and alert on error', () => {
    const html = renderToStaticMarkup(
      <LandingPage
        hasSession
        dirty
        error="JSON 语法错误：bad"
        onLoadDemo={noop}
        onCreateBlank={noop}
        onImportJsonText={noop}
        onError={noop}
        onResume={noop}
      />,
    );
    expect(html).toContain('本地隐私承诺');
    expect(html).toContain('仅内存处理');
    expect(html).toContain('加载虚构演示进入工作台');
    expect(html).toContain('新建空白年结');
    expect(html).toContain('选择本地项目 JSON 文件');
    expect(html).toContain('for="blank-year"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('JSON 语法错误：bad');
    expect(html).toContain('继续当前年结');
    expectNoExternalResources(html);
  });

  it('CatalogView renders 4 acts, statuses, hidden state and privacy levels with semantic buttons', () => {
    let data = createFictionalSampleYearbook();
    data = applyCardOverride(data, 'card-03', { hidden: true, privacy: 'public' });
    const cards = getStudioCards(data);
    const html = renderToStaticMarkup(
      <CatalogView
        data={data}
        cards={cards}
        financeNetCents={123456}
        financeExcludedCents={5000}
        agentApiCents={800}
        gitAttributionDenominator={42}
        onOpenCard={noop}
        onToggleHidden={noop}
        onNavigateSection={noop}
      />,
    );
    expect(html).toContain('第一幕 · 钱与日常');
    expect(html).toContain('第四幕 · 同日与补录');
    expect(html).toContain('已隐藏');
    expect(html).toContain('catalog-card is-hidden');
    expect(html).toContain('恢复此卡');
    expect(html).toContain('证据就绪');
    expect(html).toMatch(/样本不足|待补录/);
    expect(html).toContain('public 公开');
    expect(html).toContain('self 私享');
    expect(html).not.toContain('role="tab"');
    expectNoExternalResources(html);
  });

  it('CardStudio renders double-sided controls, editable user text and privacy radios; hidden banner for hidden cards', () => {
    const base = createFictionalSampleYearbook();
    const html = renderToStaticMarkup(
      <CardStudio
        data={base}
        cards={getStudioCards(base)}
        selectedCardId="card-08"
        onDispatch={noopDispatch}
        onGoExport={noop}
      />,
    );
    expect(html).toContain('项目六态');
    expect(html).toContain('name="userText"');
    expect(html).toContain('for="user-text-card-08"');
    expect(html).toContain('self · 仅自己');
    expect(html).toContain('trusted · 指定朋友');
    expect(html).toContain('public · 公开陌生人');
    expect(html).toContain('隐藏此卡（不进导出）');
    expect(html).toContain('重置覆盖');
    expect(html).toContain('翻到背面');
    expect(html).toContain('左右方向键');

    const hiddenData = applyCardOverride(base, 'card-08', { hidden: true });
    const hiddenHtml = renderToStaticMarkup(
      <CardStudio
        data={hiddenData}
        cards={getStudioCards(hiddenData)}
        selectedCardId="card-08"
        onDispatch={noopDispatch}
        onGoExport={noop}
      />,
    );
    expect(hiddenHtml).toContain('此卡当前为隐藏状态');
    expect(hiddenHtml).toContain('恢复此卡进入导出');
    expectNoExternalResources(html);
  });

  it('DataWorkbench renders labelled meta/settings forms, JSON + 3 CSV inputs, specs and source coverage', () => {
    const data = createEmptyYearbook(2026);
    const html = renderToStaticMarkup(
      <DataWorkbench
        data={data}
        csvReports={{}}
        onDispatch={noopDispatch}
        onImportJsonText={noop}
        onError={noop}
      />,
    );
    expect(html).toContain('for="yb-title"');
    expect(html).toContain('for="yb-year"');
    expect(html).toContain('for="yb-tz"');
    expect(html).toContain('交易账单 CSV');
    expect(html).toContain('Agent 事件 CSV');
    expect(html).toContain('Git 提交 CSV');
    expect(html).toContain('下载空表头模板 CSV');
    expect(html).toContain('来源覆盖统计');
    expect(html).toContain('未接入');
    expect((html.match(/type="file"/g) ?? []).length).toBe(4);
    expectNoExternalResources(html);
  });

  it('ManualEntry renders memory fields with labels/names, project claims and link four-action buttons', () => {
    const data = createFictionalSampleYearbook();
    const memHtml = renderToStaticMarkup(
      <ManualEntry data={data} selectedMonth={3} onDispatch={noopDispatch} />,
    );
    expect(memHtml).toContain('for="memory-text"');
    expect(memHtml).toContain('for="memory-sensory"');
    expect(memHtml).toContain('for="memory-precision"');
    expect(memHtml).toContain('for="memory-visibility"');
    expect(memHtml).toContain('name="isDarkCard"');
    expect(memHtml).toContain('无痕暗卡');
    expect(memHtml).toContain('旁观者同意标记');
    expect(memHtml).toContain('谢谢与善意');
    expect(memHtml).not.toContain('role="tab"');

    const projHtml = renderToStaticMarkup(
      <ManualEntry data={data} selectedMonth={1} onDispatch={noopDispatch} initialSubSection="projects" />,
    );
    expect(projHtml).toContain('项目六态认领');
    expect(projHtml).toContain('冬眠');
    expect(projHtml).toContain('光荣放下');
    expect(projHtml).toContain('交回规则判定');
    expect(projHtml).toContain('合理关闭');

    const linkHtml = renderToStaticMarkup(
      <ManualEntry data={data} selectedMonth={1} onDispatch={noopDispatch} initialSubSection="links" />
    );
    for (const label of ['同一事', '仅重合', '分摊或改归属', '拒绝并隐藏']) {
      expect(linkHtml).toContain(label);
    }
    expect(linkHtml).toContain('非概率');
    expect(linkHtml).not.toContain('role="tab"');
    expectNoExternalResources(linkHtml);
  });

  it('ExportCenter wires audience switch, 5 real export formats and 12-card privacy checklist', () => {
    let data = createFictionalSampleYearbook();
    for (let n = 1; n <= 12; n += 1) {
      data = applyCardOverride(data, `card-${String(n).padStart(2, '0')}`, { privacy: 'public' });
    }
    const rawCards = generateStoryCards(data);
    const allCards = getStudioCards(data);
    for (const audience of ['self', 'trusted', 'public'] as PrivacyLevel[]) {
      const html = renderToStaticMarkup(
        <ExportCenter
          data={data}
          rawCards={rawCards}
          allCards={allCards}
          audience={audience}
          preferredCardId="card-01"
          screenPreview={false}
          onAudienceChange={noop}
          onToggleScreenPreview={noop}
          onDispatch={noopDispatch}
        />,
      );
      expect(html).toContain('导出独立 HTML');
      expect(html).toContain('导出 Markdown');
      expect(html).toContain('导出项目 JSON 并标记已保存');
      expect(html).toContain('导出当前卡 1080×1920 PNG');
      expect(html).toContain('打印 / 另存为 A5 PDF');
      expect(html).toContain('逐卡隐私检查清单');
      expect(html).toContain('width="1080"');
      expect(html).toContain('height="1920"');
      expect(html).toContain('name="export-audience"');
      expect((html.match(/<th scope="row">NO\./g) ?? []).length).toBe(12);
      expect(html).toContain('会导出');
      expectNoExternalResources(html);
    }

    const defaultSelfCards = generateStoryCards(createFictionalSampleYearbook());
    const publicWithNoReleased = renderToStaticMarkup(
      <ExportCenter
        data={createFictionalSampleYearbook()}
        rawCards={defaultSelfCards}
        allCards={getStudioCards(createFictionalSampleYearbook())}
        audience="public"
        preferredCardId="card-01"
        screenPreview={false}
        onAudienceChange={noop}
        onToggleScreenPreview={noop}
        onDispatch={noopDispatch}
      />,
    );
    expect(publicWithNoReleased).toContain('当前受众下没有已放行的卡片');
    expect(publicWithNoReleased).toContain('因隐私档位排除');
  });

  it('PrintBooklet keeps public whitelist projection and never leaks private user text in public mode', () => {
    const data = createFictionalSampleYearbook();
    data.cardOverrides[0] = { ...data.cardOverrides[0], privacy: 'public', userText: 'PUBLIC_PRIVATE_SENTENCE_不应外泄' };
    const rawCards = generateStoryCards(data);
    const publicHtml = renderToStaticMarkup(
      <PrintBooklet data={data} cards={rawCards} audience="public" screenPreview />,
    );
    expect(publicHtml).toContain('公网粗粒度版');
    expect(publicHtml).not.toContain('PUBLIC_PRIVATE_SENTENCE_不应外泄');
    expect(publicHtml).toContain('本人签名档按受众白名单重新生成');
  });

  it('ConfirmDiscardDialog uses native dialog with modal labels, actions and backdrop styles', () => {
    const html = renderToStaticMarkup(
      <ConfirmDiscardDialog label="导入项目 JSON" onConfirm={noop} onCancel={noop} onBackupAndConfirm={noop} />,
    );
    expect(html).toContain('<dialog');
    expect(html).toContain('confirm-dialog');
    expect(html).toContain('aria-labelledby="confirm-discard-title"');
    expect(html).toContain('aria-describedby="confirm-discard-desc"');
    expect(html).toContain('先导出项目 JSON 备份并继续');
    expect(html).toContain('不备份，直接替换');
    expect(html).toContain('取消，保留当前修改');
  });

  it('handleDialogKeydown executes Escape cancel and Tab/Shift+Tab focus cycling with focus calls', () => {
    const focusables = [{ focus: vi.fn() }, { focus: vi.fn() }, { focus: vi.fn() }];
    const onCancel = vi.fn();

    const escPrevent = vi.fn();
    handleDialogKeydown({ key: 'Escape', shiftKey: false, preventDefault: escPrevent }, focusables, 1, onCancel);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(escPrevent).toHaveBeenCalledTimes(1);

    const tabPrevent = vi.fn();
    handleDialogKeydown({ key: 'Tab', shiftKey: false, preventDefault: tabPrevent }, focusables, 2, onCancel);
    expect(tabPrevent).toHaveBeenCalledTimes(1);
    expect(focusables[0].focus).toHaveBeenCalledTimes(1);

    handleDialogKeydown({ key: 'Tab', shiftKey: true, preventDefault: vi.fn() }, focusables, 0, onCancel);
    expect(focusables[2].focus).toHaveBeenCalledTimes(1);

    handleDialogKeydown({ key: 'Tab', shiftKey: false, preventDefault: vi.fn() }, focusables, 0, onCancel);
    expect(focusables[1].focus).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('DataWorkbench blocks CSV import while demo is active and offers explicit demo-to-real conversion', () => {
    const demo = createFictionalSampleYearbook();
    const html = renderToStaticMarkup(
      <DataWorkbench
        data={demo}
        csvReports={{}}
        onDispatch={noopDispatch}
        onImportJsonText={noop}
        onError={noop}
      />,
    );
    expect(html).toContain('清除演示并转为真实年结');
    expect(html).toContain('虚构演示');
    expect((html.match(/解析并合并[^<]*<\/button>/g) ?? []).length).toBe(3);
    expect(html).toContain('disabled=""');
  });

  it('A5 screen preview renders a visible on-screen PrintBooklet section when enabled', () => {
    const data = createFictionalSampleYearbook();
    const rawCards = generateStoryCards(data);
    const allCards = getStudioCards(data);
    const previewHtml = renderToStaticMarkup(
      <ExportCenter
        data={data} rawCards={rawCards} allCards={allCards}
        audience="self" preferredCardId="card-01" screenPreview={true}
        onAudienceChange={noop} onToggleScreenPreview={noop} onDispatch={noopDispatch}
      />,
    );
    expect(previewHtml).toContain('aria-label="A5 版式屏幕预览"');
    expect(previewHtml).toContain('print-booklet-wrap is-screen-preview');
    expect(previewHtml).toContain('A5 BOOKLET');

    const closedHtml = renderToStaticMarkup(
      <ExportCenter
        data={data} rawCards={rawCards} allCards={allCards}
        audience="self" preferredCardId="card-01" screenPreview={false}
        onAudienceChange={noop} onToggleScreenPreview={noop} onDispatch={noopDispatch}
      />,
    );
    expect(closedHtml).not.toContain('print-booklet-wrap is-screen-preview');
  });
});

describe('security and privacy source audit', () => {
  const sources: Record<string, string> = {
    'App.tsx': appTsx,
    'main.tsx': mainTsx,
    'studioState.ts': studioStateTs,
    'useYearbookStudio.ts': useYearbookTs,
    'common.tsx': commonTsx,
    'LandingPage.tsx': landingTsx,
    'CatalogView.tsx': catalogTsx,
    'CardStudio.tsx': cardStudioTsx,
    'DataWorkbench.tsx': dataWorkbenchTsx,
    'ManualEntry.tsx': manualEntryTsx,
    'ExportCenter.tsx': exportCenterTsx,
    'PrintBooklet.tsx': printBookletTsx,
    'index.html': indexHtml,
  };

  it('uses zero persistent storage APIs, zero network APIs, zero external URLs and zero raw HTML injection', () => {
    for (const [name, content] of Object.entries(sources)) {
      expect(content, name).not.toMatch(/localStorage|sessionStorage|indexedDB/);
      expect(content, name).not.toMatch(/dangerouslySetInnerHTML|document\.write|\.innerHTML\s*=/);
      expect(content, name).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/);
      expect(content, name).not.toMatch(/https?:\/\//i);
      expect(content, name).not.toMatch(/role=["']tab/);
    }
  });

  it('includes reduced-motion, A5 print page rule and 48px touch targets in stylesheet', () => {
    const fs = (globalThis as unknown as { process: { getBuiltinModule: (name: string) => { readFileSync: (path: URL, encoding: string) => string } } }).process.getBuiltinModule('node:fs');
    const css = fs.readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
    expect(css.length).toBeGreaterThan(1000);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('size: A5 portrait');
    expect(css).toContain('min-height: 48px');
    expect(css).not.toContain('@import');
    expect(css).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);

    const printStart = css.indexOf('@media print');
    expect(printStart).toBeGreaterThan(0);
    const screenCss = css.slice(0, printStart);
    expect(screenCss).toMatch(/\.print-booklet-wrap\.is-screen-preview\s*\{[^}]*display:\s*block/);
    expect(screenCss).toMatch(/dialog\.confirm-dialog|\.confirm-dialog\s*\{[^}]*border/);
    expect(screenCss).toContain('::backdrop');
  });
});
