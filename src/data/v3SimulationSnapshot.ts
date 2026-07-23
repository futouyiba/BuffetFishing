export type V3ValueState = "verified_direct" | "verified_formula" | "conflict";
export type V3PurificationStrategy = "低提纯" | "中提纯" | "高提纯";

export interface V3SourceField<T> {
  value: T;
  sourceBook: "FG 数值设计 v3 总表";
  workbookUrl: string;
  workbookRevision: 325;
  sourceSheet: string;
  sourceSheetId: string;
  sourceRange: string;
  rawFieldName: string;
  rawValue: string | number;
  rawFormula?: string;
  valueState: V3ValueState;
  readAt: string;
}

export interface V3BasketEntry {
  fishCode: string;
  referenceSpecies: string;
  weight: number;
  expectedWeightKg: number;
  unitPricePerKg: number;
  singleFishValue: number;
  contribution: number;
  recommendedMethod: string;
  sourceRange: string;
}

export interface V3SimulationProfile {
  id: "w5-low" | "w5-mid" | "w5-high";
  strategy: V3PurificationStrategy;
  basketName: string;
  basketId: string;
  fields: {
    expectedWeightKg: V3SourceField<number>;
    castWasteSeconds: V3SourceField<number>;
    waitSeconds: V3SourceField<number>;
    strikeSeconds: V3SourceField<number>;
    strikeSuccessRate: V3SourceField<number>;
    fightSuccessRate: V3SourceField<number>;
    successFightSeconds: V3SourceField<number>;
    failureSeconds: V3SourceField<number>;
    targetFishPerHour: V3SourceField<number>;
    targetSingleFishValue: V3SourceField<number>;
    targetGrossPerHour: V3SourceField<number>;
    targetRtp: V3SourceField<number>;
    expectedConsumptionPerHour: V3SourceField<number>;
    actualConsumptionPerHour: V3SourceField<number>;
    taskSupplement: V3SourceField<number>;
  };
  basket: V3BasketEntry[];
}

export interface V3SimulationInputSnapshot {
  schema: "buffetfishing-v3-simulation-input";
  adapterVersion: "0.1.0";
  snapshotId: "v3-r325-w5-20260723";
  source: {
    book: "FG 数值设计 v3 总表";
    workbookUrl: string;
    workbookRevision: 325;
    sheetCount: 33;
    readAt: string;
    mode: "read-only";
  };
  scenario: {
    weightSegment: 5;
    label: "W5 爆发冲击型";
  };
  profiles: V3SimulationProfile[];
  blockedFields: V3SourceField<number>[];
  warnings: string[];
}

const WORKBOOK_URL = "https://pisn3u3ony2.feishu.cn/sheets/F62ds6uN4hB9wGt7WoRcHAlrn5b";
const READ_AT = "2026-07-23T12:00:00+08:00";

function field<T>(
  value: T,
  sourceSheet: string,
  sourceSheetId: string,
  sourceRange: string,
  rawFieldName: string,
  rawValue: string | number,
  rawFormula?: string,
  valueState: V3ValueState = rawFormula ? "verified_formula" : "verified_direct"
): V3SourceField<T> {
  return {
    value,
    sourceBook: "FG 数值设计 v3 总表",
    workbookUrl: WORKBOOK_URL,
    workbookRevision: 325,
    sourceSheet,
    sourceSheetId,
    sourceRange,
    rawFieldName,
    rawValue,
    rawFormula,
    valueState,
    readAt: READ_AT
  };
}

function profile(
  id: V3SimulationProfile["id"],
  strategy: V3PurificationStrategy,
  basketName: string,
  basketId: string,
  mainRow: 15 | 16 | 17,
  timeRow: 14 | 15 | 16,
  repeatRow: 14 | 15 | 16,
  values: {
    strikeSuccessRate: number;
    fightSuccessRate: number;
    targetFishPerHour: number;
    targetSingleFishValue: number;
    targetGrossPerHour: number;
    targetRtp: number;
    expectedConsumptionPerHour: number;
    actualConsumptionPerHour: number;
    taskSupplement: number;
    basket: V3BasketEntry[];
  }
): V3SimulationProfile {
  return {
    id,
    strategy,
    basketName,
    basketId,
    fields: {
      expectedWeightKg: field(2.4, "主控锚点", "4eBhao", `B${mainRow}`, "鱼期望重量/kg", 2.4, "='重量段定义'!B6"),
      castWasteSeconds: field(4, "单位时间条数计算", "3WTwRy", `F${timeRow}`, "抛竿结算浪费/s", 4),
      waitSeconds: field(2, "单位时间条数计算", "3WTwRy", `G${timeRow}`, "等口中鱼时间/s", 2, `=ROUND(MAX(2,MIN(18,2+B${timeRow}*0.04)),0)`),
      strikeSeconds: field(2, "单位时间条数计算", "3WTwRy", `H${timeRow}`, "刺鱼阶段时间/s", 2),
      strikeSuccessRate: field(
        values.strikeSuccessRate,
        "单位时间条数计算",
        "3WTwRy",
        `I${timeRow}`,
        "刺鱼成功率",
        values.strikeSuccessRate,
        `=IF(C${timeRow}="低提纯",0.97,IF(C${timeRow}="中提纯",0.95,0.93))`
      ),
      fightSuccessRate: field(
        values.fightSuccessRate,
        "单位时间条数计算",
        "3WTwRy",
        `J${timeRow}`,
        "搏鱼成功率",
        values.fightSuccessRate,
        `=IF(C${timeRow}="低提纯",0.98,IF(C${timeRow}="中提纯",0.95,0.9))`
      ),
      successFightSeconds: field(42, "单位时间条数计算", "3WTwRy", `K${timeRow}`, "成功搏鱼耗时/s", 42, `='主控锚点'!E${mainRow}`),
      failureSeconds: field(25, "单位时间条数计算", "3WTwRy", `L${timeRow}`, "失败耗时/s", 25, `=ROUND(K${timeRow}*0.6,0)`),
      targetFishPerHour: field(
        values.targetFishPerHour,
        "主控锚点",
        "4eBhao",
        `F${mainRow}`,
        "单位时间条数/小时",
        values.targetFishPerHour,
        `='单位时间条数计算'!P${timeRow}`
      ),
      targetSingleFishValue: field(
        values.targetSingleFishValue,
        "主控锚点",
        "4eBhao",
        `J${mainRow}`,
        "单条鱼期望价值",
        values.targetSingleFishValue,
        `=ROUND(B${mainRow}*I${mainRow},0)`
      ),
      targetGrossPerHour: field(
        values.targetGrossPerHour,
        "可重复收益",
        "4eRM6k",
        `D${repeatRow}`,
        "循环收益速度/小时",
        values.targetGrossPerHour,
        `='主控锚点'!K${mainRow}`
      ),
      targetRtp: field(
        values.targetRtp,
        "可重复收益",
        "4eRM6k",
        `E${repeatRow}`,
        "循环期目标RTP",
        values.targetRtp,
        `='主控锚点'!L${mainRow}`
      ),
      expectedConsumptionPerHour: field(
        values.expectedConsumptionPerHour,
        "主控锚点",
        "4eBhao",
        `M${mainRow}`,
        "期望消耗速度/小时",
        values.expectedConsumptionPerHour,
        `=ROUND(K${mainRow}/L${mainRow},0)`
      ),
      actualConsumptionPerHour: field(
        values.actualConsumptionPerHour,
        "消耗拆分",
        "4eJxHq",
        `K${mainRow}`,
        "实际消耗速度/小时",
        values.actualConsumptionPerHour,
        `=ROUND(SUM(F${mainRow}:J${mainRow}),0)`
      ),
      taskSupplement: field(
        values.taskSupplement,
        "主控锚点",
        "4eBhao",
        `P${mainRow}`,
        "阶段任务补充",
        values.taskSupplement,
        `=ROUND(MAX(N${mainRow}-M${mainRow},0)*O${mainRow},0)`
      )
    },
    basket: values.basket
  };
}

function basketEntry(
  sourceRow: number,
  fishCode: string,
  referenceSpecies: string,
  weight: number,
  unitPricePerKg: number,
  singleFishValue: number,
  contribution: number,
  recommendedMethod: string
): V3BasketEntry {
  return {
    fishCode,
    referenceSpecies,
    weight,
    expectedWeightKg: 2.4,
    unitPricePerKg,
    singleFishValue,
    contribution,
    recommendedMethod,
    sourceRange: `鱼篮明细!A${sourceRow}:N${sourceRow}`
  };
}

export const V3_W5_SIMULATION_SNAPSHOT: V3SimulationInputSnapshot = {
  schema: "buffetfishing-v3-simulation-input",
  adapterVersion: "0.1.0",
  snapshotId: "v3-r325-w5-20260723",
  source: {
    book: "FG 数值设计 v3 总表",
    workbookUrl: WORKBOOK_URL,
    workbookRevision: 325,
    sheetCount: 33,
    readAt: READ_AT,
    mode: "read-only"
  },
  scenario: {
    weightSegment: 5,
    label: "W5 爆发冲击型"
  },
  profiles: [
    profile("w5-low", "低提纯", "初始篮", "W05-初始篮", 15, 14, 14, {
      strikeSuccessRate: 0.97,
      fightSuccessRate: 0.98,
      targetFishPerHour: 71,
      targetSingleFishValue: 1200,
      targetGrossPerHour: 85200,
      targetRtp: 1.2,
      expectedConsumptionPerHour: 71000,
      actualConsumptionPerHour: 115838,
      taskSupplement: 224190,
      basket: [
        basketEntry(11, "鱼A", "欧鳊", 1, 500, 1200, 1200, "浮钓/底钓"),
        basketEntry(12, "鱼B", "细鳞鲑", 0, 1600, 3840, 0, "路亚"),
        basketEntry(13, "鱼C", "马苏大麻哈鱼", 0, 1850, 4440, 0, "路亚")
      ]
    }),
    profile("w5-mid", "中提纯", "中间篮", "W05-中间篮", 16, 15, 15, {
      strikeSuccessRate: 0.95,
      fightSuccessRate: 0.95,
      targetFishPerHour: 69,
      targetSingleFishValue: 1680,
      targetGrossPerHour: 115920,
      targetRtp: 1,
      expectedConsumptionPerHour: 115920,
      actualConsumptionPerHour: 113984,
      taskSupplement: 0,
      basket: [
        basketEntry(14, "鱼A", "欧鳊", 0.85, 500, 1200, 1020, "浮钓/底钓"),
        basketEntry(15, "鱼B", "细鳞鲑", 0, 1600, 3840, 0, "路亚"),
        basketEntry(16, "鱼C", "马苏大麻哈鱼", 0.15, 1850, 4440, 666, "路亚")
      ]
    }),
    profile("w5-high", "高提纯", "提纯篮", "W05-提纯篮", 17, 16, 16, {
      strikeSuccessRate: 0.93,
      fightSuccessRate: 0.9,
      targetFishPerHour: 66,
      targetSingleFishValue: 2760,
      targetGrossPerHour: 182160,
      targetRtp: 0.98,
      expectedConsumptionPerHour: 185878,
      actualConsumptionPerHour: 111256,
      taskSupplement: 0,
      basket: [
        basketEntry(17, "鱼A", "欧鳊", 0.5, 500, 1200, 600, "浮钓/底钓"),
        basketEntry(18, "鱼B", "细鳞鲑", 0.1, 1600, 3840, 384, "路亚"),
        basketEntry(19, "鱼C", "马苏大麻哈鱼", 0.4, 1850, 4440, 1776, "路亚")
      ]
    })
  ],
  blockedFields: [
    field(
      1.25,
      "主控锚点",
      "4eBhao",
      "D15:D17",
      "钓具标准拉力/kgf",
      1.25,
      "='重量段定义'!E6",
      "conflict"
    )
  ],
  warnings: [
    "主控锚点 D15:D17 的列名为 kgf，但公式读取重量段定义 E6 的倍率；本适配器禁止把它用于拉力或胜负计算。",
    "W05-中间篮明细的加权单鱼价值为 1,686，而主控锚点 J16 为 1,680；仿真保留明细分布，并单独展示与主控目标的偏差。",
    "实际消耗包含 V3 当前维修与体力公式结果；本期只做账本投影，不把结果写回资产或正式母表。"
  ]
};
