import type { FishingData } from "../domain/types";

export type V7FormalContentPackageId = "second-water-theme" | "w5-species" | "w5-economy";
export type V7FormalContentSourceState = "source-gap" | "source-identified" | "field-mapped";
export type V7FormalContentValueState = "seed-candidate" | "validated-config" | "active-config";
export type V7FormalFieldValueState = "proposal" | "candidate" | "calibrating" | "validated" | "active";

export interface V7FormalContentSourceReference {
  id: string;
  label: string;
  kind: "local-contract" | "upstream-fact-source" | "runtime-adapter";
  revision: string;
  authority: "candidate-contract" | "active-governance" | "field-status-dependent" | "runtime-only";
  scope: string;
}

export interface V7FormalContentFieldBinding {
  fieldId: string;
  sourceId: string;
  sourceRange: string;
  sourceRevision: string;
  valueState: V7FormalFieldValueState;
  evidenceIds: string[];
  observedValueSummary: string;
  adaptationNote: string;
}

export interface V7FormalContentSourceConflict {
  id: string;
  fieldId: string;
  sourceIds: string[];
  sourceRanges: string[];
  status: "review-required";
  summary: string;
}

export interface V7FormalContentPackage {
  id: V7FormalContentPackageId;
  label: string;
  valueState: V7FormalContentValueState;
  sourceState: V7FormalContentSourceState;
  summary: string;
  sourceIds: string[];
  requiredFields: string[];
  fieldBindings: V7FormalContentFieldBinding[];
  sourceConflicts: V7FormalContentSourceConflict[];
  activationGates: string[];
  approvalRef: string | null;
  effectiveVersion: string | null;
}

export interface V7FormalContentManifest {
  schema: "buffetfishing-v7-formal-content-manifest";
  version: "0.1.0";
  checkedAt: "2026-07-21";
  sources: V7FormalContentSourceReference[];
  packages: V7FormalContentPackage[];
}

export interface V7FormalContentPackageAudit extends V7FormalContentPackage {
  mappedFieldCount: number;
  candidateBindingCount: number;
  missingFields: string[];
  formalReady: boolean;
}

export interface V7FormalContentSourceAudit {
  manifestVersion: string;
  checkedAt: string;
  stage: "source-gaps" | "field-mapping-required" | "formal-config-ready";
  validationStatus: "not-validated" | "formal-config-ready";
  runtimeDataState: "seed-data" | "unattested-adapter";
  packages: V7FormalContentPackageAudit[];
  sources: V7FormalContentSourceReference[];
  counts: {
    packages: number;
    sourcesIdentified: number;
    fieldsRequired: number;
    fieldsMapped: number;
    candidateBindings: number;
    fieldsMissing: number;
    formalReady: number;
    reviewConflicts: number;
  };
  integrityErrors: string[];
  summary: string;
}

export const V7_FORMAL_CONTENT_MANIFEST: V7FormalContentManifest = {
  schema: "buffetfishing-v7-formal-content-manifest",
  version: "0.1.0",
  checkedAt: "2026-07-21",
  sources: [
    {
      id: "g6-w5-content-contract-v0.1",
      label: "G6 W5 第二淡水水域软成长内容合同",
      kind: "local-contract",
      revision: "v0.1",
      authority: "candidate-contract",
      scope: "第二水域课程、区域职责、三路线、失败恢复；明确不激活正式名称、鱼重、公式或奖励。"
    },
    {
      id: "g6-content-review-v0.1",
      label: "G6 第二内容段、软成长与初始循环整体复核",
      kind: "local-contract",
      revision: "v0.1",
      authority: "candidate-contract",
      scope: "登记正式主题、鱼种、重量、时长、钩牢、张力与经济的证据债。"
    },
    {
      id: "product-authority-table-v0.1",
      label: "产品设计权威决策总表",
      kind: "local-contract",
      revision: "v0.1",
      authority: "active-governance",
      scope: "C-09、C-15 与 X-20：正式值先读两张事实表，冲突须评审，两表均缺失才登记 source_gap。"
    },
    {
      id: "g0-authoritative-variable-map-v0.1",
      label: "G0 权威变量与跨系统依赖表",
      kind: "local-contract",
      revision: "v0.1",
      authority: "active-governance",
      scope: "规定 revision／页签／字段级来源、生命周期与程序适配所需元数据。"
    },
    {
      id: "v7-formal-source-adapter-v0.1",
      label: "V7 正式内容字段来源适配草案",
      kind: "local-contract",
      revision: "v0.1",
      authority: "candidate-contract",
      scope: "固定 W5/V3/T5 编号区别、六条候选字段定位、两项口径冲突与继续保持的 source_gap。"
    },
    {
      id: "feishu-fg-v3-r325",
      label: "FG 数值设计 v3 总表",
      kind: "upstream-fact-source",
      revision: "325",
      authority: "field-status-dependent",
      scope: "重量段、主控、鱼篮、单位时间、消耗、产出、准入与账本；字段状态需逐项核对。"
    },
    {
      id: "feishu-numeric-master-r6833",
      label: "数值设计总表",
      kind: "upstream-fact-source",
      revision: "6833",
      authority: "field-status-dependent",
      scope: "公式汇总、鱼／钓法、场景、钓具、鱼力、搏鱼时间、任务、鱼市与活跃产出语义。"
    },
    {
      id: "runtime-seed-adapter-v2",
      label: "网页游戏 v2 seed 运行适配",
      kind: "runtime-adapter",
      revision: "local-2026-07-21",
      authority: "runtime-only",
      scope: "当前可玩探针；生成鱼种、重量段、消耗、价格、路线和第二水域候选展示，不是正式事实源。"
    }
  ],
  packages: [
    {
      id: "second-water-theme",
      label: "第二水域主题与空间",
      valueState: "seed-candidate",
      sourceState: "source-gap",
      summary: "产品职责与区域问题已形成，但正式主题、名称、区域数量、空间资产和叙事身份没有事实源字段。",
      sourceIds: ["g6-w5-content-contract-v0.1", "g6-content-review-v0.1", "product-authority-table-v0.1", "v7-formal-source-adapter-v0.1", "runtime-seed-adapter-v2"],
      requiredFields: ["venue.theme_id", "venue.display_name", "venue.region_roster", "venue.spatial_asset_set", "venue.narrative_identity"],
      fieldBindings: [],
      sourceConflicts: [],
      activationGates: ["确定正式内容事实源", "绑定每个空间字段的 revision／范围", "完成资产评审与窄屏可读性证据"],
      approvalRef: null,
      effectiveVersion: null
    },
    {
      id: "w5-species",
      label: "W5 鱼种与搏鱼分布",
      valueState: "seed-candidate",
      sourceState: "source-identified",
      summary: "两张数值表已被识别为候选事实源，但 W5 正式鱼种、鱼重与行为字段尚未逐项映射和批准。",
      sourceIds: ["g6-w5-content-contract-v0.1", "g6-content-review-v0.1", "g0-authoritative-variable-map-v0.1", "v7-formal-source-adapter-v0.1", "feishu-fg-v3-r325", "feishu-numeric-master-r6833", "runtime-seed-adapter-v2"],
      requiredFields: ["fish.species_roster", "fish.weight_distribution", "fish.content_roles", "fight.duration_distribution", "fight.hook_holding_distribution", "fight.tension_distribution", "fight.behavior_profile"],
      fieldBindings: [
        {
          fieldId: "fish.weight_distribution",
          sourceId: "feishu-fg-v3-r325",
          sourceRange: "重量段定义!A6:F6",
          sourceRevision: "325",
          valueState: "candidate",
          evidenceIds: ["lark-read-r325-2026-07-21"],
          observedValueSummary: "重量段 5：基准 2.4 kg，期望 1.9–3.1 kg，标准拉力 3 kgf。",
          adaptationNote: "只登记 W5 压力窗；不据此选定正式鱼种、个体分布或运行权重。"
        },
        {
          fieldId: "fight.duration_distribution",
          sourceId: "feishu-fg-v3-r325",
          sourceRange: "主控锚点!A15:F17；单位时间条数计算!A14:P16",
          sourceRevision: "325",
          valueState: "candidate",
          evidenceIds: ["lark-read-r325-2026-07-21"],
          observedValueSummary: "三种提纯篮的成功搏鱼候选均为 42 s，失败耗时 25 s，单位时间 71/69/66 条。",
          adaptationNote: "与总表多种钓具/路亚口径冲突，必须先确定 benchmark profile 和单位语义。"
        },
        {
          fieldId: "fight.behavior_profile",
          sourceId: "feishu-fg-v3-r325",
          sourceRange: "目标鱼玩法类型!A4:D4",
          sourceRevision: "325",
          valueState: "candidate",
          evidenceIds: ["lark-read-r325-2026-07-21"],
          observedValueSummary: "爆发冲击型：洗腮、冲刺、断线风险；适用于路亚、黑鲈与鲑鳟。",
          adaptationNote: "只有高层体验类型，没有跃水、钻障、松线或阶段状态的可执行参数。"
        }
      ],
      sourceConflicts: [
        {
          id: "w5-duration-profile-conflict-r325-r6833",
          fieldId: "fight.duration_distribution",
          sourceIds: ["feishu-fg-v3-r325", "feishu-numeric-master-r6833"],
          sourceRanges: ["主控锚点!A15:F17", "搏鱼时间!A8:F8；A28:F28", "鱼总表-钓法!B278:S280"],
          status: "review-required",
          summary: "V3 为 42 s；总表同一 2.4 kg 段给出标准竿 44 s、渐进钓具 14.2 s，路亚篮又为 36.8/46 s。需先裁决钓具与篮子口径，不能任选其一。"
        }
      ],
      activationGates: ["完成两表字段映射与冲突记录", "普通 W5 先于尾部目标通过运行验证", "标杆、遥测与玩家证据通过激活门"],
      approvalRef: null,
      effectiveVersion: null
    },
    {
      id: "w5-economy",
      label: "W5 路线经济与恢复",
      valueState: "seed-candidate",
      sourceState: "source-identified",
      summary: "消耗、产出与账本的上游范围已知；U5、BRP5、旧场恢复窗、拟饵损失和奖励仍是运行压力候选。",
      sourceIds: ["g6-w5-content-contract-v0.1", "g6-content-review-v0.1", "product-authority-table-v0.1", "g0-authoritative-variable-map-v0.1", "v7-formal-source-adapter-v0.1", "feishu-fg-v3-r325", "feishu-numeric-master-r6833", "runtime-seed-adapter-v2"],
      requiredFields: ["economy.u5", "economy.old_water_income_window", "economy.brp5", "economy.operating_reserve", "economy.route_attempt_cost", "economy.lure_loss_cost", "economy.repair_cost", "economy.session_output", "economy.reward_budget"],
      fieldBindings: [
        {
          fieldId: "economy.repair_cost",
          sourceId: "feishu-fg-v3-r325",
          sourceRange: "维修消耗明细!A14:O16",
          sourceRevision: "325",
          valueState: "candidate",
          evidenceIds: ["lark-read-r325-2026-07-21"],
          observedValueSummary: "重量段 5 单次维修成本候选 1,376，三篮单位时间维修消耗 97,696/94,944/90,816。",
          adaptationNote: "源值量纲远大于网页 LOOP 探针；在货币单位适配和运行证据前不得直接替换。"
        },
        {
          fieldId: "economy.session_output",
          sourceId: "feishu-fg-v3-r325",
          sourceRange: "可重复收益!A14:G16；主控锚点!A15:N17",
          sourceRevision: "325",
          valueState: "candidate",
          evidenceIds: ["lark-read-r325-2026-07-21"],
          observedValueSummary: "重量段 5 三篮循环收益速度 85,200/115,920/182,160 每小时，目标 RTP 120%/100%/98%。",
          adaptationNote: "这是全局重量段/篮子候选，不是第二水域三路线的标准 Session 净 LOOP。"
        },
        {
          fieldId: "economy.reward_budget",
          sourceId: "feishu-numeric-master-r6833",
          sourceRange: "鱼市产出!B32:I32",
          sourceRevision: "6833",
          valueState: "candidate",
          evidenceIds: ["lark-read-r6833-2026-07-21"],
          observedValueSummary: "重量段 5 的鱼市经验与固定/玩法/挑战金币预算已有候选行。",
          adaptationNote: "鱼市预算不是 MP/RP、首次试用或 W5 路线奖励；只能作为上游预算约束。"
        }
      ],
      sourceConflicts: [
        {
          id: "w5-output-unit-contract-r325-r6833",
          fieldId: "economy.session_output",
          sourceIds: ["feishu-fg-v3-r325", "feishu-numeric-master-r6833"],
          sourceRanges: ["可重复收益!A14:G16", "鱼总表-钓法!B278:S280"],
          status: "review-required",
          summary: "V3 使用重量段 5 三篮小时收益；总表路亚区使用外显 W2/内部 T5 与四档 icon 价格。编号、货币单位和篮子语义未适配前不能相互覆盖。"
        }
      ],
      activationGates: ["完成单位时间、消耗、产出与恢复字段映射", "三路线 Session 账与失败恢复分布通过", "经济负责人批准 evidence_id 与 effective_version"],
      approvalRef: null,
      effectiveVersion: null
    }
  ]
};

function isFormalFieldState(state: V7FormalFieldValueState) {
  return state === "validated" || state === "active";
}

/** 审计静态来源清单；缺失字段保持缺失，任何 candidate 都不能仅靠代码或 UI 标签升级。 */
export function getV7FormalContentSourceAudit(
  data: Pick<FishingData, "isSeedData">,
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): V7FormalContentSourceAudit {
  const sourceIds = new Set(manifest.sources.map((source) => source.id));
  const integrityErrors: string[] = [];
  if (sourceIds.size !== manifest.sources.length) integrityErrors.push("duplicate-source-id");
  if (new Set(manifest.packages.map((item) => item.id)).size !== manifest.packages.length) integrityErrors.push("duplicate-package-id");

  const packages = manifest.packages.map((item): V7FormalContentPackageAudit => {
    for (const sourceId of item.sourceIds) {
      if (!sourceIds.has(sourceId)) integrityErrors.push(`${item.id}:unknown-source:${sourceId}`);
    }
    const requiredFields = new Set(item.requiredFields);
    const bindingsByField = new Map<string, V7FormalContentFieldBinding>();
    for (const binding of item.fieldBindings) {
      if (!requiredFields.has(binding.fieldId)) integrityErrors.push(`${item.id}:unknown-field:${binding.fieldId}`);
      if (!sourceIds.has(binding.sourceId)) integrityErrors.push(`${item.id}:unknown-binding-source:${binding.sourceId}`);
      if (bindingsByField.has(binding.fieldId)) integrityErrors.push(`${item.id}:duplicate-binding:${binding.fieldId}`);
      bindingsByField.set(binding.fieldId, binding);
    }
    const missingFields = item.requiredFields.filter((fieldId) => {
      const binding = bindingsByField.get(fieldId);
      return !binding || !binding.sourceRange.trim() || !binding.sourceRevision.trim() || !isFormalFieldState(binding.valueState) || binding.evidenceIds.length === 0;
    });
    const formalReady = item.sourceState === "field-mapped"
      && missingFields.length === 0
      && Boolean(item.approvalRef)
      && Boolean(item.effectiveVersion)
      && (item.valueState === "validated-config" || item.valueState === "active-config");
    if (item.valueState !== "seed-candidate" && !formalReady) integrityErrors.push(`${item.id}:illegal-formal-upgrade`);
    if (item.sourceState === "source-gap" && item.fieldBindings.length > 0) integrityErrors.push(`${item.id}:source-gap-has-bindings`);
    for (const conflict of item.sourceConflicts) {
      if (!requiredFields.has(conflict.fieldId)) integrityErrors.push(`${item.id}:unknown-conflict-field:${conflict.fieldId}`);
      for (const sourceId of conflict.sourceIds) {
        if (!sourceIds.has(sourceId)) integrityErrors.push(`${item.id}:unknown-conflict-source:${sourceId}`);
      }
    }
    return {
      ...item,
      mappedFieldCount: item.requiredFields.length - missingFields.length,
      candidateBindingCount: item.fieldBindings.filter((binding) => binding.valueState === "candidate" || binding.valueState === "calibrating").length,
      missingFields,
      formalReady
    };
  });

  const counts = {
    packages: packages.length,
    sourcesIdentified: packages.filter((item) => item.sourceState !== "source-gap").length,
    fieldsRequired: packages.reduce((sum, item) => sum + item.requiredFields.length, 0),
    fieldsMapped: packages.reduce((sum, item) => sum + item.mappedFieldCount, 0),
    candidateBindings: packages.reduce((sum, item) => sum + item.candidateBindingCount, 0),
    fieldsMissing: packages.reduce((sum, item) => sum + item.missingFields.length, 0),
    formalReady: packages.filter((item) => item.formalReady).length,
    reviewConflicts: packages.reduce((sum, item) => sum + item.sourceConflicts.length, 0)
  };
  const stage = counts.formalReady === counts.packages && integrityErrors.length === 0
    ? "formal-config-ready"
    : packages.some((item) => item.sourceState === "source-gap")
      ? "source-gaps"
      : "field-mapping-required";
  const runtimeDataState = data.isSeedData === true ? "seed-data" : "unattested-adapter";
  const validationStatus = stage === "formal-config-ready" ? "formal-config-ready" : "not-validated";
  const summary = stage === "formal-config-ready"
    ? "三类正式内容包都具备字段来源、正式状态、证据、批准与生效版本；仍须由发布流程执行激活。"
    : `当前 ${counts.formalReady}/${counts.packages} 个内容包可进入正式配置；已定位 ${counts.candidateBindings} 条候选来源，但 ${counts.fieldsMissing} 个必需字段仍未形成 validated / active 绑定，${counts.reviewConflicts} 项口径待评审。运行数据为${runtimeDataState === "seed-data" ? " seed 探针" : "未携带来源证明的适配数据"}。`;

  return {
    manifestVersion: manifest.version,
    checkedAt: manifest.checkedAt,
    stage,
    validationStatus,
    runtimeDataState,
    packages,
    sources: manifest.sources,
    counts,
    integrityErrors,
    summary
  };
}
