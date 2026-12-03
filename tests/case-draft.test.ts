import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultIntake, defaultDrain, type Intake } from "../shared/schema";
import {
  koreanSnapshot,
  readKoreanCase,
  readUsCase,
  storeCase,
} from "../src/app/case-draft";

const id = "22af1654-052c-44cd-b6ff-4f4a315b7124";
describe("tab case snapshots", () => {
  beforeEach(() => {
    const entries = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
      removeItem: (k: string) => entries.delete(k),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("keeps custom drain text, selected building history and contact, but never original private notes or photo", () => {
    const input: Intake = {
      ...defaultIntake,
      issue: "drain",
      observation: "backflow",
      drain: {
        ...defaultDrain,
        location: "other",
        locationDetail: "베란다 배수구 010-1234-5678",
      },
      contact: "replied",
      details: {
        inspection: "yes",
        location: "베란다",
        impact: "세탁 불편",
        discoveredAt: "",
        technicianNote: "기사 개인 인용",
        reply: "관리자 개인 인용",
      },
      contract: "계약 특약 인용",
      building: {
        use: "단독주택",
        structure: "목구조",
        approval: "20000101",
        floors: 2,
        checkedAt: "2026-12-01T00:00:00.000Z",
        repairHistory: "yes",
        manager: "no",
      },
    };
    const snapshot = koreanSnapshot(input, true, [], false);
    expect(snapshot.omitted.sort()).toEqual([
      "contract",
      "photo",
      "reply",
      "technician",
    ]);
    const encoded = JSON.stringify(snapshot);
    expect(encoded).not.toMatch(/개인 인용|계약 특약 인용|010-1234-5678/);
    storeCase("kr", id, snapshot);
    const restored = readKoreanCase(id)?.input;
    expect(restored?.drain?.locationDetail).toBe("베란다 배수구 [연락처 가림]");
    expect(restored?.building).toEqual(input.building);
    expect(restored?.details?.location).toBe("베란다");
  });
  it("rechecks danger mentioned only in a removed quote", () => {
    const snapshot = koreanSnapshot(
      { ...defaultIntake, contract: "가스 냄새가 납니다" },
      false,
      [],
      false,
    );
    expect(snapshot.input.contract).toBe("");
    expect(snapshot.confirmSafety).toBe(true);
  });
  it("restores compatible California symptoms and keeps older drafts without symptoms", () => {
    const draft = {
      state: "CA",
      issue: "plumbing",
      contact: "reported",
      hudHousing: false,
      danger: false,
    };
    storeCase("us", id, draft);
    expect(readUsCase(id, "CA")).toEqual(draft);
    storeCase("us", id, { ...draft, scenario: "multi-backup" });
    expect(readUsCase(id, "CA")?.scenario).toBe("multi-backup");
    storeCase("us", id, { ...draft, scenario: "replaceable-bulb" });
    expect(readUsCase(id, "CA")).toEqual({ ...draft, scenario: undefined });
    storeCase("us", id, { ...draft, state: "NY", scenario: "single-sink" });
    expect(readUsCase(id, "NY")?.scenario).toBeUndefined();
    expect(readUsCase(id, "CA")).toBeNull();
  });
  it("rejects wrong case IDs, stale records, invalid input and another state", () => {
    vi.useFakeTimers();
    storeCase("kr", id, koreanSnapshot(defaultIntake, false, [], false));
    expect(readKoreanCase(crypto.randomUUID())).toBeNull();
    expect(readKoreanCase(undefined)).toBeNull();
    expect(readKoreanCase(id)).not.toBeNull();
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(readKoreanCase(id)).toBeNull();
    expect(sessionStorage.getItem("banglog-plus.case-draft.v1.kr")).toBeNull();
    storeCase("kr", id, {
      input: { ...defaultIntake, issue: "not-known" },
      omitted: [],
      confirmSafety: false,
    });
    expect(readKoreanCase(id)).toBeNull();
    storeCase("us", id, {
      state: "NY",
      danger: false,
      hudHousing: true,
      issue: "",
      contact: "",
    });
    expect(readUsCase(id, "CA")).toBeNull();
    expect(readUsCase(id, "NY")?.hudHousing).toBe(true);
  });
});
