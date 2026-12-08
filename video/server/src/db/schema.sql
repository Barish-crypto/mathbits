-- AI Reel Factory Database Schema
-- SQLite compatible, can be migrated to Postgres

-- Users (personal studio, but support multi-user later)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  name TEXT,
  role TEXT DEFAULT 'owner',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Projects
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- AI Providers
CREATE TABLE IF NOT EXISTS ai_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL, -- llm, image, video, voice, avatar
  base_url TEXT,
  api_key_encrypted TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Model configs
CREATE TABLE IF NOT EXISTS model_configs (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  capability TEXT,
  cost_per_unit REAL,
  rate_limit INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (provider_id) REFERENCES ai_providers(id)
);

-- Characters
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  visual_reference_url TEXT,
  voice_id TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Video Jobs
CREATE TABLE IF NOT EXISTS video_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_id TEXT,
  topic TEXT,
  status TEXT DEFAULT 'created', -- created, researching, scripting, storyboarding, generating_assets, generating_video, generating_voice, editing, qa, metadata, publishing, completed, failed, cancelled
  mode TEXT, -- faceless, avatar, cinematic
  language TEXT DEFAULT 'en',
  duration_target INTEGER, -- seconds
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (project_id) REFERENCES projects(id)
);

-- Workflows (durable state)
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  current_stage TEXT,
  state_json TEXT, -- serialized state
  paused INTEGER DEFAULT 0,
  cancelled INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Agent runs
CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  status TEXT, -- running, completed, failed, retried
  input_json TEXT,
  output_json TEXT,
  error TEXT,
  started_at TEXT,
  completed_at TEXT,
  FOREIGN KEY (workflow_id) REFERENCES workflows(id)
);

-- Scripts
CREATE TABLE IF NOT EXISTS scripts (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  content TEXT NOT NULL,
  hook TEXT,
  cta TEXT,
  variants_json TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Storyboards
CREATE TABLE IF NOT EXISTS storyboards (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  scene_count INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Scenes
CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY,
  storyboard_id TEXT NOT NULL,
  scene_number INTEGER NOT NULL,
  description TEXT,
  shot_type TEXT,
  duration INTEGER,
  visual_prompt TEXT,
  audio_cue TEXT,
  FOREIGN KEY (storyboard_id) REFERENCES storyboards(id)
);

-- Media Assets
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  type TEXT NOT NULL, -- image, clip, voice, subtitle, final
  url TEXT,
  local_path TEXT,
  metadata_json TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Generated Clips
CREATE TABLE IF NOT EXISTS generated_clips (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  scene_id TEXT,
  provider TEXT,
  job_id TEXT, -- external job id
  status TEXT, -- queued, processing, completed, failed
  clip_url TEXT,
  local_path TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id),
  FOREIGN KEY (scene_id) REFERENCES scenes(id)
);

-- Voice Assets
CREATE TABLE IF NOT EXISTS voice_assets (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  provider TEXT,
  voice_id TEXT,
  audio_url TEXT,
  local_path TEXT,
  subtitle_url TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Render Jobs
CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  status TEXT, -- queued, rendering, completed, failed
  progress INTEGER,
  output_url TEXT,
  local_path TEXT,
  error TEXT,
  config_json TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Quality Checks
CREATE TABLE IF NOT EXISTS quality_checks (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  check_type TEXT,
  passed INTEGER,
  details TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Usage Records
CREATE TABLE IF NOT EXISTS usage_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider_id TEXT,
  model_config_id TEXT,
  operation TEXT,
  units REAL,
  cost REAL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (provider_id) REFERENCES ai_providers(id),
  FOREIGN KEY (model_config_id) REFERENCES model_configs(id)
);

-- Cost Records
CREATE TABLE IF NOT EXISTS cost_records (
  id TEXT PRIMARY KEY,
  video_job_id TEXT,
  provider_id TEXT,
  amount REAL,
  currency TEXT DEFAULT 'USD',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id),
  FOREIGN KEY (provider_id) REFERENCES ai_providers(id)
);

-- Social Accounts
CREATE TABLE IF NOT EXISTS social_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  platform TEXT NOT NULL, -- tiktok, instagram, youtube
  account_id TEXT,
  account_name TEXT,
  status TEXT DEFAULT 'disconnected',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- OAuth Credentials (encrypted at rest)
CREATE TABLE IF NOT EXISTS oauth_credentials (
  id TEXT PRIMARY KEY,
  social_account_id TEXT NOT NULL,
  access_token_encrypted TEXT,
  refresh_token_encrypted TEXT,
  expires_at TEXT,
  scopes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (social_account_id) REFERENCES social_accounts(id)
);

-- Publishing Jobs
CREATE TABLE IF NOT EXISTS publishing_jobs (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, uploading, processing, published, failed
  progress INTEGER,
  error TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Published Posts
CREATE TABLE IF NOT EXISTS published_posts (
  id TEXT PRIMARY KEY,
  publishing_job_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  platform_post_id TEXT,
  url TEXT,
  published_at TEXT,
  FOREIGN KEY (publishing_job_id) REFERENCES publishing_jobs(id)
);

-- Analytics Snapshots
CREATE TABLE IF NOT EXISTS analytics_snapshots (
  id TEXT PRIMARY KEY,
  published_post_id TEXT NOT NULL,
  views INTEGER,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER,
  captured_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (published_post_id) REFERENCES published_posts(id)
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- QA Runs
CREATE TABLE IF NOT EXISTS qa_runs (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  render_job_id TEXT,
  status TEXT DEFAULT 'pending', -- pending, running, passed, warnings, failed, rejected
  overall_score REAL,
  report_json TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id),
  FOREIGN KEY (render_job_id) REFERENCES render_jobs(id)
);

-- QA Checks
CREATE TABLE IF NOT EXISTS qa_checks (
  id TEXT PRIMARY KEY,
  qa_run_id TEXT NOT NULL,
  check_type TEXT NOT NULL,
  check_category TEXT NOT NULL, -- technical, content, safety
  passed INTEGER,
  severity TEXT, -- info, warning, failure
  details TEXT,
  evidence TEXT,
  suggested_action TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (qa_run_id) REFERENCES qa_runs(id)
);

-- QA Findings
CREATE TABLE IF NOT EXISTS qa_findings (
  id TEXT PRIMARY KEY,
  qa_check_id TEXT,
  video_job_id TEXT NOT NULL,
  finding_type TEXT NOT NULL,
  severity TEXT NOT NULL, -- info, warning, failure, rejected
  description TEXT,
  auto_repairable INTEGER DEFAULT 0,
  repaired INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (qa_check_id) REFERENCES qa_checks(id),
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Repair Attempts
CREATE TABLE IF NOT EXISTS repair_attempts (
  id TEXT PRIMARY KEY,
  finding_id TEXT NOT NULL,
  strategy TEXT NOT NULL, -- regenerate_asset, fallback_asset, remix_audio, rerender, regenerate_subtitles, retry_provider
  status TEXT DEFAULT 'pending', -- pending, running, success, failed, skipped
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  next_retry_at TEXT,
  idempotency_key TEXT UNIQUE,
  result TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (finding_id) REFERENCES qa_findings(id)
);

-- Workflow Events (persistent trace for restart recovery)
CREATE TABLE IF NOT EXISTS workflow_events (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  event_type TEXT NOT NULL, -- stage_started, stage_completed, stage_failed, repair_requested, approval_required, approved, rejected, budget_exceeded, emergency_stop
  stage TEXT,
  payload_json TEXT,
  correlation_id TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (workflow_id) REFERENCES workflows(id)
);

-- Asset Provenance
CREATE TABLE IF NOT EXISTS asset_provenance (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  video_job_id TEXT NOT NULL,
  origin TEXT NOT NULL, -- generated, imported, licensed, public_domain, user_upload
  provider TEXT,
  model TEXT,
  license TEXT,
  requires_disclosure INTEGER DEFAULT 0,
  disclosure_note TEXT,
  provenance_json TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Budget Policies
CREATE TABLE IF NOT EXISTS budget_policies (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL, -- video, provider, daily, monthly
  name TEXT,
  limit_cents INTEGER,
  warning_threshold REAL DEFAULT 0.8,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Approval Requests
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  video_job_id TEXT NOT NULL,
  requested_by TEXT DEFAULT 'qa_pipeline',
  status TEXT DEFAULT 'pending', -- pending, approved, rejected, revision_requested
  reviewer_notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  decided_at TEXT,
  FOREIGN KEY (video_job_id) REFERENCES video_jobs(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_video_jobs_user ON video_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_video_jobs_status ON video_jobs(status);
CREATE INDEX IF NOT EXISTS idx_workflows_video_job ON workflows(video_job_id);
CREATE INDEX IF NOT EXISTS idx_agent_runs_workflow ON agent_runs(workflow_id);
CREATE INDEX IF NOT EXISTS idx_media_assets_video_job ON media_assets(video_job_id);
CREATE INDEX IF NOT EXISTS idx_generated_clips_video_job ON generated_clips(video_job_id);
CREATE INDEX IF NOT EXISTS idx_render_jobs_video_job ON render_jobs(video_job_id);
CREATE INDEX IF NOT EXISTS idx_publishing_jobs_video_job ON publishing_jobs(video_job_id);
CREATE INDEX IF NOT EXISTS idx_published_posts_publishing_job ON published_posts(publishing_job_id);
CREATE INDEX IF NOT EXISTS idx_usage_records_user ON usage_records(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);

-- M30.3 Knowledge Graph (also ensured by knowledgeGraph/migrate.ts)
CREATE TABLE IF NOT EXISTS kg_nodes (
  id TEXT PRIMARY KEY,
  node_type TEXT NOT NULL,
  canonical_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'active',
  taxonomy_path TEXT,
  workspace_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  schema_version TEXT NOT NULL DEFAULT '1.0',
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kg_nodes_canonical ON kg_nodes(canonical_name);
CREATE INDEX IF NOT EXISTS idx_kg_nodes_type ON kg_nodes(node_type);

CREATE TABLE IF NOT EXISTS kg_aliases (
  alias_norm TEXT NOT NULL,
  node_id TEXT NOT NULL,
  alias_raw TEXT NOT NULL,
  PRIMARY KEY (alias_norm, node_id),
  FOREIGN KEY (node_id) REFERENCES kg_nodes(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_kg_aliases_norm ON kg_aliases(alias_norm);

CREATE TABLE IF NOT EXISTS kg_edges (
  id TEXT PRIMARY KEY,
  source_node_id TEXT NOT NULL,
  target_node_id TEXT NOT NULL,
  relationship_type TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  lifecycle TEXT NOT NULL DEFAULT 'ACTIVE',
  domain TEXT,
  link_kind TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (source_node_id) REFERENCES kg_nodes(id),
  FOREIGN KEY (target_node_id) REFERENCES kg_nodes(id)
);
CREATE INDEX IF NOT EXISTS idx_kg_edges_source ON kg_edges(source_node_id);
CREATE INDEX IF NOT EXISTS idx_kg_edges_target ON kg_edges(target_node_id);
CREATE INDEX IF NOT EXISTS idx_kg_edges_type ON kg_edges(relationship_type);
CREATE UNIQUE INDEX IF NOT EXISTS idx_kg_edges_dedupe
  ON kg_edges(source_node_id, target_node_id, relationship_type)
  WHERE lifecycle IN ('ACTIVE','PROPOSED');

CREATE TABLE IF NOT EXISTS kg_edge_evidence (
  evidence_id TEXT PRIMARY KEY,
  edge_id TEXT NOT NULL,
  claim_id TEXT,
  source_id TEXT,
  research_job_id TEXT,
  verification_status TEXT NOT NULL,
  independent_group TEXT,
  payload_json TEXT NOT NULL,
  FOREIGN KEY (edge_id) REFERENCES kg_edges(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_kg_edge_evidence_edge ON kg_edge_evidence(edge_id);

-- M30.4 AI Teacher (also ensured by teacher/migrate.ts)
CREATE TABLE IF NOT EXISTS teacher_learners (
  learner_id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS teacher_sessions (
  session_id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  phase TEXT NOT NULL,
  topic TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_teacher_sessions_learner ON teacher_sessions(learner_id);
