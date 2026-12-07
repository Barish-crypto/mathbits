/**
 * Extensible relationship type registry — semantics not hardcoded in UI.
 */
import type { KgRelationshipType } from "./types.js";

export interface RelationTypeSpec {
  type: KgRelationshipType;
  inverse?: KgRelationshipType;
  /** Hierarchy / prerequisite edges that must remain acyclic */
  acyclic: boolean;
  allowsCausalInterpretation: boolean;
  description: string;
}

const SPECS: RelationTypeSpec[] = [
  { type: "IS_A", inverse: undefined, acyclic: true, allowsCausalInterpretation: false, description: "Taxonomic subtype" },
  { type: "INSTANCE_OF", acyclic: true, allowsCausalInterpretation: false, description: "Instance of a class" },
  { type: "PART_OF", inverse: "HAS_COMPONENT", acyclic: true, allowsCausalInterpretation: false, description: "Composition" },
  { type: "HAS_COMPONENT", inverse: "PART_OF", acyclic: true, allowsCausalInterpretation: false, description: "Has part" },
  { type: "SUBDOMAIN_OF", acyclic: true, allowsCausalInterpretation: false, description: "Domain hierarchy" },
  { type: "BELONGS_TO", acyclic: true, allowsCausalInterpretation: false, description: "Belongs to topic/domain" },
  { type: "CONTAINS", acyclic: true, allowsCausalInterpretation: false, description: "Contains topic/concept" },
  { type: "REQUIRES", inverse: "ENABLES", acyclic: true, allowsCausalInterpretation: false, description: "Hard requirement" },
  { type: "DEPENDS_ON", acyclic: true, allowsCausalInterpretation: false, description: "Dependency" },
  { type: "ENABLES", acyclic: false, allowsCausalInterpretation: false, description: "Enables capability" },
  { type: "CONSTRAINS", acyclic: false, allowsCausalInterpretation: false, description: "Constrains" },
  { type: "PRODUCES", acyclic: false, allowsCausalInterpretation: false, description: "Produces" },
  { type: "TRANSFORMS_INTO", acyclic: false, allowsCausalInterpretation: false, description: "Transforms into" },
  { type: "REGULATES", acyclic: false, allowsCausalInterpretation: true, description: "Regulates" },
  { type: "INFLUENCES", acyclic: false, allowsCausalInterpretation: false, description: "Influences (non-causal claim by default)" },
  { type: "INTERACTS_WITH", acyclic: false, allowsCausalInterpretation: false, description: "Interaction" },
  { type: "USES_EQUATION", acyclic: false, allowsCausalInterpretation: false, description: "Uses equation" },
  { type: "SOLVES", acyclic: false, allowsCausalInterpretation: false, description: "Solves" },
  { type: "OPTIMIZES", acyclic: false, allowsCausalInterpretation: false, description: "Optimizes objective" },
  { type: "GENERALIZES", acyclic: true, allowsCausalInterpretation: false, description: "Generalizes" },
  { type: "SPECIALIZES", acyclic: true, allowsCausalInterpretation: false, description: "Specializes" },
  { type: "IMPLEMENTS", acyclic: false, allowsCausalInterpretation: false, description: "Implements" },
  { type: "DERIVED_FROM", acyclic: true, allowsCausalInterpretation: false, description: "Derived from" },
  { type: "EQUIVALENT_UNDER_ASSUMPTIONS", acyclic: false, allowsCausalInterpretation: false, description: "Equivalent under assumptions" },
  { type: "APPROXIMATES", acyclic: false, allowsCausalInterpretation: false, description: "Approximates" },
  { type: "OBSERVED_IN", acyclic: false, allowsCausalInterpretation: false, description: "Observed in" },
  { type: "SUPPORTED_BY", acyclic: false, allowsCausalInterpretation: false, description: "Supported by" },
  { type: "CONTRADICTED_BY", acyclic: false, allowsCausalInterpretation: false, description: "Contradicted by" },
  { type: "TESTED_BY", acyclic: false, allowsCausalInterpretation: false, description: "Tested by" },
  { type: "PREDICTS", acyclic: false, allowsCausalInterpretation: false, description: "Predicts" },
  { type: "EXPLAINS", acyclic: false, allowsCausalInterpretation: false, description: "Explains" },
  { type: "CORRELATES_WITH", acyclic: false, allowsCausalInterpretation: false, description: "Correlation ≠ causation" },
  { type: "CAUSES", acyclic: true, allowsCausalInterpretation: true, description: "Causal claim — requires strong evidence" },
  { type: "ASSOCIATED_WITH", acyclic: false, allowsCausalInterpretation: false, description: "Loose association" },
  { type: "HAS_EVIDENCE", acyclic: false, allowsCausalInterpretation: false, description: "Has evidence node/ref" },
  { type: "PREREQUISITE_OF", acyclic: true, allowsCausalInterpretation: false, description: "Learning prerequisite" },
  { type: "LEADS_TO", acyclic: false, allowsCausalInterpretation: false, description: "Leads to (learning path)" },
  { type: "COMPARED_WITH", acyclic: false, allowsCausalInterpretation: false, description: "Compared with" },
  { type: "ANALOGOUS_TO", acyclic: false, allowsCausalInterpretation: false, description: "Analogy — not equivalence" },
  { type: "APPLIED_IN", acyclic: false, allowsCausalInterpretation: false, description: "Applied in" },
  { type: "EXAMPLE_OF", acyclic: false, allowsCausalInterpretation: false, description: "Example of" },
];

const BY_TYPE = new Map(SPECS.map((s) => [s.type, s]));

export function listRelationTypes(): RelationTypeSpec[] {
  return SPECS.slice();
}

export function getRelationType(type: string): RelationTypeSpec | null {
  return BY_TYPE.get(type as KgRelationshipType) ?? null;
}

export function assertValidRelationType(type: string): asserts type is KgRelationshipType {
  if (!BY_TYPE.has(type as KgRelationshipType)) {
    throw new Error(`Unknown relationship type: ${type}`);
  }
}

export function isAcyclicRelation(type: KgRelationshipType): boolean {
  return BY_TYPE.get(type)?.acyclic === true;
}

export function allowsCausalInterpretation(type: KgRelationshipType): boolean {
  return BY_TYPE.get(type)?.allowsCausalInterpretation === true;
}
