(() => {
  'use strict';

  const { createSchedulerEngine, TIMELINE_MAX } = window.SchedulerEngineFactory;
  const SPEED_DELAYS = { 1: 750, 3: 260, 10: 85 };

  const SchedulerEngine = createSchedulerEngine({ rng: Math.random });

  /* ========================================================================
     MAPA DE APRESENTAÇÃO (Cores & Siglas isoladas da matemática do motor)
     ======================================================================== */
  const THEME_MAP = {
    pages: {
      A: { shortLabel: 'A', color: '#1D4ED8' },
      B: { shortLabel: 'B', color: '#B45309' },
      C: { shortLabel: 'C', color: '#047857' }
    },
    users: {
      prod:   { shortLabel: 'PR', color: '#1D4ED8' },
      ana:    { shortLabel: 'AN', color: '#B45309' },
      carlos: { shortLabel: 'CA', color: '#047857' }
    }
  };

  /* ========================================================================
     MÓDULO 2: LotteryUrnView (Projeção SVG/DOM da urna proporcional)
     ======================================================================== */
  const LotteryUrnView = {
    render(containerEl, urn, drawResult, themeDictionary, useWideLabel = false) {
      if (!containerEl) return;
      if (urn.total <= 0) {
        containerEl.innerHTML = `<div class="urn-bar" style="align-items:center;justify-content:center;font-weight:800;">Todas as entidades estão bloqueadas (0 tickets ativos)</div>`;
        return;
      }

      let needleHtml = '';
      if (drawResult && drawResult.drawn !== null && drawResult.winnerId) {
        const theme = themeDictionary[drawResult.winnerId] || { shortLabel: drawResult.winnerId };
        const pct = Math.min(97, Math.max(3, ((drawResult.drawn - 0.5) / urn.total) * 100));
        needleHtml = `
          <div class="urn-needle" style="left:${pct.toFixed(2)}%">
            <span class="urn-needle-badge">#${drawResult.drawn} → ${theme.shortLabel}</span>
            <span class="urn-needle-stem"></span>
          </div>
        `;
      }

      const barHtml = urn.segments.map(seg => {
        const theme = themeDictionary[seg.id] || { shortLabel: seg.id, color: '#1D4ED8' };
        const wPct = (seg.tickets / urn.total) * 100;
        const displayName = (wPct >= 32 && useWideLabel) ? seg.name : theme.shortLabel;
        const label = wPct >= 14 ? `${displayName} (${wPct.toFixed(0)}%)` : theme.shortLabel;
        return `<div class="urn-segment" style="width:${wPct}%;background:${theme.color}">${label}</div>`;
      }).join('');

      const rangesHtml = urn.segments.map((seg, idx) => {
        const theme = themeDictionary[seg.id] || { color: '#1D4ED8' };
        return `
          <div class="urn-range-chip">
            <span style="color:${theme.color}">${idx + 1}º ${seg.name}:</span> [${seg.start}–${seg.end}] (${seg.tickets} tkts)
          </div>
        `;
      }).join('');

      containerEl.innerHTML = `
        ${needleHtml}
        <div class="urn-bar">${barHtml}</div>
        <div class="urn-ranges-row">${rangesHtml}</div>
      `;
    }
  };

  /* ========================================================================
     MÓDULO 3: BarChartRenderer (Gráfico SVG agrupado de alto contraste)
     ======================================================================== */
  const BarChartRenderer = {
    render(containerEl, { categories, series }) {
      if (!containerEl) return;

      const W = 760;
      const H = 285;
      const padL = 56;
      const padR = 20;
      const padT = 44;
      const padB = 46;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const legendHtml = series.map((s, idx) => {
        const x = padL + idx * 270;
        return `
          <rect x="${x}" y="10" width="16" height="16" rx="4" fill="${s.color}" stroke="${s.stroke || s.color}" stroke-width="1.5" />
          <text x="${x + 24}" y="23" font-size="15" font-weight="800" fill="#0F172A">${s.label}</text>
        `;
      }).join('');

      const gridTicks = [0, 25, 50, 75, 100];
      const gridHtml = gridTicks.map(val => {
        const y = padT + plotH - (val / 100) * plotH;
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${val === 0 ? '#0F172A' : '#E2E8F0'}" stroke-width="${val === 0 ? 2 : 1.5}" />
          <text x="${padL - 10}" y="${y + 5}" text-anchor="end" font-family="ui-monospace, monospace" font-size="14" font-weight="800" fill="#475569">${val}%</text>
        `;
      }).join('');

      const groupW = plotW / categories.length;
      const barW = Math.min(48, (groupW - 36) / series.length);

      const groupsHtml = categories.map((cat, cIdx) => {
        const centerX = padL + groupW * (cIdx + 0.5);
        const totalBarsW = series.length * barW + (series.length - 1) * 8;
        const startX = centerX - totalBarsW / 2;

        const bars = series.map((s, sIdx) => {
          const val = Math.max(0, Math.min(100, s.values[cIdx] || 0));
          const bH = (val / 100) * plotH;
          const x = startX + sIdx * (barW + 8);
          const y = padT + plotH - bH;
          const fill = Array.isArray(s.barColors) ? s.barColors[cIdx] : s.color;

          return `
            <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, bH)}" rx="6" fill="${fill}" stroke="${s.stroke || fill}" stroke-width="1.5" />
            <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="14" font-weight="800" fill="#0F172A">${val.toFixed(1)}%</text>
          `;
        }).join('');

        return `
          ${bars}
          <text x="${centerX}" y="${H - 14}" text-anchor="middle" font-size="17" font-weight="800" fill="#0F172A">${cat}</text>
        `;
      }).join('');

      containerEl.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" role="img" aria-label="Gráfico de barras comparativo">
          ${legendHtml}
          ${gridHtml}
          ${groupsHtml}
        </svg>
      `;
    }
  };

  /* ========================================================================
     MÓDULO 4: TimelineTrack (Fita de 16 quanta)
     ======================================================================== */
  const TimelineTrack = {
    render(containerEl, ids, themeDictionary) {
      if (!containerEl) return;
      let html = '';
      for (let i = 0; i < TIMELINE_MAX; i++) {
        const id = ids[i];
        if (id) {
          const theme = themeDictionary[id] || { shortLabel: id, color: '#1D4ED8' };
          const isLatest = i === ids.length - 1;
          html += `<div class="slot-filled ${isLatest ? 'is-latest' : ''}" style="background:${theme.color}">${theme.shortLabel}</div>`;
        } else {
          html += `<div class="slot-empty"></div>`;
        }
      }
      containerEl.innerHTML = html;
    }
  };

  /* ========================================================================
     MÓDULO 5 (PROFUNDO): CardDeckView (Candidato 2)
     Colapsa montagem, cache de referências DOM, patching direto (sem
     querySelector repetido) e listeners locais por região de UI.
     ======================================================================== */
  const CardDeckView = (() => {
    const pageRefs = new Map();
    const userRefs = new Map();

    function mountPages(containerEl, initialPages, onCommand) {
      containerEl.innerHTML = '';
      pageRefs.clear();

      initialPages.forEach(p => {
        const theme = THEME_MAP.pages[p.id];
        const card = document.createElement('article');
        card.className = 'page-card';
        card.innerHTML = `
          <div class="card-top-row">
            <div class="page-identity">
              <div class="page-avatar" style="background:${theme.color}">${p.id}</div>
              <div>
                <h2 class="page-name">${p.name}</h2>
                <div class="page-chance" style="color:${theme.color}"></div>
              </div>
            </div>
            <button type="button" class="status-toggle active" data-cmd="TOGGLE_PAGE" data-id="${p.id}">● Ativa</button>
          </div>
          <div class="ticket-stepper-row">
            <div class="ticket-metric">
              <span class="ticket-number tabular-nums">${p.tickets}</span>
              <span class="ticket-unit">tickets</span>
            </div>
            <div class="stepper-btns">
              <button type="button" class="step-btn" data-cmd="ADJUST_TICKETS" data-id="${p.id}" data-delta="-25">-25</button>
              <button type="button" class="step-btn" data-cmd="ADJUST_TICKETS" data-id="${p.id}" data-delta="25">+25</button>
            </div>
          </div>
        `;
        containerEl.appendChild(card);

        pageRefs.set(p.id, {
          card,
          chanceEl: card.querySelector('.page-chance'),
          statusBtn: card.querySelector('.status-toggle'),
          ticketsEl: card.querySelector('.ticket-number')
        });
      });

      containerEl.addEventListener('click', e => {
        const btn = e.target.closest('button[data-cmd]');
        if (!btn) return;
        if (e.detail !== 0) btn.blur();
        const type = btn.dataset.cmd;
        if (type === 'TOGGLE_PAGE') {
          onCommand({ type, id: btn.dataset.id });
        } else if (type === 'ADJUST_TICKETS') {
          onCommand({ type, id: btn.dataset.id, delta: Number(btn.dataset.delta) });
        }
      });
    }

    function updatePages(pagesSnap) {
      pagesSnap.forEach(p => {
        const ref = pageRefs.get(p.id);
        if (!ref) return;
        ref.card.classList.toggle('is-blocked', !p.active);
        ref.ticketsEl.textContent = p.tickets;
        ref.chanceEl.textContent = p.active
          ? `Chance Efetiva: ${p.idealPct.toFixed(1)}%`
          : 'Bloqueada (0.0% chance)';
        ref.statusBtn.className = `status-toggle ${p.active ? 'active' : 'blocked'}`;
        ref.statusBtn.textContent = p.active ? '● Ativa' : '✕ Bloqueada';
      });
    }

    function mountUsers(containerEl, initialUsers, onCommand) {
      containerEl.innerHTML = '';
      userRefs.clear();

      initialUsers.forEach(u => {
        const theme = THEME_MAP.users[u.id];
        const card = document.createElement('article');
        card.className = 'server-card';
        card.innerHTML = `
          <div class="server-header">
            <div>
              <h3 class="page-name">${u.name}</h3>
              <div class="workload-sub js-local-total"></div>
            </div>
            <div style="text-align:right">
              <div class="quota-big tabular-nums" style="color:${theme.color}">${u.quotaPct}%</div>
              <div class="eyebrow">Cota Global</div>
            </div>
          </div>
          <div class="workload-list"></div>
          <button type="button" class="btn-inflate" data-cmd="TOGGLE_INFLATION" data-user="${u.id}">
            Simular Inflação de Tickets (4× 1.000 tkts)
          </button>
        `;
        containerEl.appendChild(card);

        userRefs.set(u.id, {
          totalEl: card.querySelector('.js-local-total'),
          listEl: card.querySelector('.workload-list'),
          inflateBtn: card.querySelector('.btn-inflate'),
          color: theme.color
        });
      });

      containerEl.addEventListener('click', e => {
        const btn = e.target.closest('button[data-cmd]');
        if (!btn) return;
        if (e.detail !== 0) btn.blur();
        const type = btn.dataset.cmd;
        if (type === 'TOGGLE_INFLATION') {
          onCommand({ type, userId: btn.dataset.user });
        } else if (type === 'TOGGLE_WORKLOAD') {
          onCommand({ type, userId: btn.dataset.user, workloadId: btn.dataset.wid });
        }
      });
    }

    function updateUsers(usersSnap) {
      usersSnap.forEach(u => {
        const ref = userRefs.get(u.id);
        if (!ref) return;

        ref.totalEl.textContent = `Moeda Local Ativa: ${u.activeLocalTickets.toLocaleString('pt-BR')} tkts`;
        ref.inflateBtn.classList.toggle('is-inflated', u.inflated);
        ref.inflateBtn.textContent = u.inflated
          ? '↺ Restaurar Cargas Normais'
          : 'Simular Inflação de Tickets (4× 1.000 tkts)';

        const prevScroll = ref.listEl.scrollTop;
        ref.listEl.innerHTML = u.workloads.map(w => `
          <div class="workload-item ${w.active ? '' : 'is-blocked'}">
            <div>
              <div class="workload-name">${w.name}</div>
              <div class="workload-sub">${w.tickets.toLocaleString('pt-BR')} tkts locais</div>
            </div>
            <div class="workload-right">
              <span class="workload-pct tabular-nums" style="color:${ref.color}">${w.effectivePct.toFixed(1)}%</span>
              <button type="button" class="mini-toggle" data-cmd="TOGGLE_WORKLOAD" data-user="${u.id}" data-wid="${w.id}">
                ${w.active ? 'Ativo' : 'Bloq.'}
              </button>
            </div>
          </div>
        `).join('');
        ref.listEl.scrollTop = prevScroll;
      });
    }

    return { mountPages, updatePages, mountUsers, updateUsers };
  })();

  /* ========================================================================
     MÓDULO 6: TransportController (Barra de transporte única - Candidato 3)
     ======================================================================== */
  const TransportController = {
    timerId: null,
    speed: 1,

    isPlaying() {
      return this.timerId !== null;
    },

    togglePlay() {
      if (this.isPlaying()) this.pause();
      else this.play();
      this.syncPlayButton();
    },

    play() {
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = setInterval(() => {
        projectSnapshot(SchedulerEngine.step(1));
      }, SPEED_DELAYS[this.speed]);
    },

    pause() {
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
    },

    setSpeed(mult) {
      this.speed = mult;
      document.querySelectorAll('.speed-btn').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.speed) === mult);
      });
      if (this.isPlaying()) this.play();
    },

    syncPlayButton() {
      const btn = document.getElementById('btn-play');
      if (!btn) return;
      const playing = this.isPlaying();
      btn.classList.toggle('is-playing', playing);
      btn.textContent = playing ? '⏸ Pausar' : '▶ Play Contínuo';
    },

    step(count) {
      projectSnapshot(SchedulerEngine.step(count));
    },

    reset() {
      this.pause();
      this.syncPlayButton();
      projectSnapshot(SchedulerEngine.dispatch({ type: 'RESET' }));
    },

    switchView(viewNum) {
      this.pause();
      this.syncPlayButton();
      const snap = SchedulerEngine.dispatch({ type: 'SWITCH_VIEW', view: viewNum });

      document.getElementById('view-1').classList.toggle('hidden', viewNum !== 1);
      document.getElementById('view-2').classList.toggle('hidden', viewNum !== 2);

      document.querySelectorAll('.tab-btn').forEach(btn => {
        const active = Number(btn.dataset.view) === viewNum;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      projectSnapshot(snap);
    }
  };

  /* ========================================================================
     PROJEÇÃO PASSIVA DE SNAPSHOTS PARA O DOM
     ======================================================================== */
  function handleEngineCommand(cmd) {
    projectSnapshot(SchedulerEngine.dispatch(cmd));
  }

  function projectSnapshot(snap) {
    document.getElementById('global-quantum-counter').textContent = `#${String(snap.quantums).padStart(3, '0')}`;

    if (snap.view === 1) {
      CardDeckView.updatePages(snap.pages);

      LotteryUrnView.render(
        document.getElementById('urn-1-mount'),
        snap.urn1,
        snap.urn1Draw,
        THEME_MAP.pages,
        false
      );

      const tel1 = document.getElementById('urn-1-telemetry');
      if (snap.urn1Draw.drawn && snap.urn1Draw.winnerId) {
        tel1.textContent = `Sorteado #${snap.urn1Draw.drawn}/${snap.urn1Draw.total} → Página ${snap.urn1Draw.winnerId} (${snap.urn1Draw.steps}ª verificação)`;
      } else {
        tel1.textContent = `Urna pronta: 1 a ${snap.urn1.total} tickets ativos`;
      }

      TimelineTrack.render(document.getElementById('timeline-lottery'), snap.lotteryTimeline, THEME_MAP.pages);
      TimelineTrack.render(document.getElementById('timeline-stride'), snap.strideTimeline, THEME_MAP.pages);

      BarChartRenderer.render(document.getElementById('chart-1-mount'), {
        categories: snap.pages.map(p => p.name),
        series: [
          {
            label: 'Meta Ideal (%)',
            color: '#CBD5E1',
            stroke: '#64748B',
            values: snap.pages.map(p => p.idealPct)
          },
          {
            label: 'Lottery (%)',
            color: '#0F172A',
            values: snap.pages.map(p => p.lotteryPct)
          },
          {
            label: 'Stride (%)',
            color: '#1D4ED8',
            values: snap.pages.map(p => p.stridePct)
          }
        ]
      });

      document.getElementById('stride-tbody').innerHTML = snap.strideOrder.map((p, idx) => {
        const theme = THEME_MAP.pages[p.id];
        const isNext = p.active && idx === 0;
        return `
          <tr class="${!p.active ? 'is-blocked-row' : isNext ? 'is-next' : ''}">
            <td>
              <span class="dot" style="background:${theme.color};margin-right:8px;vertical-align:middle"></span>
              ${p.name}
              ${isNext ? '<span class="next-tag">Próxima</span>' : ''}
              ${!p.active ? '<span class="next-tag" style="background:#B91C1C">Bloq.</span>' : ''}
            </td>
            <td class="num">${p.tickets}</td>
            <td class="num">${p.stride}</td>
            <td class="num" style="color:${isNext ? theme.color : 'inherit'}">${p.pass}</td>
          </tr>
        `;
      }).join('');
    } else {
      CardDeckView.updateUsers(snap.serverUsers);

      LotteryUrnView.render(
        document.getElementById('urn-2-mount'),
        snap.urn2,
        snap.urn2Draw.drawn ? { drawn: snap.urn2Draw.drawn, winnerId: snap.urn2Draw.winnerUserId } : null,
        THEME_MAP.users,
        true
      );

      const tel2 = document.getElementById('urn-2-telemetry');
      if (snap.urn2Draw.drawn && snap.urn2Draw.winnerUserName) {
        tel2.textContent = `#${snap.urn2Draw.drawn}/${snap.urn2Draw.total} → ${snap.urn2Draw.winnerUserName} → ${snap.urn2Draw.winnerWorkload} (${snap.urn2Draw.steps}ª verif.)`;
      } else {
        tel2.textContent = `Urna Global: 1 a ${snap.urn2.total} tickets`;
      }

      TimelineTrack.render(document.getElementById('timeline-server'), snap.serverTimeline, THEME_MAP.users);

      BarChartRenderer.render(document.getElementById('chart-2-mount'), {
        categories: snap.serverUsers.map(u => u.name),
        series: [
          {
            label: 'Cota Global Garantida (%)',
            color: '#CBD5E1',
            stroke: '#64748B',
            values: snap.serverUsers.map(u => u.idealPct)
          },
          {
            label: 'CPU Real Recebida (%)',
            color: '#1D4ED8',
            barColors: snap.serverUsers.map(u => THEME_MAP.users[u.id].color),
            values: snap.serverUsers.map(u => u.actualPct)
          }
        ]
      });
    }
  }

  /* ========================================================================
     LISTENERS DA BARRA DE TRANSPORTE & ATALHOS DE TECLADO
     ======================================================================== */
  function bindControls() {
    const headerEl = document.querySelector('.site-header');
    if (headerEl) {
      headerEl.addEventListener('click', e => {
        const btn = e.target.closest('[data-action="switch-view"]');
        if (!btn) return;
        if (e.detail !== 0) btn.blur();
        TransportController.switchView(Number(btn.dataset.view));
      });
    }

    const controlBarEl = document.querySelector('.control-bar');
    if (controlBarEl) {
      controlBarEl.addEventListener('click', e => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        if (e.detail !== 0) btn.blur();

        const action = btn.dataset.action;
        if (action === 'toggle-play') TransportController.togglePlay();
        else if (action === 'set-speed') TransportController.setSpeed(Number(btn.dataset.speed));
        else if (action === 'step') TransportController.step(Number(btn.dataset.steps));
        else if (action === 'reset') TransportController.reset();
      });
    }
  }

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;

    if (e.key === '1') TransportController.switchView(1);
    else if (e.key === '2') TransportController.switchView(2);
    else if (e.key === ' ') {
      e.preventDefault();
      TransportController.step(1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      TransportController.step(25);
    } else if (e.key === 'p' || e.key === 'P') {
      TransportController.togglePlay();
    } else if (e.key === 'r' || e.key === 'R') {
      TransportController.reset();
    }
  });

  window.addEventListener('DOMContentLoaded', () => {
    bindControls();
    const initialSnap = SchedulerEngine.snapshot();
    CardDeckView.mountPages(document.getElementById('pages-cards-grid'), initialSnap.pages, handleEngineCommand);
    CardDeckView.mountUsers(document.getElementById('server-users-grid'), initialSnap.serverUsers, handleEngineCommand);
    projectSnapshot(initialSnap);
  });
})();
