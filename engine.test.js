'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSchedulerEngine } = require('./scheduler-engine.js');

function createSeededRng(seed = 42) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('Vetor ordenado decrescentemente reduz verificações na busca linear', () => {
  const engine = createSchedulerEngine({ rng: () => 0.1 });
  const snap = engine.step(1);

  // Página C (250 tkts) vem primeiro: [1..250], drawn = 41 -> 1ª verificação
  assert.equal(snap.urn1.segments[0].id, 'C');
  assert.equal(snap.urn1.segments[1].id, 'A');
  assert.equal(snap.urn1.segments[2].id, 'B');
  assert.equal(snap.urn1Draw.winnerId, 'C');
  assert.equal(snap.urn1Draw.steps, 1);
});

test('Stride Scheduling distribui quanta deterministicamente na proporção exata (5 : 2 : 1)', () => {
  const engine = createSchedulerEngine({ rng: createSeededRng(123) });
  // Tickets iniciais: C=250, A=100, B=50 (Total = 400 -> proporção 5/8, 2/8, 1/8)
  // Em 800 quanta, o Stride deve acertar exatamente 500, 200 e 100
  const snap = engine.step(800);

  const pageC = snap.pages.find(p => p.id === 'C');
  const pageA = snap.pages.find(p => p.id === 'A');
  const pageB = snap.pages.find(p => p.id === 'B');

  assert.equal(pageC.strideWins, 500);
  assert.equal(pageA.strideWins, 200);
  assert.equal(pageB.strideWins, 100);
});

test('Bloqueio e desbloqueio de página sincroniza Pass sem rajada artificial', () => {
  const engine = createSchedulerEngine({ rng: createSeededRng(7) });
  engine.step(40);

  // Bloqueia Página B e avança 100 quanta
  engine.dispatch({ type: 'TOGGLE_PAGE', id: 'B' });
  const midSnap = engine.step(100);
  const winsWhileBlocked = midSnap.pages.find(p => p.id === 'B').strideWins;

  // Reativa Página B: seu Pass deve alinhar ao menor Pass ativo
  const afterUnblock = engine.dispatch({ type: 'TOGGLE_PAGE', id: 'B' });
  const activePasses = afterUnblock.pages.filter(p => p.active).map(p => p.pass);
  const pageB = afterUnblock.pages.find(p => p.id === 'B');

  assert.equal(pageB.pass, Math.min(...activePasses));
  assert.equal(pageB.strideWins, winsWhileBlocked);
});

test('Hierarquia de Moedas (Currencies): inflação local não rouba cota global de outros usuários', () => {
  const engine = createSchedulerEngine({ rng: createSeededRng(99) });
  engine.dispatch({ type: 'SWITCH_VIEW', view: 2 });

  // Dev Carlos (20% cota global) inflaciona tickets locais (+4.000 tickets)
  engine.dispatch({ type: 'TOGGLE_INFLATION', userId: 'carlos' });
  const snap = engine.step(2000);

  const prod = snap.serverUsers.find(u => u.id === 'prod');
  const ana = snap.serverUsers.find(u => u.id === 'ana');
  const carlos = snap.serverUsers.find(u => u.id === 'carlos');

  assert.equal(carlos.activeLocalTickets, 4100);
  assert.ok(Math.abs(prod.actualPct - 50) < 2.5, `Esperado ~50%, obtido ${prod.actualPct}`);
  assert.ok(Math.abs(ana.actualPct - 30) < 2.5, `Esperado ~30%, obtido ${ana.actualPct}`);
  assert.ok(Math.abs(carlos.actualPct - 20) < 2.5, `Esperado ~20%, obtido ${carlos.actualPct}`);
});

test('Exaustão de recursos: 0 tickets ativos não avança quantums nem falha', () => {
  const engine = createSchedulerEngine({ rng: createSeededRng(1) });
  engine.dispatch({ type: 'TOGGLE_PAGE', id: 'A' });
  engine.dispatch({ type: 'TOGGLE_PAGE', id: 'B' });
  engine.dispatch({ type: 'TOGGLE_PAGE', id: 'C' });

  const snap1 = engine.step(10);
  assert.equal(snap1.quantums, 0);
  assert.equal(snap1.urn1.total, 0);

  engine.dispatch({ type: 'SWITCH_VIEW', view: 2 });
  engine.dispatch({ type: 'TOGGLE_WORKLOAD', userId: 'prod', workloadId: 'w1' });
  engine.dispatch({ type: 'TOGGLE_WORKLOAD', userId: 'prod', workloadId: 'w2' });
  engine.dispatch({ type: 'TOGGLE_WORKLOAD', userId: 'ana', workloadId: 'w3' });
  engine.dispatch({ type: 'TOGGLE_WORKLOAD', userId: 'ana', workloadId: 'w4' });
  engine.dispatch({ type: 'TOGGLE_WORKLOAD', userId: 'carlos', workloadId: 'w5' });

  const snap2 = engine.step(10);
  assert.equal(snap2.quantums, 0);
  assert.equal(snap2.urn2.total, 0);
});

test('Desempate determinístico no Stride mantém ordem estável de Pass inicial', () => {
  const engine = createSchedulerEngine({ rng: () => 0.5 });
  const snap = engine.step(3);
  assert.deepEqual(snap.strideTimeline, ['A', 'B', 'C']);
});
