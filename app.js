const canvas = document.getElementById("flowCanvas");
const ctx = canvas.getContext("2d");

const sampleBtn = document.getElementById("sampleBtn");
const runBtn = document.getElementById("runBtn");
const stepBtn = document.getElementById("stepBtn");
const resetBtn = document.getElementById("resetBtn");

const nodeStat = document.getElementById("nodeStat");
const edgeStat = document.getElementById("edgeStat");
const flowStat = document.getElementById("flowStat");
const augStat = document.getElementById("augStat");
const pathList = document.getElementById("pathList");

const NODE_R = 16;

const state = {
  nodes: [],
  edges: [],
  nextId: 1,
  pendingNode: null,
  sourceId: null,
  sinkId: null,
  result: null,
  stepIndex: 0
};

function byId(id) {
  return state.nodes.find((n) => n.id === id) || null;
}

function addNode(x, y) {
  state.nodes.push({ id: state.nextId++, x, y });
}

function edgeKey(u, v) {
  return `${u}->${v}`;
}

function hasEdge(u, v) {
  return state.edges.some((e) => e.from === u && e.to === v);
}

function addEdge(u, v, capacity = null) {
  if (u === v || hasEdge(u, v)) return;
  const cap = capacity ?? Math.max(2, Math.floor(Math.random() * 12) + 2);
  state.edges.push({ from: u, to: v, capacity: cap });
}

function resetResult() {
  state.result = null;
  state.stepIndex = 0;
}

function findNode(x, y) {
  return state.nodes.find((n) => Math.hypot(n.x - x, n.y - y) <= NODE_R + 2) || null;
}

function toCanvas(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height
  };
}

function buildResidual() {
  const residual = new Map();
  state.edges.forEach((e) => {
    residual.set(edgeKey(e.from, e.to), e.capacity);
    if (!residual.has(edgeKey(e.to, e.from))) {
      residual.set(edgeKey(e.to, e.from), 0);
    }
  });
  return residual;
}

function bfsAugmentPath(residual, source, sink) {
  const queue = [source];
  const parent = new Map();
  parent.set(source, null);

  while (queue.length) {
    const u = queue.shift();
    if (u === sink) break;

    for (const node of state.nodes) {
      const v = node.id;
      if (parent.has(v)) continue;
      const cap = residual.get(edgeKey(u, v)) || 0;
      if (cap <= 0) continue;
      parent.set(v, u);
      queue.push(v);
    }
  }

  if (!parent.has(sink)) return null;

  const path = [];
  let cur = sink;
  while (cur !== null) {
    path.unshift(cur);
    cur = parent.get(cur);
  }

  let bottleneck = Infinity;
  for (let i = 0; i < path.length - 1; i += 1) {
    bottleneck = Math.min(bottleneck, residual.get(edgeKey(path[i], path[i + 1])) || 0);
  }

  return { path, bottleneck };
}

function computeMaxFlow() {
  if (!state.sourceId || !state.sinkId || state.sourceId === state.sinkId) {
    return null;
  }

  const residual = buildResidual();
  const augmentations = [];
  let maxFlow = 0;

  while (true) {
    const found = bfsAugmentPath(residual, state.sourceId, state.sinkId);
    if (!found) break;

    const { path, bottleneck } = found;
    maxFlow += bottleneck;

    for (let i = 0; i < path.length - 1; i += 1) {
      const u = path[i];
      const v = path[i + 1];
      residual.set(edgeKey(u, v), (residual.get(edgeKey(u, v)) || 0) - bottleneck);
      residual.set(edgeKey(v, u), (residual.get(edgeKey(v, u)) || 0) + bottleneck);
    }

    augmentations.push({ path, bottleneck });
    if (augmentations.length > 60) break;
  }

  return { maxFlow, augmentations };
}

function currentHighlightEdges() {
  if (!state.result || !state.result.augmentations.length) return new Set();
  const idx = Math.min(state.stepIndex, state.result.augmentations.length - 1);
  const aug = state.result.augmentations[idx];
  const set = new Set();
  for (let i = 0; i < aug.path.length - 1; i += 1) {
    set.add(edgeKey(aug.path[i], aug.path[i + 1]));
  }
  return set;
}

function drawBackground() {
  ctx.fillStyle = "#08141f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(95, 152, 205, 0.12)";
  for (let x = 0; x <= canvas.width; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function drawArrow(x1, y1, x2, y2, color, width) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const sx = x1 + Math.cos(angle) * NODE_R;
  const sy = y1 + Math.sin(angle) * NODE_R;
  const ex = x2 - Math.cos(angle) * NODE_R;
  const ey = y2 - Math.sin(angle) * NODE_R;

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();

  const ah = 9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - Math.cos(angle - 0.4) * ah, ey - Math.sin(angle - 0.4) * ah);
  ctx.lineTo(ex - Math.cos(angle + 0.4) * ah, ey - Math.sin(angle + 0.4) * ah);
  ctx.closePath();
  ctx.fill();
}

function drawEdges() {
  const highlights = currentHighlightEdges();

  state.edges.forEach((e) => {
    const a = byId(e.from);
    const b = byId(e.to);
    if (!a || !b) return;

    const active = highlights.has(edgeKey(e.from, e.to));
    const color = active ? "#ffd067" : "rgba(136, 185, 229, 0.8)";
    drawArrow(a.x, a.y, b.x, b.y, color, active ? 3.1 : 1.8);

    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    ctx.fillStyle = "#eaf6ff";
    ctx.font = "12px Consolas, Monaco, monospace";
    ctx.fillText(String(e.capacity), mx + 5, my - 4);
  });
}

function nodeColor(node) {
  if (node.id === state.sourceId) return "#66d0ff";
  if (node.id === state.sinkId) return "#ffd067";
  if (node.id === state.pendingNode) return "#b3dcff";
  return "#eaf5ff";
}

function drawNodes() {
  state.nodes.forEach((n) => {
    ctx.beginPath();
    ctx.arc(n.x, n.y, NODE_R, 0, Math.PI * 2);
    ctx.fillStyle = nodeColor(n);
    ctx.fill();
    ctx.strokeStyle = "rgba(8, 20, 31, 0.95)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#081521";
    ctx.font = "bold 12px Consolas, Monaco, monospace";
    const label = `N${n.id}`;
    const w = ctx.measureText(label).width;
    ctx.fillText(label, n.x - w / 2, n.y + 4);
  });
}

function updatePanel() {
  nodeStat.textContent = String(state.nodes.length);
  edgeStat.textContent = String(state.edges.length);
  flowStat.textContent = String(state.result?.maxFlow || 0);
  augStat.textContent = String(state.result?.augmentations.length || 0);

  pathList.innerHTML = "";
  if (!state.result || !state.result.augmentations.length) {
    const li = document.createElement("li");
    li.textContent = "No augmenting path yet.";
    pathList.appendChild(li);
    return;
  }

  state.result.augmentations.forEach((aug, idx) => {
    const li = document.createElement("li");
    li.textContent = `#${idx + 1}: ${aug.path.map((x) => `N${x}`).join(" -> ")} | +${aug.bottleneck}`;
    if (idx === Math.min(state.stepIndex, state.result.augmentations.length - 1)) {
      li.style.borderColor = "rgba(255,208,103,0.7)";
    }
    pathList.appendChild(li);
  });
}

function render() {
  drawBackground();
  drawEdges();
  drawNodes();
  updatePanel();
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function resetAll() {
  state.nodes = [];
  state.edges = [];
  state.nextId = 1;
  state.pendingNode = null;
  state.sourceId = null;
  state.sinkId = null;
  resetResult();
}

function loadSample() {
  resetAll();

  const pts = [
    [120, 320],
    [300, 150],
    [300, 490],
    [520, 210],
    [520, 430],
    [760, 320],
    [950, 320]
  ];

  pts.forEach(([x, y]) => addNode(x, y));

  state.sourceId = 1;
  state.sinkId = 7;

  addEdge(1, 2, 10);
  addEdge(1, 3, 8);
  addEdge(2, 4, 5);
  addEdge(2, 5, 4);
  addEdge(3, 5, 10);
  addEdge(4, 6, 7);
  addEdge(5, 4, 3);
  addEdge(5, 6, 8);
  addEdge(6, 7, 15);

  resetResult();
  render();
}

canvas.addEventListener("click", (event) => {
  const p = toCanvas(event);
  const hit = findNode(p.x, p.y);

  if (!hit) {
    addNode(p.x, p.y);
    resetResult();
    render();
    return;
  }

  if (event.shiftKey) {
    state.sourceId = hit.id;
    resetResult();
    render();
    return;
  }

  if (event.altKey) {
    state.sinkId = hit.id;
    resetResult();
    render();
    return;
  }

  if (!state.pendingNode) {
    state.pendingNode = hit.id;
  } else if (state.pendingNode === hit.id) {
    state.pendingNode = null;
  } else {
    addEdge(state.pendingNode, hit.id);
    state.pendingNode = null;
    resetResult();
  }

  render();
});

sampleBtn.addEventListener("click", loadSample);

runBtn.addEventListener("click", () => {
  state.result = computeMaxFlow();
  state.stepIndex = Math.max(0, (state.result?.augmentations.length || 1) - 1);
  render();
});

stepBtn.addEventListener("click", () => {
  if (!state.result) {
    state.result = computeMaxFlow();
    state.stepIndex = 0;
  } else {
    state.stepIndex = (state.stepIndex + 1) % Math.max(1, state.result.augmentations.length || 1);
  }
  render();
});

resetBtn.addEventListener("click", () => {
  resetAll();
  render();
});

loadSample();
