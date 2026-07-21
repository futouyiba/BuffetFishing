import { describe, expect, it } from "vitest";
import {
  getV7FormalContentSourceAudit,
  V7_FORMAL_CONTENT_MANIFEST,
  type V7FormalContentManifest
} from "./v7FormalContentManifest";

describe("V7 formal content source manifest", () => {
  it("keeps the current theme, species, and economy packages as explicit seed candidates", () => {
    const audit = getV7FormalContentSourceAudit({ isSeedData: true });

    expect(audit.manifestVersion).toBe("0.1.0");
    expect(audit.checkedAt).toBe("2026-07-21");
    expect(audit.stage).toBe("source-gaps");
    expect(audit.validationStatus).toBe("not-validated");
    expect(audit.runtimeDataState).toBe("seed-data");
    expect(audit.integrityErrors).toEqual([]);
    expect(audit.counts).toEqual({
      packages: 3,
      sourcesIdentified: 2,
      fieldsRequired: 21,
      fieldsMapped: 0,
      candidateBindings: 6,
      fieldsMissing: 21,
      formalReady: 0,
      reviewConflicts: 2
    });
    expect(audit.packages.map((item) => [item.id, item.valueState, item.sourceState])).toEqual([
      ["second-water-theme", "seed-candidate", "source-gap"],
      ["w5-species", "seed-candidate", "source-identified"],
      ["w5-economy", "seed-candidate", "source-identified"]
    ]);
    expect(audit.packages.every((item) => item.missingFields.length === item.requiredFields.length && !item.formalReady)).toBe(true);
  });

  it("records exact candidate ranges without treating them as formal field bindings", () => {
    const sourceById = Object.fromEntries(V7_FORMAL_CONTENT_MANIFEST.sources.map((source) => [source.id, source]));
    const species = V7_FORMAL_CONTENT_MANIFEST.packages.find((item) => item.id === "w5-species");
    const economy = V7_FORMAL_CONTENT_MANIFEST.packages.find((item) => item.id === "w5-economy");

    expect(sourceById["feishu-fg-v3-r325"].revision).toBe("325");
    expect(sourceById["feishu-numeric-master-r6833"].revision).toBe("6833");
    expect(species?.sourceIds).toEqual(expect.arrayContaining(["feishu-fg-v3-r325", "feishu-numeric-master-r6833"]));
    expect(economy?.sourceIds).toEqual(expect.arrayContaining(["feishu-fg-v3-r325", "feishu-numeric-master-r6833"]));
    expect(species?.fieldBindings.map((binding) => binding.sourceRange)).toEqual([
      "重量段定义!A6:F6",
      "主控锚点!A15:F17；单位时间条数计算!A14:P16",
      "目标鱼玩法类型!A4:D4"
    ]);
    expect(economy?.fieldBindings.map((binding) => binding.sourceRange)).toEqual([
      "维修消耗明细!A14:O16",
      "可重复收益!A14:G16；主控锚点!A15:N17",
      "鱼市产出!B32:I32"
    ]);
    expect([...(species?.fieldBindings ?? []), ...(economy?.fieldBindings ?? [])].every((binding) => binding.valueState === "candidate")).toBe(true);
    expect(species?.sourceConflicts).toHaveLength(1);
    expect(economy?.sourceConflicts).toHaveLength(1);
  });

  it("rejects a label-only attempt to upgrade a package to validated", () => {
    const tampered: V7FormalContentManifest = {
      ...V7_FORMAL_CONTENT_MANIFEST,
      packages: V7_FORMAL_CONTENT_MANIFEST.packages.map((item) => item.id === "w5-species"
        ? { ...item, valueState: "validated-config" }
        : item)
    };

    const audit = getV7FormalContentSourceAudit({ isSeedData: false }, tampered);

    expect(audit.runtimeDataState).toBe("unattested-adapter");
    expect(audit.validationStatus).toBe("not-validated");
    expect(audit.integrityErrors).toContain("w5-species:illegal-formal-upgrade");
    expect(audit.packages.find((item) => item.id === "w5-species")?.formalReady).toBe(false);
  });

  it("requires field-level validated evidence, approval, and an effective version together", () => {
    const packageTemplate = V7_FORMAL_CONTENT_MANIFEST.packages.find((item) => item.id === "w5-economy");
    if (!packageTemplate) throw new Error("missing W5 economy package");
    const readyManifest: V7FormalContentManifest = {
      ...V7_FORMAL_CONTENT_MANIFEST,
      packages: [{
        ...packageTemplate,
        valueState: "validated-config",
        sourceState: "field-mapped",
        fieldBindings: packageTemplate.requiredFields.map((fieldId) => ({
          fieldId,
          sourceId: "feishu-fg-v3-r325",
          sourceRange: `正式映射/${fieldId}`,
          sourceRevision: "325",
          valueState: "validated",
          evidenceIds: [`evidence-${fieldId}`],
          observedValueSummary: `validated ${fieldId}`,
          adaptationNote: "approved adapter"
        })),
        sourceConflicts: [],
        approvalRef: "economy-review-001",
        effectiveVersion: "v7-economy-1"
      }]
    };

    const audit = getV7FormalContentSourceAudit({ isSeedData: false }, readyManifest);

    expect(audit.integrityErrors).toEqual([]);
    expect(audit.stage).toBe("formal-config-ready");
    expect(audit.validationStatus).toBe("formal-config-ready");
    expect(audit.counts.formalReady).toBe(1);
    expect(audit.counts.fieldsMissing).toBe(0);
  });
});
