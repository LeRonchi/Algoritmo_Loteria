# Simulador Interativo: Escalonamento Proporcional (Lottery vs. Stride)

Aplicação web interativa e **100% offline** desenvolvida para seminários de **Sistemas Operacionais**, demonstrando na prática o funcionamento do **Lottery Scheduling** (escalonamento probabilístico baseado em bilhetes) comparado ao **Stride Scheduling** (escalonamento determinístico), além da hierarquia de **Moedas (*Currencies*)** em servidores multi-usuário.

> Referência acadêmica: Carl A. Waldspurger & William E. Weihl — *Lottery Scheduling: Flexible Proportional-Share Resource Management* (OSDI, 1994) e *Stride Scheduling: Deterministic Proportional-Share Response-Time Management* (MIT/LCS/TM-528, 1995).

---

## Principais Funcionalidades

### 1. Aba `[1] Algoritmos em Ação` (Páginas: Lottery vs. Stride)
- **Vetor de Busca Ordenado Decrescentemente (`Maior → Menor Tickets`)**: Antes de cada sorteio, as Páginas ativas são ordenadas do maior para o menor detentor de bilhetes, reduzindo o número médio de comparações na busca linear e exibindo a telemetria em tempo real (`1ª verificação`, `2ª verificação`, etc.).
- **Bloqueio de Página ao Vivo (`● Ativa` / `✕ Bloqueada`)**: Permite simular bloqueios por I/O mesmo durante a execução contínua (`1x`, `3x`, `10x`), recalculando instantaneamente a probabilidade efetiva entre as Páginas prontas e pulando Páginas bloqueadas no Stride.
- **Urna Proporcional + Fita de Execução da CPU**: Agulha animada apontando para o bilhete sorteado conectada às trilhas paralelas dos últimos **16 quanta** executados pelo **Lottery** e pelo **Stride**.
- **Comparação Estatística Lado a Lado**: Gráfico SVG de barras agrupadas (`Meta Ideal %`, `Lottery %`, `Stride %`) ao lado da tabela em tempo real do Stride (`Stride = 10.000 / Tickets` e `Pass Atual`).

### 2. Aba `[2] Servidor Multi-Usuário` (Hierarquia de Moedas / *Currencies*)
- **Despacho Hierárquico em 2 Etapas**: Primeiro sorteia a cota global garantida de cada usuário (`Produção / Admin 50%`, `Dev Ana 30%`, `Dev Carlos 20%`) e, em seguida, resolve a carga vencedora dentro da moeda local daquele usuário.
- **Prova de Isolamento contra Inflação**: O botão **`Simular Inflação de Tickets (4× 1.000 tkts)`** funciona ao vivo durante o sorteio contínuo e comprova visualmente que criar milhares de tickets locais apenas subdivide a fatia do próprio usuário, sem roubar CPU dos demais.

---

## Estrutura do Projeto

```text
├── index.html          # Estrutura semântica das duas visões e barra de transporte unificada
├── styles.css          # Tokens editoriais de alto contraste calibrados para projetor
├── scheduler-engine.js # Motor puro e determinístico (createSchedulerEngine) compatível com Browser e Node.js
├── app.js              # Projeção visual (LotteryUrnView, BarChartRenderer, TimelineTrack, CardDeckView, TransportController)
├── engine.test.js      # Suíte de testes automatizados (node --test, zero dependências)
└── README.md           # Documentação do projeto
```

---

## Como Executar

Nenhuma instalação, bundler ou conexão com a internet é necessária:

1. Clone ou baixe este repositório:
   ```bash
   git clone https://github.com/LeRonchi/lottery-stride-simulator.git
   cd lottery-stride-simulator
   ```
2. Abra o arquivo `index.html` diretamente em qualquer navegador moderno (Chrome, Edge, Firefox ou Brave).

### Atalhos de Teclado para Apresentação
| Tecla | Ação |
| :--- | :--- |
| `Espaço` | Avança `+1 Quantum` |
| `Enter` | Avança `+25 Quanta` |
| `P` | Inicia ou pausa o `Play Contínuo` |
| `1` / `2` | Alterna entre **Algoritmos em Ação** e **Servidor Multi-Usuário** |
| `R` | Reseta os contadores da aba atual |


### Executar Testes Automatizados (Opcional)
Se tiver o Node.js instalado, valide todas as invariantes matemáticas do motor sem dependências externas:
```bash
node --test engine.test.js
```
