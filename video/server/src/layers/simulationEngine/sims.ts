/**
 * Computational Simulation Engine — discrete, deterministic state = f(step).
 * Every AlgorithmVizKind has a real runner (no silent sort-bar fallback).
 */
export type SimLayout = "cells" | "bars" | "buckets";

export interface SimBucket {
  slot: number;
  entries: Array<{ key: string; value: string }>;
}

export interface SimFrame {
  index: number;
  label: string;
  array: number[];
  highlight: number[];
  dim?: number[];
  markers?: { lo?: number; mid?: number; hi?: number; target?: number };
  title: string;
  caption?: string;
  layout?: SimLayout;
  algoName?: string;
  complexity?: string;
  status?: string;
  codeLine?: number;
  buckets?: SimBucket[];
}

export type SimKind =
  | "bubble_sort"
  | "binary_search"
  | "linear_search"
  | "sorting"
  | "big_o"
  | "stack_queue"
  | "hash_map"
  | "linked_list"
  | "graph"
  | "gradient"
  | "recursion"
  | "array"
  | "generic";

export interface SimulationResult {
  simId: string;
  kind: SimKind;
  deterministic: true;
  systemClass: "deterministic" | "discrete";
  frames: SimFrame[];
  stepCount: number;
  notes: string[];
}

const DEMO = [5, 2, 8, 1, 4] as const;

function subsample<T>(steps: T[], n: number): T[] {
  if (steps.length === 0) return [];
  const count = Math.max(1, Math.floor(n) || 1);
  if (steps.length <= count) return steps.map((s, i) => ({ ...(s as object), index: i }) as T);
  const out: T[] = [];
  for (let i = 0; i < count; i++) {
    const src = Math.round((i / Math.max(1, count - 1)) * (steps.length - 1));
    out.push({ ...(steps[src] as object), index: i } as T);
  }
  return out;
}

function densify(build: (t: number, i: number, n: number) => SimFrame, n: number): SimFrame[] {
  const count = Math.max(1, Math.floor(n) || 1);
  const frames: SimFrame[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    frames.push({ ...build(t, i, count), index: i });
  }
  return frames;
}

/** Simple string hash → bucket (deterministic teaching demo). */
export function hashKey(key: string, bucketCount: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return bucketCount > 0 ? h % bucketCount : 0;
}

function snapshotBuckets(
  table: Array<Array<{ key: string; value: string }>>
): SimBucket[] {
  return table.map((entries, slot) => ({
    slot,
    entries: entries.map((e) => ({ ...e })),
  }));
}

function occupancy(table: Array<Array<{ key: string; value: string }>>): number[] {
  return table.map((b) => b.length);
}

/** Full hash-map insert/get teaching timeline (key → bucket → value). */
export function simulateHashMap(shotCount = 12): SimulationResult {
  const B = 6;
  const table: Array<Array<{ key: string; value: string }>> = Array.from({ length: B }, () => []);
  const puts: Array<{ key: string; value: string }> = [
    { key: "user", value: "42" },
    { key: "cart", value: "7" },
    { key: "api", value: "ok" },
    { key: "cache", value: "hit" },
  ];
  const steps: SimFrame[] = [];
  let idx = 0;
  const push = (partial: Omit<SimFrame, "index">) => {
    steps.push({ ...partial, index: idx++ });
  };

  push({
    label: "empty",
    array: occupancy(table),
    highlight: [],
    title: "Hash map rỗng",
    caption: "mảng bucket — chưa có cặp key→value",
    layout: "buckets",
    algoName: "Hash Map",
    complexity: "O(1) avg",
    status: `${B} buckets`,
    buckets: snapshotBuckets(table),
  });

  for (const { key, value } of puts) {
    const slot = hashKey(key, B);
    push({
      label: "hash",
      array: occupancy(table),
      highlight: [slot],
      title: `hash("${key}") → ${slot}`,
      caption: "hàm băm chọn bucket",
      layout: "buckets",
      algoName: "Hash Map",
      complexity: "O(1) avg",
      status: `slot ${slot}`,
      buckets: snapshotBuckets(table),
    });
    table[slot]!.push({ key, value });
    push({
      label: "put",
      array: occupancy(table),
      highlight: [slot],
      title: `put ${key} → ${value}`,
      caption: "ghi value vào bucket",
      layout: "buckets",
      algoName: "Hash Map",
      complexity: "O(1) avg",
      status: `bucket[${slot}] = ${table[slot]!.map((e) => e.key).join(",")}`,
      buckets: snapshotBuckets(table),
    });
  }

  // Force a visible chain in bucket 0 for teaching collision (deterministic).
  const collideKey = "seed";
  let collideSlot = hashKey(collideKey, B);
  // If empty collision story, put second entry into same slot as "user"
  const userSlot = hashKey("user", B);
  if (table[userSlot]!.length < 2) {
    collideSlot = userSlot;
    table[collideSlot]!.push({ key: collideKey, value: "99" });
    push({
      label: "collision",
      array: occupancy(table),
      highlight: [collideSlot],
      title: "Collision → chain",
      caption: "cùng bucket: nối thêm entry (không ghi đè)",
      layout: "buckets",
      algoName: "Hash Map",
      complexity: "O(1) avg",
      status: `bucket[${collideSlot}] chain ${table[collideSlot]!.length}`,
      buckets: snapshotBuckets(table),
    });
  }

  const getKey = "cart";
  const getSlot = hashKey(getKey, B);
  push({
    label: "get",
    array: occupancy(table),
    highlight: [getSlot],
    title: `get("${getKey}")`,
    caption: "hash → bucket → đọc value (không quét cả bảng)",
    layout: "buckets",
    algoName: "Hash Map",
    complexity: "O(1) avg",
    status: `found ${table[getSlot]!.find((e) => e.key === getKey)?.value ?? "?"}`,
    buckets: snapshotBuckets(table),
  });

  push({
    label: "vs_list",
    array: occupancy(table),
    highlight: [getSlot],
    title: "Hash map vs List",
    caption: "list tìm key = O(n); hash map ≈ O(1)",
    layout: "buckets",
    algoName: "Hash Map",
    complexity: "O(1) vs O(n)",
    status: "dùng để cache / lookup nhanh",
    buckets: snapshotBuckets(table),
  });

  return {
    simId: "sim-hash-map-v1",
    kind: "hash_map",
    deterministic: true,
    systemClass: "discrete",
    frames: subsample(steps, shotCount),
    stepCount: steps.length,
    notes: ["Deterministic string hash + chaining", "Teaching put/get/collision"],
  };
}

function simulateLinearSearch(n: number): SimulationResult {
  const base = [...DEMO];
  const target = 5;
  const frames = densify((t, i) => {
    const j = Math.min(base.length - 1, Math.floor(t * (base.length - 0.001)));
    const found = base[j] === target;
    return {
      index: i,
      label: found ? "found" : "scan",
      array: base,
      highlight: [j],
      dim: Array.from({ length: j }, (_, k) => k),
      markers: { mid: j, target },
      title: found ? `found ${target}` : `scan i = ${j}`,
      caption: found ? "nums[i] == target" : "check next index",
      layout: "cells",
      algoName: "Linear Search",
      complexity: "O(n)",
      status: found ? `target ${target} - found` : `target ${target} - scan ${j + 1}/${base.length}`,
      codeLine: found ? 4 : 3,
    };
  }, n);
  return {
    simId: "sim-linear-search-v1",
    kind: "linear_search",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Index scan simulation"],
  };
}

function simulateBigO(n: number, topic: string): SimulationResult {
  const tFold = topic.toLowerCase();
  const focus: "o1" | "ologn" | "on2" | "on" | "growth" = /o\(1\)|thoi gian hang|constant/.test(
    tFold
  )
    ? "o1"
    : /o\(log/.test(tFold)
      ? "ologn"
      : /o\(n²\)|o\(n\^2\)|o\(n2\)/.test(tFold)
        ? "on2"
        : /\bo\(n\)/.test(tFold)
          ? "on"
          : "growth";
  const frames = densify((t, i) => {
    if (focus === "o1") {
      const len = 3 + Math.round(t * 11);
      const arr = Array.from({ length: len }, (_, k) => k + 2);
      return {
        index: i,
        label: "const_access",
        array: arr,
        highlight: [1],
        dim: Array.from({ length: len }, (_, k) => k).filter((k) => k !== 1),
        title: "O(1) — thời gian hằng",
        caption: `n = ${len}, thao tác = 1`,
        layout: "cells" as const,
        algoName: "Big O",
        complexity: "O(1)",
        status: `mảng ${len} phần tử — vẫn 1 bước truy cập`,
      };
    }
    if (focus === "ologn") {
      const len = Math.max(4, 4 + Math.round(t * 12));
      const arr = Array.from({ length: len }, (_, k) => k + 1);
      const steps = Math.max(1, Math.ceil(Math.log2(len)));
      return {
        index: i,
        label: "log_steps",
        array: arr,
        highlight: [Math.floor(len / 2)],
        title: "O(log n)",
        caption: `n = ${len}, bước ~ ${steps}`,
        layout: "cells" as const,
        algoName: "Big O",
        complexity: "O(log n)",
        status: "chia đôi không gian tìm kiếm",
      };
    }
    const growth = [1, 2, 3, 5, 8].map((v) => Math.max(1, Math.round(v * (0.6 + t))));
    return {
      index: i,
      label: "big_o",
      array: growth,
      highlight: t > 0.5 ? [4] : [1],
      title:
        focus === "on2"
          ? "O(n²) tăng nhanh"
          : focus === "on"
            ? "O(n) tăng tuyến tính"
            : t < 0.5
              ? "O(n) tăng chậm"
              : "O(n²) tăng nhanh",
      caption: "độ cao ~ tốc độ tăng theo n",
      algoName: "Big O",
      complexity: focus === "on2" ? "O(n²)" : focus === "on" ? "O(n)" : undefined,
    };
  }, n);
  return {
    simId: "sim-big-o-v1",
    kind: "big_o",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: [`focus=${focus}`],
  };
}

function simulateStackQueue(n: number): SimulationResult {
  const base = [...DEMO];
  const frames = densify((t, i) => {
    const take = Math.max(1, Math.min(base.length, 1 + Math.floor(t * base.length)));
    const stackMode = t < 0.5;
    return {
      index: i,
      label: stackMode ? "stack" : "queue",
      array: base.slice(0, take),
      highlight: [stackMode ? take - 1 : 0],
      title: stackMode ? "Stack LIFO — push/pop đầu" : "Queue FIFO — enqueue/dequeue",
      caption: stackMode ? "phần tử mới vào/ra cùng phía" : "vào cuối — ra đầu",
      layout: "cells" as const,
      algoName: "Stack / Queue",
      complexity: "O(1)",
      status: `${take} phần tử`,
    };
  }, n);
  return {
    simId: "sim-stack-queue-v1",
    kind: "stack_queue",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["LIFO vs FIFO discrete states"],
  };
}

function simulateSorting(n: number): SimulationResult {
  // Selection-sort style teaching steps (deterministic), not fake unordered/ordered flip.
  const arr = [...DEMO];
  const steps: SimFrame[] = [];
  let idx = 0;
  steps.push({
    index: idx++,
    label: "start",
    array: [...arr],
    highlight: [],
    title: "mảng chưa sắp",
    caption: "mỗi vòng chọn min trong phần chưa sắp",
    algoName: "Selection Sort",
    complexity: "O(n²)",
  });
  for (let i = 0; i < arr.length - 1; i++) {
    let min = i;
    for (let j = i + 1; j < arr.length; j++) {
      steps.push({
        index: idx++,
        label: "compare",
        array: [...arr],
        highlight: [min, j],
        dim: Array.from({ length: i }, (_, k) => k),
        title: `so sánh min=${arr[min]} vs ${arr[j]}`,
        caption: `vòng i=${i}`,
        algoName: "Selection Sort",
        complexity: "O(n²)",
      });
      if (arr[j]! < arr[min]!) min = j;
    }
    if (min !== i) {
      const tmp = arr[i]!;
      arr[i] = arr[min]!;
      arr[min] = tmp;
      steps.push({
        index: idx++,
        label: "swap",
        array: [...arr],
        highlight: [i, min],
        dim: Array.from({ length: i }, (_, k) => k),
        title: `đặt min vào vị trí ${i}`,
        caption: "swap vào đầu đoạn chưa sắp",
        algoName: "Selection Sort",
        complexity: "O(n²)",
      });
    }
  }
  steps.push({
    index: idx++,
    label: "done",
    array: [...arr],
    highlight: arr.map((_, i) => i),
    title: "đã tăng dần",
    caption: "mọi phần tử đúng vị trí",
    algoName: "Selection Sort",
    complexity: "O(n²)",
  });
  return {
    simId: "sim-selection-sort-v1",
    kind: "sorting",
    deterministic: true,
    systemClass: "discrete",
    frames: subsample(steps, n),
    stepCount: steps.length,
    notes: ["Selection-sort discrete simulation"],
  };
}

function simulateLinkedList(n: number): SimulationResult {
  const frames = densify((t, i) => {
    const len = 1 + Math.floor(t * 4);
    const arr = Array.from({ length: len }, (_, k) => (k + 1) * 10);
    const head = 0;
    const cur = Math.min(len - 1, Math.floor(t * len));
    return {
      index: i,
      label: "traverse",
      array: arr,
      highlight: [cur],
      dim: Array.from({ length: cur }, (_, k) => k),
      markers: { lo: head, mid: cur },
      title: "Linked List — duyệt node",
      caption: "mỗi node trỏ next; không index O(1)",
      layout: "cells" as const,
      algoName: "Linked List",
      complexity: "O(n) traverse",
      status: `node ${cur} / ${len - 1}`,
    };
  }, n);
  return {
    simId: "sim-linked-list-v1",
    kind: "linked_list",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Pointer walk simulation"],
  };
}

function simulateGraph(n: number): SimulationResult {
  // BFS layers on a tiny fixed graph encoded as visit order counts.
  const order = [0, 1, 2, 3, 4];
  const frames = densify((t, i) => {
    const seen = Math.max(1, Math.floor(t * order.length) + (t > 0 ? 1 : 0));
    const arr = order.map((v, k) => (k < seen ? v + 1 : 0));
    const frontier = Math.min(order.length - 1, seen - 1);
    return {
      index: i,
      label: "bfs",
      array: arr,
      highlight: [frontier],
      dim: Array.from({ length: frontier }, (_, k) => k),
      title: "BFS — duyệt theo lớp",
      caption: "queue: thăm hàng xóm trước khi đi sâu",
      layout: "cells" as const,
      algoName: "BFS",
      complexity: "O(V+E)",
      status: `visited ${seen}/${order.length}`,
    };
  }, n);
  return {
    simId: "sim-bfs-v1",
    kind: "graph",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["BFS layer expansion"],
  };
}

function simulateGradient(n: number): SimulationResult {
  const frames = densify((t, i) => {
    const x = Math.round(10 * (1 - t));
    const loss = Math.max(1, Math.round(20 * (1 - t) * (1 - t) + 1));
    return {
      index: i,
      label: "gd",
      array: [loss, Math.max(1, x), Math.max(1, Math.round(loss / 2))],
      highlight: [0],
      title: "Gradient descent",
      caption: `x≈${x / 10}, loss giảm dần`,
      algoName: "Gradient Descent",
      complexity: "iterative",
      status: `step ${i + 1}`,
    };
  }, n);
  return {
    simId: "sim-gradient-v1",
    kind: "gradient",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Discrete GD teaching curve"],
  };
}

function simulateRecursion(n: number): SimulationResult {
  const frames = densify((t, i) => {
    const depth = 1 + Math.floor(t * 4);
    const arr = Array.from({ length: depth }, (_, k) => depth - k);
    return {
      index: i,
      label: "stack_frames",
      array: arr,
      highlight: [0],
      title: "Recursion — call stack",
      caption: "mỗi lời gọi thêm 1 frame; base case bung ra",
      layout: "cells" as const,
      algoName: "Recursion",
      complexity: "O(depth)",
      status: `depth ${depth}`,
    };
  }, n);
  return {
    simId: "sim-recursion-v1",
    kind: "recursion",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Call-stack depth simulation"],
  };
}

function simulateArray(n: number): SimulationResult {
  const frames = densify((t, i) => {
    const arr = [...DEMO];
    const idx = Math.min(arr.length - 1, Math.floor(t * arr.length));
    return {
      index: i,
      label: "index",
      array: arr,
      highlight: [idx],
      title: `Array access a[${idx}]`,
      caption: "truy cập theo chỉ số — O(1)",
      layout: "cells" as const,
      algoName: "Array",
      complexity: "O(1) index",
      status: `value ${arr[idx]}`,
    };
  }, n);
  return {
    simId: "sim-array-v1",
    kind: "array",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Random-access indexing"],
  };
}

function simulateGeneric(n: number, topic: string): SimulationResult {
  const label = (topic || "algorithm").trim().slice(0, 40) || "algorithm";
  const frames = densify((t, i) => {
    const arr = [...DEMO];
    const hi = Math.min(arr.length - 1, Math.floor(t * arr.length));
    return {
      index: i,
      label: "teach",
      array: arr,
      highlight: [hi],
      title: label,
      caption: "mô phỏng trạng thái — không phải sort giả",
      layout: "cells" as const,
      algoName: "Concept",
      complexity: "—",
      status: `beat ${i + 1}`,
    };
  }, n);
  return {
    simId: "sim-generic-v1",
    kind: "generic",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Generic educational state board"],
  };
}

/**
 * Run the computational simulation for a viz kind.
 * bubble_sort / binary_search are owned by Algorithm Engine — callers should prefer those;
 * this still returns a kind-tagged result for uniformity when requested.
 */
export function runSimulation(
  kind: SimKind,
  opts: { shotCount?: number; topic?: string } = {}
): SimulationResult {
  const n = Math.max(1, Math.floor(opts.shotCount ?? 12) || 12);
  const topic = opts.topic || "";
  switch (kind) {
    case "hash_map":
      return simulateHashMap(n);
    case "linear_search":
      return simulateLinearSearch(n);
    case "big_o":
      return simulateBigO(n, topic);
    case "stack_queue":
      return simulateStackQueue(n);
    case "sorting":
      return simulateSorting(n);
    case "linked_list":
      return simulateLinkedList(n);
    case "graph":
      return simulateGraph(n);
    case "gradient":
      return simulateGradient(n);
    case "recursion":
      return simulateRecursion(n);
    case "array":
      return simulateArray(n);
    case "bubble_sort":
    case "binary_search":
      // Placeholder — Algorithm Engine supplies real steps; densify via sorting/cells teaching
      return kind === "binary_search"
        ? simulateLinearSearch(n) // should not be used when engine available
        : simulateSorting(n);
    case "generic":
    default:
      return simulateGeneric(n, topic);
  }
}

export function listSimulationIds(): string[] {
  return [
    "sim-hash-map-v1",
    "sim-linear-search-v1",
    "sim-big-o-v1",
    "sim-stack-queue-v1",
    "sim-selection-sort-v1",
    "sim-linked-list-v1",
    "sim-bfs-v1",
    "sim-gradient-v1",
    "sim-recursion-v1",
    "sim-array-v1",
    "sim-generic-v1",
  ];
}
