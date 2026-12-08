import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// 비회원 기록은 24시간 뒤 접근이 막히지만 물리 삭제는 정리 주기에 달려 있다.
// 정리 주기나 고지 문구 한쪽만 바뀌어 다시 어긋나지 않게 묶어 둔다.
it("guest retention notice matches the deployed cleanup schedule", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
    crons: { path: string; schedule: string }[];
  };
  const cleanup = vercel.crons.find((c) => c.path === "/api/cron/cleanup");
  expect(cleanup?.schedule).toBe("0 19 * * *");

  const read = (path: string) =>
    readFileSync(path, "utf8").replace(/\s+/g, " ");
  const app = read("src/app/App.tsx");
  const review = read("src/features/questions/Review.tsx");
  const english = read("src/app/english.ts");
  const englishPrivacy = read("src/app/EnglishPrivacy.tsx");

  expect(app).toContain(
    "정리 작업이 늦어지거나 건너뛰어지면 더 걸릴 수 있어요",
  );
  expect(app).toContain("24시간 뒤 접근 차단, 이후 매일 정리 때 삭제");
  expect(app).toContain(
    "access ends after 24 hours, then deleted by a daily cleanup",
  );
  expect(review).toContain(
    "24시간 뒤에는 접근할 수 없고, 이후 매일 도는 정리 작업에서",
  );
  expect(english).toContain(
    "a later daily cleanup deletes them from the server",
  );
  expect(englishPrivacy).toContain(
    "it can take longer if a cleanup runs late or is missed",
  );

  // 서버 보관을 '최대 24시간'으로 안내하던 문구가 돌아오지 않게 막는다.
  // 같은 탭의 작성본 복원(sessionStorage) 안내는 24시간 기준이 맞으므로 제외한다.
  for (const source of [app, review, english, englishPrivacy]) {
    expect(source).not.toContain("서버 DB에 최대 24시간");
    expect(source).not.toContain("서버 메모리에 최대 24시간");
    expect(source).not.toContain("임시 보관 · 최대 24시간");
    expect(source).not.toContain("1분 간격 정리");
    expect(source).not.toContain("server storage · up to 24 hours");
    expect(source).not.toContain("stored for up to 24 hours");
    // Vercel Hobby cron runs anytime within the hour, is not retried and can be
    // missed, so the notice must not promise a fixed deletion deadline.
    expect(source).not.toMatch(/최대 4[89]시간|up to 4[89] hours/);
    expect(source).not.toContain("하루 안에 삭제");
    expect(source).not.toContain("하루 안에 서버에서 지워요");
    expect(source).not.toContain("deleted within a day");
  }
});
