(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SchedulerEngineFactory = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STRIDE_CONST = 10000;
  const TIMELINE_MAX = 16;

  function buildUrn(entries) {
    const sorted = entries
      .filter(e => e.active && e.tickets > 0)
      .sort((a, b) => b.tickets - a.tickets);

    let cursor = 1;
    const segments = sorted.map(item => {
      const start = cursor;
      const end = cursor + item.tickets - 1;
      cursor = end + 1;
      return { ...item, start, end };
    });

    return { segments, total: cursor - 1 };
  }

  function drawFromUrn(urn, rng) {
    if (urn.total <= 0 || urn.segments.length === 0) {
      return { drawn: null, winner: null, steps: 0 };
    }
    const raw = rng();
    const clamped = raw >= 1 ? 0.999999999 : raw < 0 ? 0 : raw;
    const drawn = Math.floor(clamped * urn.total) + 1;

    for (let i = 0; i < urn.segments.length; i++) {
      if (drawn <= urn.segments[i].end) {
        return { drawn, winner: urn.segments[i], steps: i + 1 };
      }
    }
    const last = urn.segments[urn.segments.length - 1];
    return { drawn, winner: last, steps: urn.segments.length };
  }

  function createSchedulerEngine(options = {}) {
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;

    const state = {
      view: 1,
      quantums: 0,
      pages: [
        { id: 'A', name: 'Página A', tickets: 100, active: true, lotteryWins: 0, strideWins: 0, pass: 0 },
        { id: 'B', name: 'Página B', tickets: 50,  active: true, lotteryWins: 0, strideWins: 0, pass: 0 },
        { id: 'C', name: 'Página C', tickets: 250, active: true, lotteryWins: 0, strideWins: 0, pass: 0 }
      ],
      urn1: { drawn: null, winnerId: null, steps: 0 },
      lotteryTimeline: [],
      strideTimeline: [],

      serverUsers: [
        {
          id: 'prod',
          name: 'Produção / Admin',
          quotaPct: 50,
          inflated: false,
          wins: 0,
          baseWorkloads: [
            { id: 'w1', name: 'Nginx Ingress', tickets: 200, active: true },
            { id: 'w2', name: 'PostgreSQL DB', tickets: 300, active: true }
          ],
          workloads: [
            { id: 'w1', name: 'Nginx Ingress', tickets: 200, active: true },
            { id: 'w2', name: 'PostgreSQL DB', tickets: 300, active: true }
          ]
        },
        {
          id: 'ana',
          name: 'Dev Ana',
          quotaPct: 30,
          inflated: false,
          wins: 0,
          baseWorkloads: [
            { id: 'w3', name: 'API Backend', tickets: 150, active: true },
            { id: 'w4', name: 'Worker Redis', tickets: 150, active: true }
          ],
          workloads: [
            { id: 'w3', name: 'API Backend', tickets: 150, active: true },
            { id: 'w4', name: 'Worker Redis', tickets: 150, active: true }
          ]
        },
        {
          id: 'carlos',
          name: 'Dev Carlos',
          quotaPct: 20,
          inflated: false,
          wins: 0,
          baseWorkloads: [
            { id: 'w5', name: 'Script ETL', tickets: 100, active: true }
          ],
          workloads: [
            { id: 'w5', name: 'Script ETL', tickets: 100, active: true }
          ]
        }
      ],
      urn2: { drawn: null, winnerUserId: null, winnerUserName: null, winnerWorkload: null, steps: 0 },
      serverTimeline: []
    };

    function resetCounters() {
      state.quantums = 0;
      if (state.view === 1) {
        state.pages.forEach(p => {
          p.lotteryWins = 0;
          p.strideWins = 0;
          p.pass = 0;
        });
        state.urn1 = { drawn: null, winnerId: null, steps: 0 };
        state.lotteryTimeline = [];
        state.strideTimeline = [];
      } else {
        state.serverUsers.forEach(u => { u.wins = 0; });
        state.urn2 = { drawn: null, winnerUserId: null, winnerUserName: null, winnerWorkload: null, steps: 0 };
        state.serverTimeline = [];
      }
    }

    function stepView1Once() {
      const urn = buildUrn(
        state.pages.map(p => ({ id: p.id, name: p.name, tickets: p.tickets, active: p.active }))
      );
      if (urn.total <= 0) return;

      // 1. Lottery (vetor decrescente)
      const res = drawFromUrn(urn, rng);
      const lotPage = state.pages.find(p => p.id === res.winner.id);
      if (lotPage) {
        lotPage.lotteryWins++;
        state.urn1 = { drawn: res.drawn, winnerId: lotPage.id, steps: res.steps, total: urn.total };
        state.lotteryTimeline.push(lotPage.id);
        if (state.lotteryTimeline.length > TIMELINE_MAX) state.lotteryTimeline.shift();
      }

      // 2. Stride (apenas Páginas ativas)
      const activePages = state.pages.filter(p => p.active && p.tickets > 0);
      if (activePages.length > 0) {
        let strPage = activePages[0];
        for (let i = 1; i < activePages.length; i++) {
          if (activePages[i].pass < strPage.pass) {
            strPage = activePages[i];
          }
        }
        strPage.pass += Math.round(STRIDE_CONST / strPage.tickets);
        strPage.strideWins++;
        state.strideTimeline.push(strPage.id);
        if (state.strideTimeline.length > TIMELINE_MAX) state.strideTimeline.shift();
      }

      state.quantums++;
    }

    function stepView2Once() {
      const userEntries = state.serverUsers.map(u => ({
        id: u.id,
        name: u.name,
        tickets: u.quotaPct * 10,
        active: u.workloads.some(w => w.active && w.tickets > 0)
      }));

      const globalUrn = buildUrn(userEntries);
      if (globalUrn.total <= 0) return;

      const globalRes = drawFromUrn(globalUrn, rng);
      const user = state.serverUsers.find(u => u.id === globalRes.winner.id);
      if (!user) return;

      const localUrn = buildUrn(
        user.workloads.map(w => ({ id: w.id, name: w.name, tickets: w.tickets, active: w.active }))
      );
      const localRes = drawFromUrn(localUrn, rng);

      user.wins++;
      state.quantums++;
      state.urn2 = {
        drawn: globalRes.drawn,
        winnerUserId: user.id,
        winnerUserName: user.name,
        winnerWorkload: localRes.winner ? localRes.winner.name : '—',
        steps: globalRes.steps,
        total: globalUrn.total
      };

      state.serverTimeline.push(user.id);
      if (state.serverTimeline.length > TIMELINE_MAX) state.serverTimeline.shift();
    }

    function step(count = 1) {
      for (let i = 0; i < count; i++) {
        if (state.view === 1) stepView1Once();
        else stepView2Once();
      }
      return snapshot();
    }

    function dispatch(cmd) {
      switch (cmd.type) {
        case 'SWITCH_VIEW': {
          state.view = cmd.view;
          resetCounters();
          break;
        }
        case 'RESET': {
          resetCounters();
          break;
        }
        case 'ADJUST_TICKETS': {
          const page = state.pages.find(p => p.id === cmd.id);
          if (page) {
            page.tickets = Math.min(2000, Math.max(25, page.tickets + cmd.delta));
            resetCounters();
          }
          break;
        }
        case 'TOGGLE_PAGE': {
          const page = state.pages.find(p => p.id === cmd.id);
          if (page) {
            const wasBlocked = !page.active;
            page.active = !page.active;
            if (wasBlocked && page.active) {
              const otherActivePasses = state.pages
                .filter(p => p.active && p.id !== page.id)
                .map(p => p.pass);
              if (otherActivePasses.length > 0) {
                page.pass = Math.min(...otherActivePasses);
              }
            }
          }
          break;
        }
        case 'TOGGLE_INFLATION': {
          const user = state.serverUsers.find(u => u.id === cmd.userId);
          if (user) {
            user.inflated = !user.inflated;
            user.workloads = user.inflated
              ? [
                  ...user.baseWorkloads.map(w => ({ ...w })),
                  { id: `${user.id}-inf1`, name: 'Job Inflacionado #1', tickets: 1000, active: true },
                  { id: `${user.id}-inf2`, name: 'Job Inflacionado #2', tickets: 1000, active: true },
                  { id: `${user.id}-inf3`, name: 'Job Inflacionado #3', tickets: 1000, active: true },
                  { id: `${user.id}-inf4`, name: 'Job Inflacionado #4', tickets: 1000, active: true }
                ]
              : user.baseWorkloads.map(w => ({ ...w }));
          }
          break;
        }
        case 'TOGGLE_WORKLOAD': {
          const user = state.serverUsers.find(u => u.id === cmd.userId);
          if (user) {
            const w = user.workloads.find(item => item.id === cmd.workloadId);
            if (w) w.active = !w.active;
          }
          break;
        }
        default:
          break;
      }
      return snapshot();
    }

    function snapshot() {
      const q = state.quantums;
      const activeTicketsTotal = state.pages.filter(p => p.active).reduce((s, p) => s + p.tickets, 0);

      const pagesSnap = state.pages.map(p => {
        const stride = Math.round(STRIDE_CONST / Math.max(1, p.tickets));
        const idealPct = p.active && activeTicketsTotal > 0 ? (p.tickets / activeTicketsTotal) * 100 : 0;
        const lotteryPct = q > 0 ? (p.lotteryWins / q) * 100 : 0;
        const stridePct = q > 0 ? (p.strideWins / q) * 100 : 0;
        return { ...p, stride, idealPct, lotteryPct, stridePct };
      });

      const strideOrder = [...pagesSnap].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.pass - b.pass || a.id.localeCompare(b.id);
      });

      const urn1 = buildUrn(state.pages.map(p => ({ id: p.id, name: p.name, tickets: p.tickets, active: p.active })));

      const activeQuotaTotal = state.serverUsers
        .filter(u => u.workloads.some(w => w.active))
        .reduce((s, u) => s + u.quotaPct, 0);

      const usersSnap = state.serverUsers.map(u => {
        const activeLocalTickets = u.workloads.filter(w => w.active).reduce((s, w) => s + w.tickets, 0);
        const hasActive = activeLocalTickets > 0;
        const idealPct = hasActive && activeQuotaTotal > 0 ? (u.quotaPct / activeQuotaTotal) * 100 : 0;
        const actualPct = q > 0 ? (u.wins / q) * 100 : 0;
        const workloads = [...u.workloads]
          .sort((a, b) => b.tickets - a.tickets)
          .map(w => ({
            ...w,
            effectivePct: w.active && activeLocalTickets > 0 ? (w.tickets / activeLocalTickets) * u.quotaPct : 0
          }));

        return {
          id: u.id,
          name: u.name,
          quotaPct: u.quotaPct,
          inflated: u.inflated,
          wins: u.wins,
          activeLocalTickets,
          idealPct,
          actualPct,
          workloads
        };
      });

      const urn2 = buildUrn(
        state.serverUsers.map(u => ({
          id: u.id,
          name: u.name,
          tickets: u.quotaPct * 10,
          active: u.workloads.some(w => w.active && w.tickets > 0)
        }))
      );

      return {
        view: state.view,
        quantums: q,
        pages: pagesSnap,
        strideOrder,
        urn1,
        urn1Draw: { ...state.urn1 },
        lotteryTimeline: [...state.lotteryTimeline],
        strideTimeline: [...state.strideTimeline],
        serverUsers: usersSnap,
        urn2,
        urn2Draw: { ...state.urn2 },
        serverTimeline: [...state.serverTimeline]
      };
    }

    return { step, dispatch, snapshot };
  }

  return { createSchedulerEngine, STRIDE_CONST, TIMELINE_MAX };
});
