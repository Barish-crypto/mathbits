# M30.4 Architecture

```mermaid
flowchart TB
  UI[Teacher Studio] --> API["/api/teacher/*"]
  API --> Orch[TeacherOrchestrator]
  Orch --> Learner[LearnerModel]
  Orch --> Plan[PedagogicalPlanner]
  Orch --> Explain[ExplanationEngine]
  Orch --> Soc[SocraticEngine]
  Orch --> Eval[AnswerEvaluator]
  Orch --> Misc[MisconceptionDetector]
  Orch --> Graph[M30.3 Graph]
  Orch --> Research[M30.2 Research]
  Orch --> KO[M30.1 Knowledge]
  Orch --> Provider[ProviderRouter offline-first]
```

**Rule:** Scientific claims cite KO / graph / research evidence. Simplifications are labeled. Offline mode still delivers structured lessons from deterministic engines.
