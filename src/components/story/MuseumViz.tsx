import type { ShowcaseViz } from '../../lib/storyShowcase';

function MonthBars({ months, unit }: { months: number[]; unit: string }) {
  const max = Math.max(1, ...months);
  return (
    <div className="life-month-bars" role="img" aria-label={`逐月${unit}分布`}>
      {months.map((value, index) => (
        <div className="life-month-col" key={index} title={`${index + 1} 月：${value} ${unit}`}>
          <span className="life-month-value">{value > 0 ? value : ''}</span>
          <div className="life-month-track">
            <i style={{ height: value > 0 ? `${Math.max(12, Math.round((value / max) * 100))}%` : '0%' }} />
          </div>
          <span className="life-month-label">{index + 1}</span>
        </div>
      ))}
    </div>
  );
}

function SegmentRows({ segments }: { segments: Array<{ label: string; value: number; color: string }> }) {
  const max = Math.max(1, ...segments.map((s) => s.value));
  return (
    <div className="life-segment-list">
      {segments.slice(0, 4).map((segment) => (
        <div className="life-segment-row" key={segment.label}>
          <span>{segment.label}</span>
          <div><i style={{ width: `${Math.max(10, Math.round(segment.value / max * 100))}%`, background: segment.color }} /></div>
          <strong>{segment.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function MuseumViz({ viz }: { viz: ShowcaseViz }) {
  switch (viz.kind) {
    case 'cover':
    case 'persona':
      return null;
    case 'consumption': {
      const max = Math.max(1, ...viz.months);
      return (
        <div className="life-consumption-viz">
          <div className="life-month-bars money" role="img" aria-label="逐月净消费">
            {viz.months.map((value, index) => (
              <div className="life-month-col" key={index} title={`${index + 1} 月：${Math.round(value / 100)} 元`}>
                <span className="life-month-value">{value !== 0 ? Math.round(value / 100) : ''}</span>
                <div className="life-month-track"><i style={{ height: value !== 0 ? `${Math.max(10, Math.round(Math.abs(value) / max * 100))}%` : '0%' }} /></div>
                <span className="life-month-label">{index + 1}</span>
              </div>
            ))}
          </div>
          <div className="life-category-list">
            {viz.categories.map((category, index) => (
              <div className="life-category-row" key={category.label}>
                <span className="life-category-name">{category.label}</span>
                <div className="life-category-track"><i style={{ width: `${Math.round(category.ratio * 100)}%` }} data-color={index} /></div>
                <strong>{category.value}</strong>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case 'activity':
      return (
        <div className="life-activity-viz">
          <MonthBars months={viz.months} unit={viz.unit} />
          <SegmentRows segments={viz.segments} />
        </div>
      );
    case 'agent': {
      const totalPermissions = viz.allow + viz.deny;
      const allowPct = totalPermissions ? Math.round(viz.allow / totalPermissions * 100) : 0;
      return (
        <div className="life-agent-viz">
          <MonthBars months={viz.months} unit="条" />
          <div className="life-agent-tool-chips">
            {viz.tools.map((tool) => <span key={tool.label}>{tool.label}<strong>{tool.value}</strong></span>)}
          </div>
          <div className="life-agent-bottom">
            <div className="life-permission-line">
              <span>放行 {viz.allow}</span>
              <div><i style={{ width: `${allowPct}%` }} /></div>
              <span>叫停 {viz.deny}</span>
            </div>
            <div className="life-agent-mini-metrics">
              <span>失败<strong>{viz.failures}</strong></span>
              <span>跑通<strong>{viz.rescued}</strong></span>
              <span>Pass@1<strong>{viz.passAt1 === null ? '—' : `${Math.round(viz.passAt1 * 100)}%`}</strong></span>
            </div>
          </div>
        </div>
      );
    }
    case 'day': {
      const max = Math.max(1, ...viz.bars.map((b) => b.bill + b.agent + b.git));
      const width = 480;
      const height = 126;
      const barWidth = 12;
      const gap = (width - 24 * barWidth) / 23;
      return (
        <div className="life-day-viz">
          <svg viewBox={`0 0 ${width} ${height + 22}`} role="img" aria-label={`${viz.dateLabel}，消费 ${viz.totals.bill}，Agent ${viz.totals.agent}，提交 ${viz.totals.git}`}>
            {[0, .5, 1].map((fraction) => <line key={fraction} x1="0" x2={width} y1={height - height * fraction} y2={height - height * fraction} stroke="currentColor" strokeOpacity=".14" strokeDasharray={fraction === 0 ? undefined : '3 4'} />)}
            {viz.bars.map((bar, index) => {
              const x = index * (barWidth + gap);
              let y = height;
              const segments: Array<[number, string]> = [[bar.bill, '#f25c54'], [bar.agent, '#3159e8'], [bar.git, '#23936f']];
              return <g key={bar.hour}>{segments.map(([value, color], segmentIndex) => {
                const segmentHeight = value / max * height;
                y -= segmentHeight;
                return segmentHeight > 0 ? <rect key={segmentIndex} x={x} y={y} width={barWidth} height={Math.max(2, segmentHeight)} rx="2" fill={color} /> : null;
              })}</g>;
            })}
            {[0, 6, 12, 18, 23].map((hour) => <text key={hour} x={Math.min(width - 18, hour * (barWidth + gap) + 2)} y={height + 16} fontSize="10" fill="currentColor" fillOpacity=".62">{hour === 23 ? '24时' : `${hour}时`}</text>)}
          </svg>
          <div className="life-day-legend"><span><i style={{ background: '#f25c54' }} />消费 {viz.totals.bill}</span><span><i style={{ background: '#3159e8' }} />Agent {viz.totals.agent}</span><span><i style={{ background: '#23936f' }} />提交 {viz.totals.git}</span></div>
        </div>
      );
    }
    case 'projects':
      return (
        <div className="life-project-viz">
          <div className="life-project-grid">
            {viz.states.map((state) => <div key={state.label} style={{ borderTopColor: state.tone }}><strong>{state.count}</strong><span>{state.label}</span></div>)}
          </div>
          {viz.retainedRatio !== null ? <div className="life-retained"><span>代码近似留存 {Math.round(viz.retainedRatio * 100)}%</span><div><i style={{ width: `${Math.round(viz.retainedRatio * 100)}%` }} /></div></div> : null}
        </div>
      );
    case 'memory':
      return (
        <div className="life-memory-viz">
          <div className="life-memory-months">
            {viz.months.map((state, index) => <span key={index} className={`st-${state}`} title={`${index + 1} 月`}>{state === 'dark' ? '暗' : state === 'recorded' ? '✓' : index + 1}</span>)}
          </div>
          <div className="life-memory-count"><strong>{viz.recordedCount}</strong><span>篇手写记录</span></div>
        </div>
      );
  }
}
