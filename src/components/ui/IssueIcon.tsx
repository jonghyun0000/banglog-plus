import type { Issue } from "../../../shared/schema";

export type IssueIconName = Issue | "lighting" | "deposit" | "other";

export function IssueIcon({ issue }: { issue: IssueIconName }) {
  if (issue === "lighting")
    return <span className="bulb-icon" aria-hidden="true" />;
  return (
    <svg
      viewBox="0 0 32 32"
      width="28"
      height="28"
      fill="none"
      aria-hidden="true"
    >
      {issue === "mold" ? (
        <>
          <path
            d="M6 26V7h20v19M6 17h20M16 7v19"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="22" cy="22" r="2" fill="currentColor" />
          <circle cx="24" cy="26" r="1" fill="currentColor" />
        </>
      ) : issue === "leak" ? (
        <>
          <path
            d="M16 4S7 15 7 20a9 9 0 0 0 18 0c0-5-9-16-9-16Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M12 21c0 2 2 4 4 4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      ) : issue === "surface" ? (
        <path
          d="M5 5h22v22H5ZM18 5l-5 9 6 4-5 9M5 22h8"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      ) : issue === "drain" ? (
        <path
          d="M5 6v8a6 6 0 0 0 6 6h4v7h7V13H12V6M9 25l-4 4M25 5l3 3-3 3"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      ) : issue === "deposit" ? (
        <path
          d="M8 4h16v24l-4-2-4 2-4-2-4 2V4Zm4 7h8m-8 5h8m-8 5h5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : issue === "other" ? (
        <path
          d="M4 16 16 6l12 10m-4-1v12H8V15m6 12v-8h4v8"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : (
        <>
          <rect
            x="7"
            y="4"
            width="18"
            height="23"
            rx="3"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M11 10h10M12 27v3M20 27v3"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle
            cx="16"
            cy="19"
            r="3"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </>
      )}
    </svg>
  );
}
