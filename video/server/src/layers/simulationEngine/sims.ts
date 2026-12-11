/**
 * Computational Simulation Engine — discrete, deterministic state = f(step).
 * Every AlgorithmVizKind has a real runner (no silent sort-bar fallback).
 */
export type SimLayout = "cells" | "bars" | "buckets" | "graph";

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
  /** Fractional cursor for smooth Gradient Descent ball. */
  cursorX?: number;
  lossValue?: number;
  /** Graph frontier (queue/stack) node ids. */
  frontier?: number[];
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
  const target = 4;
  const targetIdx = base.indexOf(target);
  const stopIdx = targetIdx >= 0 ? targetIdx : base.length - 1;
  const frames = densify((t, i) => {
    const jFloat = Math.min(stopIdx, t * (stopIdx + 0.999));
    const j = Math.min(stopIdx, Math.floor(jFloat));
    const found = base[j] === target;
    return {
      index: i,
      label: found ? "found" : "scan",
      array: base,
      highlight: [j],
      dim: Array.from({ length: j }, (_, k) => k),
      markers: { mid: jFloat, target },
      cursorX: jFloat,
      title: found ? `tìm thấy ${target}` : `duyệt i = ${j}`,
      caption: found ? "nums[i] == target → dừng" : "kiểm tra phần tử kế tiếp",
      layout: "cells",
      algoName: "Linear Search",
      complexity: "O(n)",
      status: found
        ? `target ${target} — đã thấy`
        : `target ${target} — quét ${j + 1}/${base.length}`,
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
  // Half Stack (LIFO), half Queue (FIFO) — same numbers, opposite ends active.
  const frames = densify((t, i) => {
    const stackMode = t < 0.5;
    const local = stackMode ? t / 0.5 : (t - 0.5) / 0.5;
    const takeFloat = Math.max(1, Math.min(base.length, 1 + local * (base.length - 0.001)));
    const take = Math.max(1, Math.min(base.length, Math.floor(takeFloat)));
    const arr = base.slice(0, take);
    const tip = stackMode ? take - 1 : 0;
    return {
      index: i,
      label: stackMode ? "stack" : "queue",
      array: arr,
      highlight: [tip],
      markers: { mid: tip },
      cursorX: tip,
      title: stackMode ? "Stack — LIFO" : "Queue — FIFO",
      caption: stackMode
        ? "push/pop cùng một đầu (đỉnh ngăn xếp)"
        : "enqueue cuối · dequeue đầu hàng đợi",
      layout: "cells" as const,
      algoName: stackMode ? "Stack" : "Queue",
      complexity: "O(1)",
      status: stackMode ? `đỉnh = ${arr[take - 1]} · ${take} phần tử` : `đầu = ${arr[0]} · ${take} phần tử`,
      codeLine: stackMode ? 2 : 3,
    };
  }, n);
  return {
    simId: "sim-stack-queue-v2",
    kind: "stack_queue",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["LIFO then FIFO discrete states on shared demo array"],
  };
}

function simulateSorting(n: number, topic = ""): SimulationResult {
  // Selection-sort style teaching steps (deterministic), not fake unordered/ordered flip.
  // Topic may say Quick/Merge Sort — still teach a real compare/swap sim, labeled honestly.
  const t = topic.toLowerCase();
  const algoName = /quick\s*sort/.test(t)
    ? "Quick Sort (ý tưởng chọn pivot)"
    : /merge\s*sort/.test(t)
      ? "Merge Sort (ý tưởng chia để trị)"
      : "Selection Sort";
  const arr = [...DEMO];
  const steps: SimFrame[] = [];
  let idx = 0;
  steps.push({
    index: idx++,
    label: "start",
    array: [...arr],
    highlight: [],
    title: "mảng chưa sắp",
    caption: /quick|merge/.test(t)
      ? "board minh họa so sánh/đổi chỗ — không fake flip"
      : "mỗi vòng chọn min trong phần chưa sắp",
    algoName,
    complexity: "O(n²) demo",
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
        title: `so sánh ${arr[min]} vs ${arr[j]}`,
        caption: `vòng i=${i}`,
        algoName,
        complexity: "O(n²) demo",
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
        title: `đặt ${arr[i]} vào vị trí ${i}`,
        caption: "đổi chỗ vào đoạn đã chốt",
        algoName,
        complexity: "O(n²) demo",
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
    algoName,
    complexity: "O(n²) demo",
  });
  return {
    simId: "sim-selection-sort-v2",
    kind: "sorting",
    deterministic: true,
    systemClass: "discrete",
    frames: subsample(steps, n),
    stepCount: steps.length,
    notes: [`Selection-sort discrete simulation labeled as ${algoName}`],
  };
}

function simulateLinkedList(n: number, topic = ""): SimulationResult {
  const compareArray = /array|mang|vs|so sánh/.test(topic.toLowerCase());
  const frames = densify((t, i) => {
    if (compareArray && t >= 0.5) {
      const local = (t - 0.5) / 0.5;
      const arr = [...DEMO];
      const idx = Math.min(arr.length - 1, Math.floor(local * arr.length));
      return {
        index: i,
        label: "array",
        array: arr,
        highlight: [idx],
        title: "Array — truy cập O(1)",
        caption: `a[${idx}] lấy trực tiếp theo chỉ số`,
        layout: "cells" as const,
        algoName: "Array",
        complexity: "O(1) index",
        status: `value ${arr[idx]}`,
        codeLine: 2,
      };
    }
    const local = compareArray ? t / 0.5 : t;
    const len = 1 + Math.floor(local * 4);
    const arr = Array.from({ length: len }, (_, k) => (k + 1) * 10);
    const curFloat = Math.min(len - 1, local * Math.max(1, len - 0.001));
    const cur = Math.min(len - 1, Math.floor(curFloat));
    return {
      index: i,
      label: "traverse",
      array: arr,
      highlight: [cur],
      dim: Array.from({ length: cur }, (_, k) => k),
      markers: { lo: 0, mid: curFloat },
      cursorX: curFloat,
      title: "Linked List — duyệt node",
      caption: "mỗi node trỏ next · không nhảy chỉ số O(1)",
      layout: "cells" as const,
      algoName: "Linked List",
      complexity: "O(n) traverse",
      status: `node ${cur}/${Math.max(0, len - 1)}`,
      codeLine: 2,
    };
  }, n);
  return {
    simId: compareArray ? "sim-linked-list-vs-array-v2" : "sim-linked-list-v2",
    kind: "linked_list",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: [
      compareArray
        ? "Linked-list pointer walk then array random access"
        : "Pointer walk simulation",
    ],
  };
}

/** Tiny teaching tree: A→B,C ; B→D,E  (ids 0..4). */
const GRAPH_ADJ: number[][] = [[1, 2], [3, 4], [], [], []];
const GRAPH_LABELS = ["A", "B", "C", "D", "E"] as const;

function graphVisitArray(order: number[], upto: number): number[] {
  const arr = [0, 0, 0, 0, 0];
  for (let i = 0; i < upto && i < order.length; i++) {
    arr[order[i]!] = i + 1;
  }
  return arr;
}

function formatFrontier(ids: number[], mode: "bfs" | "dfs"): string {
  const names = ids.map((i) => GRAPH_LABELS[i] || String(i)).join(" ");
  if (mode === "bfs") return names ? `hàng đợi (FIFO): ${names}` : "hàng đợi (FIFO): ∅";
  return names ? `ngăn xếp (LIFO): ${names}` : "ngăn xếp (LIFO): ∅";
}

type GraphKey = {
  mode: "bfs" | "dfs";
  order: number[];
  /** How many nodes already dequeued/popped (visited). */
  done: number;
  /** Current node being expanded (−1 = idle/done). */
  current: number;
  frontier: number[];
  codeLine: number;
  title: string;
  note: string;
};

function bfsKeys(): GraphKey[] {
  // Classic BFS on the teaching tree.
  const keys: GraphKey[] = [
    {
      mode: "bfs",
      order: [],
      done: 0,
      current: -1,
      frontier: [0],
      codeLine: 2,
      title: "BFS — bắt đầu từ A",
      note: "đưa A vào hàng đợi",
    },
    {
      mode: "bfs",
      order: [0],
      done: 1,
      current: 0,
      frontier: [1, 2],
      codeLine: 5,
      title: "BFS — lấy A, thêm B C",
      note: "duyệt theo lớp: hàng xóm trước",
    },
    {
      mode: "bfs",
      order: [0, 1],
      done: 2,
      current: 1,
      frontier: [2, 3, 4],
      codeLine: 6,
      title: "BFS — lấy B, thêm D E",
      note: "cùng lớp với C vẫn chờ trong queue",
    },
    {
      mode: "bfs",
      order: [0, 1, 2],
      done: 3,
      current: 2,
      frontier: [3, 4],
      codeLine: 5,
      title: "BFS — lấy C (lá)",
      note: "C không có con → sang D E",
    },
    {
      mode: "bfs",
      order: [0, 1, 2, 3],
      done: 4,
      current: 3,
      frontier: [4],
      codeLine: 5,
      title: "BFS — lấy D",
      note: "lớp cuối: D rồi E",
    },
    {
      mode: "bfs",
      order: [0, 1, 2, 3, 4],
      done: 5,
      current: 4,
      frontier: [],
      codeLine: 4,
      title: "BFS — xong",
      note: "thứ tự: A B C D E (theo lớp)",
    },
  ];
  return keys;
}

function dfsKeys(): GraphKey[] {
  // Preorder DFS: A → B → D → E → C
  return [
    {
      mode: "dfs",
      order: [],
      done: 0,
      current: -1,
      frontier: [0],
      codeLine: 2,
      title: "DFS — bắt đầu từ A",
      note: "đưa A vào ngăn xếp",
    },
    {
      mode: "dfs",
      order: [0],
      done: 1,
      current: 0,
      frontier: [2, 1],
      codeLine: 5,
      title: "DFS — lấy A, đẩy C rồi B",
      note: "đi sâu nhánh trước (LIFO)",
    },
    {
      mode: "dfs",
      order: [0, 1],
      done: 2,
      current: 1,
      frontier: [2, 4, 3],
      codeLine: 6,
      title: "DFS — vào B, đẩy E rồi D",
      note: "chưa sang C — còn nhánh B",
    },
    {
      mode: "dfs",
      order: [0, 1, 3],
      done: 3,
      current: 3,
      frontier: [2, 4],
      codeLine: 5,
      title: "DFS — lấy D (lá)",
      note: "đáy nhánh B: D trước E",
    },
    {
      mode: "dfs",
      order: [0, 1, 3, 4],
      done: 4,
      current: 4,
      frontier: [2],
      codeLine: 5,
      title: "DFS — lấy E",
      note: "hết nhánh B → mới tới C",
    },
    {
      mode: "dfs",
      order: [0, 1, 3, 4, 2],
      done: 5,
      current: 2,
      frontier: [],
      codeLine: 4,
      title: "DFS — xong",
      note: "thứ tự: A B D E C (đi sâu)",
    },
  ];
}

function keyToFrame(k: GraphKey, index: number): SimFrame {
  const order = k.order.length ? k.order : k.current >= 0 ? [k.current] : [];
  const arr = graphVisitArray(order, order.length);
  // If only frontier seeded (start), mark seed lightly via highlight.
  if (!k.order.length && k.frontier[0] != null) {
    arr[k.frontier[0]] = 0;
  }
  const highlight =
    k.current >= 0 ? [k.current] : k.frontier.length ? [k.frontier[0]!] : [];
  const dim = k.order.filter((id) => id !== k.current);
  const seen = Math.max(k.done, k.order.length);
  return {
    index,
    label: k.mode,
    array: arr,
    highlight,
    dim,
    title: k.title,
    caption: `${formatFrontier(k.frontier, k.mode)} · ${k.note}`,
    layout: "graph",
    algoName: k.mode === "bfs" ? "BFS" : "DFS",
    complexity: "O(V+E)",
    status: `đã thăm ${seen}/5`,
    codeLine: k.codeLine,
    frontier: [...k.frontier],
  };
}

function simulateGraph(n: number, topic = ""): SimulationResult {
  const t = topic.toLowerCase();
  const wantsDfs = /\bdfs\b|depth|đi sâu|do sau|ngăn xếp|stack/.test(t);
  const wantsBfs = /\bbfs\b|breadth|theo lớp|hàng đợi|queue/.test(t) || /vs|so sánh|khác/.test(t);
  const compare = (wantsBfs && wantsDfs) || /vs|so sánh/.test(t) || (!wantsDfs && !wantsBfs);
  const onlyDfs = wantsDfs && !wantsBfs && !/vs|so sánh/.test(t);

  const keys = onlyDfs ? dfsKeys() : compare ? [...bfsKeys(), ...dfsKeys()] : bfsKeys();
  // Discrete teaching keys only — never triplicate identical boards.
  // Motion comes from vizFrameAt morph between distinct keys (job-free-1796770062179 freeze root cause).
  void n;
  const frames = keys.map((k, i) => keyToFrame(k, i));

  return {
    simId: compare ? "sim-bfs-dfs-v3" : onlyDfs ? "sim-dfs-v3" : "sim-bfs-v3",
    kind: "graph",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: [
      compare
        ? "BFS then DFS on the same teaching tree (A→B,C; B→D,E); unique keys only"
        : onlyDfs
          ? "DFS preorder on teaching tree; unique keys only"
          : "BFS layer expansion on teaching tree; unique keys only",
      `adj=${JSON.stringify(GRAPH_ADJ)}`,
    ],
  };
}

/**
 * Continuous Gradient Descent on L(x)=(x-minX)^2+1.
 * cursorX is fractional so vizFrameAt can glide the ball (not hop bars).
 */
function simulateGradient(n: number): SimulationResult {
  const minX = 3;
  const xs = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const lossAt = (x: number) => (x - minX) * (x - minX) + 1;
  const landscape = xs.map((x) => Math.round(lossAt(x)));
  const startX = 8;
  const frames = densify((t, i) => {
    // Ease-out: big early steps, soft settle into the valley (feels like real GD).
    const ease = 1 - Math.pow(1 - t, 2.35);
    const x = startX + (minX - startX) * ease;
    const grad = 2 * (x - minX);
    const loss = lossAt(x);
    const nearest = Math.max(0, Math.min(xs.length - 1, Math.round(x)));
    const atMin = t >= 0.92 || Math.abs(x - minX) < 0.08;
    const codeLine = atMin ? 6 : Math.abs(grad) > 0.4 ? 4 : 5;
    return {
      index: i,
      label: t < 0.04 ? "initial" : atMin ? "done" : "step",
      array: [...landscape],
      highlight: [nearest],
      dim: atMin ? xs.filter((v) => v !== minX) : [],
      markers: { mid: nearest },
      cursorX: x,
      lossValue: loss,
      title: atMin ? "Chạm đáy loss" : "Trượt theo -grad",
      caption: atMin
        ? "grad ~ 0 · dung cap nhat"
        : `x ${x.toFixed(2)} · grad ${grad.toFixed(1)} · x -= lr*grad`,
      layout: "bars" as const,
      algoName: "Gradient Descent",
      complexity: "iterative",
      status: `loss ${loss.toFixed(1)}`,
      codeLine,
    };
  }, n);
  return {
    simId: "sim-gradient-v3",
    kind: "gradient",
    deterministic: true,
    systemClass: "discrete",
    frames,
    stepCount: frames.length,
    notes: ["Continuous cursorX descent on loss landscape; ease-out settle"],
  };
}

function simulateRecursion(n: number): SimulationResult {
  const frames = densify((t, i) => {
    const depth = 1 + Math.floor(t * 4);
    const arr = Array.from({ length: depth }, (_, k) => depth - k);
    const unwinding = t > 0.7;
    return {
      index: i,
      label: unwinding ? "return" : "stack_frames",
      array: arr,
      highlight: [0],
      title: unwinding ? "Recursion — bung base case" : "Recursion — call stack",
      caption: unwinding
        ? "trả kết quả lên frame trên"
        : "mỗi lời gọi thêm 1 frame trên đỉnh stack",
      layout: "cells" as const,
      algoName: "Recursion",
      complexity: "O(depth)",
      status: `độ sâu ${depth}`,
      codeLine: unwinding ? 3 : 4,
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
      title: `Array — a[${idx}]`,
      caption: "truy cập theo chỉ số — O(1)",
      layout: "cells" as const,
      algoName: "Array",
      complexity: "O(1) index",
      status: `giá trị ${arr[idx]}`,
      codeLine: 2,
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
      return simulateSorting(n, topic);
    case "linked_list":
      return simulateLinkedList(n, topic);
    case "graph":
      return simulateGraph(n, topic);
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
    "sim-stack-queue-v2",
    "sim-selection-sort-v2",
    "sim-linked-list-v2",
    "sim-linked-list-vs-array-v2",
    "sim-bfs-v3",
    "sim-dfs-v3",
    "sim-bfs-dfs-v3",
    "sim-gradient-v3",
    "sim-recursion-v1",
    "sim-array-v1",
    "sim-generic-v1",
  ];
}
