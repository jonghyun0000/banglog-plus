import adminApprovals from "./repair-admin-approvals.json" with { type: "json" };
import manifest from "../data/official-statutes.v3.json" with { type: "json" };

export interface LegalReview {
  statuteEvidence?: {
    location: string;
    originalSha256: string;
    issues: string[];
  };
  id: string;
  title: string;
  url: string;
  effectiveDate: string | null;
  checkedAt: string;
  scope: string;
  draft: string;
  status: "pending" | "approved";
  reviews: {
    reviewerId: string;
    reviewedVersion: string;
    checkedAt: string;
    approved: boolean;
  }[];
  version: string;
}
export const repairLegalReviews: LegalReview[] = [
  ...manifest.sources.map((source): LegalReview => {
    const chunk = manifest.chunks.find((entry) => entry.sourceId === source.id);
    if (!chunk) throw new Error("Missing statutory passage for " + source.id);
    return {
      id: `repair-${source.id}`,
      title: source.title,
      url: source.url,
      effectiveDate: source.effectiveDate,
      checkedAt: source.checkedAt,
      scope: source.scope,
      draft: chunk.claim,
      statuteEvidence: {
        location: source.location,
        originalSha256: source.reviewEvidence.originalSha256,
        issues: source.issues,
      },
      status: "approved",
      reviews: [],
      version: source.version,
    };
  }),
  ...[
    {
      id: 32,
      title: "욕실·세탁실 누수 조정사례",
      draft: "최초 발견·재발·통지·업체 점검 기록을 확인한다.",
    },
    {
      id: 30,
      title: "보증금 반환·원상회복 조정사례",
      draft: "입주 상태·통상적인 마모 여부·특약·공제 사유를 확인한다.",
    },
  ].map((s) => ({
    id: `repair-adr-${s.id}`,
    title: s.title,
    url: `https://adrhome.reb.or.kr/adrhome/reb/LO010100/bbs/View.do?Key=10404000000002022101718&boardIdx=${s.id}&boardNo=11`,
    effectiveDate: null,
    checkedAt: "2026-11-11",
    scope:
      "2022-07-14 게시 조정사례. 법원 판결·일반화된 책임 기준이 아니며 기록 체크리스트로만 활용.",
    draft: s.draft,
    status: "approved" as const,
    reviews: [],
    version: "2026-11-11.v1",
  })),
];
// A two-person team review is an additional gate, not a replacement for legal/permission approval.
export function teamReviewed(r: LegalReview, teamIds: ReadonlySet<string>) {
  return (
    r.status === "approved" &&
    new Set(
      r.reviews
        .filter(
          (v) =>
            v.approved &&
            v.reviewedVersion === r.version &&
            teamIds.has(v.reviewerId) &&
            /^\d{4}-\d{2}-\d{2}$/.test(v.checkedAt),
        )
        .map((v) => v.reviewerId),
    ).size >= 2
  );
}

// Admin authorization is separate from team and professional legal review.
export function reviewSnapshot(r: LegalReview) {
  return JSON.stringify([
    r.id,
    r.version,
    r.title,
    r.url,
    r.effectiveDate,
    r.checkedAt,
    r.scope,
    r.draft,
    ...(r.statuteEvidence ? [r.statuteEvidence] : []),
  ]);
}
export function administratorApproved(r: LegalReview): boolean {
  const snapshot = reviewSnapshot(r);
  return (
    r.status === "approved" &&
    adminApprovals.some(
      (approval) =>
        approval.sourceId === r.id &&
        approval.approvalType === "administrator_single" &&
        approval.administratorId === "project-owner-jonghyun" &&
        approval.snapshot === snapshot,
    )
  );
}
export function repairReviewApproved(
  r: LegalReview,
  teamIds: ReadonlySet<string>,
) {
  return administratorApproved(r) || teamReviewed(r, teamIds);
}
export function repairReviewLabel(r: LegalReview) {
  return administratorApproved(r)
    ? "관리자 단독 승인 · 팀 교차·전문가 검토 미완료"
    : "검토 대기";
}
