/**
 * Educational Gradient Descent subgraph.
 * Statuses are honest: textbook structural links = STRONGLY_SUPPORTED with local corpus refs.
 * Cross-domain analogies = UNVERIFIED / speculative — never auto-VERIFIED.
 */
import { randomUUID } from "node:crypto";
import { upsertEdge, upsertNode, getNode } from "../store.js";
import type { KgEdge, KgNode, KgRelationshipType } from "../types.js";

const NOW = "2026-12-08T00:00:00.000Z";

function node(partial: {
  id: string;
  nodeType: KgNode["nodeType"];
  canonicalName: string;
  description: string;
  domainIds?: string[];
  aliases?: string[];
  taxonomyPath?: string;
  tags?: string[];
  attributes?: Record<string, unknown>;
  definitions?: string[];
  sourceReferences?: string[];
}): void {
  if (getNode(partial.id)) return;
  upsertNode({
    id: partial.id,
    nodeType: partial.nodeType,
    canonicalName: partial.canonicalName,
    description: partial.description,
    language: "en",
    status: "active",
    domainIds: partial.domainIds || [],
    aliases: partial.aliases || [],
    taxonomyPath: partial.taxonomyPath,
    definitions: partial.definitions || [],
    attributes: partial.attributes || {},
    tags: partial.tags || [],
    sourceReferences: partial.sourceReferences || ["local-boyd-convex-opt"],
    provenance: {
      origin: "seed",
      note: "Educational seed for M30.3; not a claim of exhaustive science coverage",
      knowledgeObjectId: partial.id === "kg-gradient-descent" ? "model-gradient-descent" : undefined,
      sourceIds: ["local-boyd-convex-opt", "local-ruder-gd-overview"],
    },
  });
}

function edge(
  source: string,
  target: string,
  relationshipType: KgRelationshipType,
  description: string,
  verificationStatus: KgEdge["verificationStatus"],
  extra?: Partial<KgEdge>
): void {
  const id = `edge-${source}-${relationshipType}-${target}`.slice(0, 120);
  try {
    upsertEdge({
      id,
      sourceNodeId: source,
      targetNodeId: target,
      relationshipType,
      description,
      context: extra?.context,
      conditions: extra?.conditions || [],
      assumptions: extra?.assumptions || [],
      domain: extra?.domain,
      evidenceRefs: extra?.evidenceRefs || [
        {
          evidenceId: `ev-${id}`,
          edgeId: id,
          sourceId: "local-boyd-convex-opt",
          note: "Seed structural link grounded in local textbook/corpus metadata — not peer-review certification",
          verificationStatus,
          independentGroup: "local-boyd",
        },
      ],
      sourceReferences: extra?.sourceReferences || ["local-boyd-convex-opt"],
      verificationStatus,
      lifecycle: "ACTIVE",
      provenance: {
        origin: "seed",
        note: "Seeded educational relationship",
        sourceIds: ["local-boyd-convex-opt"],
      },
      linkKind: extra?.linkKind,
      allowVerifiedWrite: false,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/duplicate/i.test(msg)) return;
    throw e;
  }
}

/** Idempotent seed — safe to call on API status / tests. */
export function seedGradientDescentSubgraph(): { nodes: number; edges: number } {
  node({
    id: "kg-domain-mathematics",
    nodeType: "DOMAIN",
    canonicalName: "Mathematics",
    domainIds: ["mathematics"],
    taxonomyPath: "03/mathematics",
    description: "Formal mathematics and optimization foundations.",
    aliases: ["Math"],
  });
  node({
    id: "kg-calculus",
    nodeType: "TOPIC",
    canonicalName: "Calculus",
    domainIds: ["mathematics"],
    description: "Differential and integral calculus.",
    aliases: ["Differential calculus"],
  });
  node({
    id: "kg-derivatives",
    nodeType: "CONCEPT",
    canonicalName: "Derivatives",
    domainIds: ["mathematics"],
    description: "Instantaneous rate of change; foundation for gradients.",
    aliases: ["Derivative"],
  });
  node({
    id: "kg-gradients",
    nodeType: "CONCEPT",
    canonicalName: "Gradients",
    domainIds: ["mathematics"],
    description: "Vector of partial derivatives of a scalar field.",
    aliases: ["Gradient vector"],
  });
  node({
    id: "kg-optimization",
    nodeType: "TOPIC",
    canonicalName: "Optimization",
    domainIds: ["mathematics"],
    description: "Finding minima/maxima of objectives under constraints.",
    aliases: ["Mathematical optimization"],
  });
  node({
    id: "kg-convexity",
    nodeType: "CONCEPT",
    canonicalName: "Convexity",
    domainIds: ["mathematics"],
    description: "Convex sets/functions enabling strong optimization guarantees.",
  });
  node({
    id: "kg-convergence",
    nodeType: "CONCEPT",
    canonicalName: "Convergence",
    domainIds: ["mathematics"],
    description: "Approach of iterative methods toward a limit/stationary point.",
  });
  node({
    id: "kg-gradient-descent",
    nodeType: "MATHEMATICAL_MODEL",
    canonicalName: "Gradient Descent",
    domainIds: ["mathematics", "ai-ml"],
    description:
      "Iterative first-order method θ ← θ − η∇J(θ). Linked to M30.1 model-gradient-descent.",
    aliases: ["GD", "Steepest descent"],
    tags: ["m301:model-gradient-descent"],
    attributes: { knowledgeObjectId: "model-gradient-descent" },
  });
  node({
    id: "kg-learning-rate",
    nodeType: "PARAMETER",
    canonicalName: "Learning Rate",
    domainIds: ["mathematics", "ai-ml"],
    description: "Step size η in gradient updates.",
    aliases: ["Step size", "η"],
  });
  node({
    id: "kg-machine-learning",
    nodeType: "DOMAIN",
    canonicalName: "Machine Learning",
    domainIds: ["ai-ml"],
    taxonomyPath: "02/ai-ml",
    description: "Learning predictive models from data.",
    aliases: ["ML"],
  });
  node({
    id: "kg-training",
    nodeType: "COMPUTATIONAL_PROCESS",
    canonicalName: "Training",
    domainIds: ["ai-ml"],
    description: "Parameter fitting process for learning models.",
  });
  node({
    id: "kg-loss-functions",
    nodeType: "CONCEPT",
    canonicalName: "Loss Functions",
    domainIds: ["ai-ml"],
    description: "Objectives measuring prediction error.",
    aliases: ["Cost function", "Objective"],
  });
  node({
    id: "kg-neural-networks",
    nodeType: "TOPIC",
    canonicalName: "Neural Networks",
    domainIds: ["ai-ml"],
    description: "Layered parameterized function approximators.",
  });
  node({
    id: "kg-backpropagation",
    nodeType: "ALGORITHM",
    canonicalName: "Backpropagation",
    domainIds: ["ai-ml"],
    description: "Reverse-mode differentiation through a computational graph.",
    aliases: ["Backprop"],
  });
  node({
    id: "kg-weights",
    nodeType: "VARIABLE",
    canonicalName: "Weights",
    domainIds: ["ai-ml"],
    description: "Trainable parameters of a neural network.",
    aliases: ["Parameters"],
  });

  // Hierarchical / prerequisite structure
  edge("kg-calculus", "kg-domain-mathematics", "BELONGS_TO", "Calculus is a mathematics topic", "STRONGLY_SUPPORTED");
  edge("kg-optimization", "kg-domain-mathematics", "BELONGS_TO", "Optimization is a mathematics topic", "STRONGLY_SUPPORTED");
  edge("kg-derivatives", "kg-calculus", "BELONGS_TO", "Derivatives taught within calculus", "STRONGLY_SUPPORTED");
  edge("kg-gradients", "kg-calculus", "BELONGS_TO", "Gradients build on multivariable calculus", "STRONGLY_SUPPORTED");
  edge("kg-gradients", "kg-derivatives", "REQUIRES", "Gradients require partial derivatives", "STRONGLY_SUPPORTED", {
    conditions: ["Differentiable scalar objective"],
  });
  edge("kg-convexity", "kg-optimization", "BELONGS_TO", "Convexity is central in optimization theory", "STRONGLY_SUPPORTED");
  edge("kg-convergence", "kg-optimization", "BELONGS_TO", "Convergence analysis is part of optimization", "STRONGLY_SUPPORTED");
  edge("kg-gradient-descent", "kg-optimization", "BELONGS_TO", "GD is an optimization method", "STRONGLY_SUPPORTED");
  edge("kg-gradient-descent", "kg-gradients", "REQUIRES", "GD uses the gradient of the objective", "STRONGLY_SUPPORTED");
  edge("kg-gradient-descent", "kg-learning-rate", "HAS_COMPONENT", "GD update includes learning rate η", "STRONGLY_SUPPORTED");
  edge("kg-derivatives", "kg-gradient-descent", "PREREQUISITE_OF", "Derivative/gradient literacy precedes GD", "PARTIALLY_SUPPORTED", {
    linkKind: "formal_dependence",
  });
  edge("kg-convexity", "kg-convergence", "CONSTRAINS", "Convexity assumptions strengthen convergence guarantees", "STRONGLY_SUPPORTED", {
    conditions: ["Applies under stated convexity/smoothness hypotheses"],
    assumptions: ["Not a claim of global optimality for arbitrary nonconvex J"],
  });

  // ML application cluster
  edge("kg-training", "kg-machine-learning", "BELONGS_TO", "Training is an ML process", "STRONGLY_SUPPORTED", {
    evidenceRefs: [
      {
        evidenceId: `ev-${randomUUID()}`,
        edgeId: "tmp",
        sourceId: "local-ruder-gd-overview",
        note: "Educational survey/preprint corpus — not peer-reviewed certification",
        verificationStatus: "PARTIALLY_SUPPORTED",
        independentGroup: "local-ruder",
      },
    ],
    sourceReferences: ["local-ruder-gd-overview"],
  });
  edge("kg-loss-functions", "kg-machine-learning", "BELONGS_TO", "Loss functions are ML objectives", "PARTIALLY_SUPPORTED", {
    sourceReferences: ["local-ruder-gd-overview"],
  });
  edge("kg-gradient-descent", "kg-training", "APPLIED_IN", "GD commonly used to train parametric models", "PARTIALLY_SUPPORTED", {
    sourceReferences: ["local-ruder-gd-overview"],
    linkKind: "empirical",
  });
  edge("kg-gradient-descent", "kg-loss-functions", "OPTIMIZES", "GD optimizes a loss/objective J(θ)", "STRONGLY_SUPPORTED");
  edge("kg-backpropagation", "kg-neural-networks", "BELONGS_TO", "Backprop is the standard NN training algorithm component", "PARTIALLY_SUPPORTED", {
    sourceReferences: ["local-ruder-gd-overview"],
  });
  edge("kg-weights", "kg-neural-networks", "PART_OF", "Weights are NN parameters", "PARTIALLY_SUPPORTED");
  edge("kg-backpropagation", "kg-gradient-descent", "ENABLES", "Backprop supplies gradients for GD-style updates", "PARTIALLY_SUPPORTED", {
    linkKind: "shared_structure",
    conditions: ["For differentiable computational graphs"],
  });
  edge("kg-machine-learning", "kg-optimization", "ANALOGOUS_TO", "ML training often framed as optimization — analogy/shared structure, not identity", "UNVERIFIED", {
    linkKind: "functional_analogy",
    assumptions: ["Do not treat ML practice as equivalent to convex optimization theory"],
  });

  return { nodes: 15, edges: 20 };
}
