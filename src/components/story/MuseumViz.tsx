import type { ShowcaseViz } from '../../lib/storyShowcase';

export function MuseumViz({ viz }: { viz: ShowcaseViz }) {
  switch (viz.kind) {
    case 'cover':
      return null;

    case 'anchors': {
      return (
        <div className="museum-anchors" aria-label="三个年度时间锚点">
          <div className="museum-anchors-track" aria-hidden="true">
            {viz.items.map((it, i) => (
              <div key={it.label} className={`museum-anchor-node ${it.active ? 'is-on' : ''}`}>
                <span className="museum-anchor-dot">{it.active ? i + 1 : '·'}</span>
                {i < viz.items.length - 1 ? <span className={`museum-anchor-line ${it.active && viz.items[i + 1].active ? 'solid' : 'dash'}`} /> : null}
              </div>
            ))}
          </div>
          <div className="museum-anchors-labels">
            {viz.items.map((it) => (
              <div key={it.label} className="museum-anchor-item">
                <strong>{it.value}</strong>
                <span>{it.label}</span>
              </div>
            ))}
          </div>
          <p className="museum-viz-footnote">{viz.spanText}</p>
        </div>
      );
    }

    case 'habit': {
      const max = Math.max(1, ...viz.months);
      const total = viz.months.reduce((a, b) => a + b, 0);
      return (
        <div className="museum-habit" aria-label={`${viz.categoryLabel}逐月频次`}>
          <div className="museum-bars12" role="img" aria-label={`共 ${total} 次，各月分布`}>
            {viz.months.map((m, i) => (
              <div key={i} className="museum-bar12-col">
                <div className="museum-bar12-track">
                  <div className="museum-bar12-fill" style={{ height: m > 0 ? `${Math.max(12, Math.round((m / max) * 100))}%` : '0%' }} />
                </div>
                <span>{i + 1}</span>
              </div>
            ))}
          </div>
          <p className="museum-viz-footnote">「{viz.categoryLabel}」1–12 月分布 · 时段中位数 {viz.medianTime}</p>
        </div>
      );
    }

    case 'night': {
      const max = Math.max(1, ...viz.monthBuckets);
      return (
        <div className="museum-night" aria-label="夜间记录月份分布">
          <div className="museum-night-strip" role="img" aria-label={`夜间记录共 ${viz.nightCount} 条`}>
            {viz.monthBuckets.map((m, i) => {
              const size = m > 0 ? 6 + Math.round((m / max) * 10) : 4;
              return (
                <span key={i} className={`museum-night-star ${m > 0 ? 'lit' : ''}`} style={{ width: size, height: size }} title={`${i + 1}月：${m}条`} />
              );
            })}
          </div>
          <div className="museum-night-axis"><span>1 月</span><span>时段窗口 22:00–06:00</span><span>12 月</span></div>
          <p className="museum-viz-footnote">共 {viz.nightCount} 条夜间记录</p>
        </div>
      );
    }

    case 'day': {
      const maxSum = Math.max(1, ...viz.bars.map((b) => b.bill + b.agent + b.git));
      const w = 360;
      const h = 104;
      const barW = 10;
      const gap = (w - 24 * barW) / 23;
      return (
        <div className="museum-day" aria-label="24 小时跨源记录剖面">
          <svg className="museum-day-svg" viewBox={`0 0 ${w} ${h + 20}`} role="img" aria-label={`开销 ${viz.totals.bill}，Agent 对话 ${viz.totals.agent}，提交 ${viz.totals.git}`}>
            {[0, 0.5, 1].map((f) => (
              <line key={f} x1="0" x2={w} y1={h - h * f} y2={h - h * f} stroke="currentColor" strokeOpacity="0.14" strokeDasharray={f === 0 ? undefined : '3 4'} />
            ))}
            {viz.bars.map((b, i) => {
              const x = i * (barW + gap);
              let y = h;
              const segs: Array<[number, string]> = [[b.bill, '#D97706'], [b.agent, '#3B82F6'], [b.git, '#0F9D8A']];
              return (
                <g key={b.hour}>
                  {segs.map(([val, color], k) => {
                    const segH = (val / maxSum) * h;
                    y -= segH;
                    return segH > 0 ? <rect key={k} x={x} y={y} width={barW} height={Math.max(1.5, segH)} rx="2" fill={color} /> : null;
                  })}
                </g>
              );
            })}
            {[0, 6, 12, 18, 23].map((hr) => (
              <text key={hr} x={Math.min(w - 14, hr * (barW + gap) + 2)} y={h + 15} fontSize="10" fill="currentColor" fillOpacity="0.62">{hr === 23 ? '24时' : `${hr}时`}</text>
            ))}
          </svg>
          <div className="museum-legend-row">
            <span><i style={{ background: '#D97706' }} />开销 {viz.totals.bill}</span>
            <span><i style={{ background: '#3B82F6' }} />Agent {viz.totals.agent}</span>
            <span><i style={{ background: '#0F9D8A' }} />提交 {viz.totals.git}</span>
          </div>
        </div>
      );
    }

    case 'footprint': {
      const raw = viz.cities.slice(0, 12);
      let pts: Array<{ name: string; count: number; sx: number; sy: number }> = raw.map((c) => ({ name: c.name, count: c.count, sx: c.x, sy: c.y }));
      if (pts.length > 0) {
        const xs = pts.map((p) => p.sx), ys = pts.map((p) => p.sy);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        const cx0 = (minX + maxX) / 2, cy0 = (minY + maxY) / 2;
        const spanX = Math.max(46, maxX - minX), spanY = Math.max(40, maxY - minY);
        const scale = Math.min(2.6, Math.min(210 / spanX, 124 / spanY));
        pts = pts.map((p) => ({ ...p, sx: 180 + (p.sx - cx0) * scale, sy: 126 + (p.sy - cy0) * scale }));
        for (let iter = 0; iter < 20; iter += 1) {
          for (let i = 0; i < pts.length; i += 1) {
            for (let j = i + 1; j < pts.length; j += 1) {
              const a = pts[i], b = pts[j];
              const dx = b.sx - a.sx, dy = b.sy - a.sy;
              const d = Math.hypot(dx, dy);
              if (d < 38) {
                const push = (38 - Math.max(d, 0.01)) / 2;
                const ux = d > 0.01 ? dx / d : 1, uy = d > 0.01 ? dy / d : 0;
                a.sx -= ux * push; a.sy -= uy * push;
                b.sx += ux * push; b.sy += uy * push;
              }
            }
          }
          pts = pts.map((p) => ({ ...p, sx: Math.max(40, Math.min(320, p.sx)), sy: Math.max(30, Math.min(222, p.sy)) }));
        }
      }
      const meanX = pts.length ? pts.reduce((s, p) => s + p.sx, 0) / pts.length : 180;
      const meanY = pts.length ? pts.reduce((s, p) => s + p.sy, 0) / pts.length : 126;
      const arcs: string[] = [];
      for (let i = 1; i < pts.length; i += 1) {
        const a = pts[i - 1];
        const b = pts[i];
        const mx = (a.sx + b.sx) / 2;
        const my = (a.sy + b.sy) / 2 - Math.max(16, Math.hypot(b.sx - a.sx, b.sy - a.sy) * 0.2);
        arcs.push(`M${a.sx.toFixed(1)},${a.sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${b.sx.toFixed(1)},${b.sy.toFixed(1)}`);
      }
      return (
        <div className="museum-footprint" aria-label="点亮城市星图">
          <svg className="museum-map-svg" viewBox="0 0 360 252" role="img" aria-label={pts.length ? `点亮 ${pts.length} 个城市节点` : '城市星图待点亮'}>
            <defs>
              <radialGradient id="museumCityGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FCD34D" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#F59E0B" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="museumRouteGold" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            {[36, 72, 108].map((r) => <circle key={r} cx="180" cy="126" r={r} fill="none" stroke="#3159e8" strokeOpacity="0.16" strokeDasharray="3 5" />)}
            <line x1="24" x2="336" y1="126" y2="126" stroke="#3159e8" strokeOpacity="0.16" strokeDasharray="2 5" />
            <line x1="180" x2="180" y1="14" y2="238" stroke="#3159e8" strokeOpacity="0.16" strokeDasharray="2 5" />
            {arcs.map((d, i) => <path key={i} d={d} fill="none" stroke="url(#museumRouteGold)" strokeWidth="1.8" strokeOpacity="0.9" strokeDasharray="5 3" className="museum-route-arc" />)}
            {pts.map((c, i) => {
              const label = c.name.replace(/市$/, '');
              const vx = pts.length > 1 ? c.sx - meanX : 0, vy = pts.length > 1 ? c.sy - meanY : -1;
              const len = Math.hypot(vx, vy) || 1;
              const lx = c.sx + (vx / len) * 22;
              const ly = c.sy + (vy / len) * 22 + 4;
              const anchor = vx / len > 0.35 ? 'start' : vx / len < -0.35 ? 'end' : 'middle';
              return (
                <g key={c.name}>
                  <circle cx={c.sx} cy={c.sy} r={i === 0 ? 22 : 16} fill="url(#museumCityGlow)" />
                  <circle cx={c.sx} cy={c.sy} r={i === 0 ? 5 : 3.8} fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.6" />
                  {i < 6 ? (
                    <text x={lx.toFixed(1)} y={ly.toFixed(1)} textAnchor={anchor} fontSize="11" fontWeight="800" fill="#17264a" stroke="#fffaf0" strokeWidth="3.5" paintOrder="stroke">{label}</text>
                  ) : null}
                </g>
              );
            })}
            {pts.length === 0 ? <text x="180" y="134" textAnchor="middle" fontSize="14" fill="#17264a" fillOpacity="0.85">等待点亮</text> : null}
          </svg>
          <div className="museum-city-chips">
            {viz.cities.slice(0, 4).map((c) => <span key={c.name}>{c.name} · {c.count}</span>)}
            {viz.cities.length > 0 ? <span className="museum-map-note">共 {viz.totalMentions} 次</span> : null}
          </div>
        </div>
      );
    }

    case 'objects': {
      const max = Math.max(1, ...viz.counts.map((c) => c.count));
      const colors = ['#C2410C', '#B45309', '#1D4ED8', '#475569'];
      return (
        <div className="museum-verdicts" aria-label="本人四选判词分布">
          {viz.counts.map((c, i) => (
            <div key={c.label} className="museum-verdict-row">
              <span className="museum-verdict-label">{c.label}</span>
              <div className="museum-verdict-bar"><i style={{ width: `${Math.round((c.count / max) * 100)}%`, background: colors[i] }} /></div>
              <strong>{c.count}</strong>
            </div>
          ))}
        </div>
      );
    }

    case 'delegation': {
      const total = viz.allow + viz.deny;
      const allowPct = total > 0 ? Math.round((viz.allow / total) * 100) : 50;
      return (
        <div className="museum-delegation" aria-label="放行与叫停比例">
          <div className="museum-ratio-head"><span>点头继续 {viz.allow} 次</span><span>叫停 {viz.deny} 次</span></div>
          <div className="museum-ratio-bar">
            {total > 0 ? (
              <>
                <i className="allow" style={{ width: `${allowPct}%` }} />
                <i className="deny" style={{ width: `${100 - allowPct}%` }} />
              </>
            ) : <i className="empty" />}
          </div>
          <div className="museum-delegation-tiles">
            <div><span>工具连跑 P50</span><strong>{viz.p50}</strong></div>
            <div><span>工具连跑 P90</span><strong>{viz.p90}</strong></div>
            <div><span>编码 Pass@1</span><strong>{viz.passAt1 === null ? '—' : `${Math.round(viz.passAt1 * 100)}%`}</strong></div>
          </div>
        </div>
      );
    }

    case 'rescue': {
      const r = 44;
      const circ = 2 * Math.PI * r;
      const pct = viz.rate === null ? 0 : viz.rate;
      return (
        <div className="museum-rescue" aria-label="救场比例">
          <div className="museum-ring-wrap">
            <svg viewBox="0 0 110 110" className="museum-ring-svg">
              <defs>
                <linearGradient id="museumGoldStroke" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f6c84c" />
                  <stop offset="100%" stopColor="#f25c54" />
                </linearGradient>
              </defs>
              <circle cx="55" cy="55" r={r} fill="none" stroke="#e2e7f2" strokeWidth="9" />
              <circle className="agent-rescue-ring" cx="55" cy="55" r={r} fill="none" stroke="url(#museumGoldStroke)" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={`${(pct * circ).toFixed(1)} ${circ.toFixed(1)}`} transform="rotate(-90 55 55)" />
              <text x="55" y="59" textAnchor="middle" fontSize="19" fontWeight="800" fill="#17264a">{viz.rate === null ? '—' : `${Math.round(pct * 100)}%`}</text>
              <text x="55" y="74" textAnchor="middle" fontSize="8.5" fill="#52617a">救场率</text>
            </svg>
          </div>
          <div className="museum-rescue-flow">
            <div><strong>{viz.failureCount}</strong><span>次没跑成</span></div>
            <i className="museum-rescue-arrow" aria-hidden="true">→</i>
            <div className="gold"><strong>{viz.rescuedCount}</strong><span>件事跑通</span></div>
          </div>
        </div>
      );
    }

    case 'projects': {
      return (
        <div className="museum-projects" aria-label="项目六态标本柜">
          <div className="museum-project-grid">
            {viz.states.map((s) => (
              <div key={s.label} className="museum-project-cell" style={{ borderTopColor: s.tone }}>
                <strong>{s.count}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
          {viz.retainedRatio !== null ? (
            <div className="museum-retain-bar">
              <span>代码近似留存 {Math.round(viz.retainedRatio * 100)}%</span>
              <div><i style={{ width: `${Math.round(viz.retainedRatio * 100)}%` }} /></div>
            </div>
          ) : null}
        </div>
      );
    }

    case 'memory': {
      return (
        <div className="museum-memory-months" aria-label="12 个月记忆状态">
          <div className="museum-month-tokens">
            {viz.months.map((st, i) => (
              <span key={i} className={`museum-month-token st-${st}`}>{st === 'dark' ? '暗' : i + 1}</span>
            ))}
          </div>
          <p className="museum-viz-footnote">写下 · 暗卡 · 留白</p>
        </div>
      );
    }

    case 'persona':
      return null;
  }
}
