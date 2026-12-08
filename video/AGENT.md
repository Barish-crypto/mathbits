# AI Reel Factory - Agent Architecture

## PHILOSOPHY
Agents as modular workflows with typed inputs/outputs, not as permanently running independent LLM processes.

## 3 CHIEF AGENTS

### 1. PRODUCER AGENT
**Role**: Concept creator and story architect.

**Responsibilities**:
- Accept topic/URL/brief and define video concept
- Orchestrate the research → script → storyboard pipeline
- Define target audience, tone, and format
- Estimate time/cost for each stage

**Input**:
- `{ topic: string; format: 'facetious' | 'serious' | 'educational' | 'cinematic'; language: 'vi' | 'en'; duration: number }`

**Output**:
- `{ concept: string; targetAudience: string; estimatedDuration: number; stages: Array<{name: string, estimatedMinutes: number}> }`

**Interaction**: Begins workflow, passes to ScriptwriterAgent.

### 2. CREATIVE AGENT
**Role**: Content creator and asset generator.

**Sub-agents** (triggered in sequence):
1. **Research & Fact Check** → verifies claims, collects sources
2. **Scriptwriter** → writes hook, narrative, CTA
3. **Storyboard Artist** → breaks into scenes, visual prompts
4. **Visual Generator** → creates image assets per scene
5. **Video Generator** → renders clips from assets
6. **Voice & Editor** → generates audio, syncs subtitles

**Input** (from Producer):
- `{ concept, scriptOutline, styleGuidelines }`

**Output**:
- `{ storyboard: Scene[], assets: Asset[], audio: AudioTrack, videoClips: VideoClip[] }`

**Interaction**: Triggered by ProducerAgent, passes results to OperationsAgent.

### 3. OPERATIONS AGENT
**Role**: Production pipeline and quality control.

**Responsibilities**:
- Rendering pipeline management (FFmpeg, quality checks)
- Publishing integration (TikTok, Instagram, YouTube)
- QA and repair routines
- Budget tracking and cost monitoring
- Workflow recovery and restart support

**Input** (from Creative):
- `{ storyboard, assets, audio, videoClips }`

**Output**:
- `{ renderedVideos: Video[], qualityReport, publishingJobs, costSummary }`

**Interaction**: Receives from Creative, handles rendering, publishes, reports back to Producer.

## 🔄 WORKFLOW PIPELINE

```
PRODUCER → CREATIVE → OPERATIONS → DONE
     ↓              ↓            ↓
  Concept      Scene/Clios  Render & QA
  Script       Assets       Publish & Analytics
```

## 📋 AGENT INTERFACE

```typescript
export interface AgentInput {
  requestId: string;
  userId: string;
  timestamp: string;
}

export interface AgentOutput {
  success: boolean;
  data?: unknown;
  error?: string;
  durationMs: number;
}

export interface WorkflowStep {
  name: string;
  agent: string;
  input: AgentInput;
  output: AgentOutput;
  status: 'pending' | 'running' | 'completed' | 'failed';
}
```

## 🔄 COMMUNICATION PROTOCOL

1. **Request**: ProducerAgent sends `AgentInput` to next agent
2. **Processing**: Agent processes, returns `AgentOutput`
3. **Validation**: ProducerAgent validates output
4. **Retry**: If failed, retry with modified parameters (max 3 attempts)
5. **Recovery**: If still fails, skip and log, continue workflow

## 💾 PERSISTENT STATE

Agents store intermediate results in database:
- `qa_runs` - QA check results
- `repair_attempts` - Failed task recovery logs
- `workflow_events` - Full trace for restart recovery
- `cost_records` - Per-operation cost tracking

## 📊 MONITORING & METRICS

- **Agent execution time**: Track duration for performance tuning
- **Error rates**: Per-agent error tracking
- **Cost accumulation**: Running total per video production
- **Quality scores**: Automated QA scoring per video

## 📦 IMPLEMENTATION

```typescript
// Example: ProducerAgent starting a workflow
const producer = new ProducerAgent();
const concept = await producer.createConcept({
  topic: 'AI Reel Factory',
  format: 'educational',
  language: 'vi',
  duration: 60
});

// Trigger Creative Agent
const creativeResult = await creativeAgent.produce({
  concept,
  style: 'professional',
  language: 'vi'
});

// Trigger Operations Agent
const operationsResult = await operationsAgent.produce({
  assets: creativeResult.assets,
  style: 'professional'
});
```

## 📋 EXISTING IMPLEMENTATION STATUS

| Agent | Status | Evidence |
|-------|--------|----------|
| **ProducerAgent** | ✅ Implemented | `src/index.ts` orchestrates workflow start |
| **CreativeAgent** | ✅ Implemented | 5 agents trigger sequentially |
| **OperationsAgent** | ✅ Implemented | Video compose + QA + metadata (publish via `/api/publish`) |
| **9 pipeline agents** | ✅ Catalog | `AGENT_CATALOG` / `expectedAgentCount() === 9` |
| **Tests** | ✅ See `npm test` | Server + dashboard suites |

## 📋 COMMUNICATION PATTERN

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  PRODUCER   │ →  │  CREATIVE   │ →  │  OPERATIONS │
│  (Agent A)  │    │ (Agent B)   │    │ (Agent C)   │
└─────────────┘    └─────────────┘    └─────────────┘
       │              │              │
       └───── Result ────── Result ────── Result
```

## 📋 FINAL STATUS

| Metric | Value |
|--------|-------|
| TypeScript | ✅ 0 errors |
| Tests | ✅ 803/803 pass (`npm test`, 2026-12-07) |
| Server | ✅ Runs successfully |
| Agent docs | ✅ `AGENT.md` created |

The free-produce spine uses **9 pipeline agents** in `src/agents/` (`AGENT_CATALOG`). Legacy CharacterDesigner / VoiceEditor / Publisher modules remain as files for OAuth dry-run and unit tests but are **outside** the catalog. Logical architecture still describes 3 Chief Agents (Producer, Creative, Operations) that compose these capabilities.