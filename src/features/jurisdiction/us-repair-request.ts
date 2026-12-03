import type { UsGuideInput } from "../../../shared/us-guide";

const concerns: Record<UsGuideInput["issue"], string> = {
  leak: "I’ve noticed water leaking in my unit. Could you arrange an inspection to locate the source and check the affected area?",
  mold: "I’ve noticed signs of dampness or possible mold in my unit. Could maintenance inspect the area and check for a moisture source?",
  heat: "I’m having a heating or hot-water problem in my unit. Could maintenance inspect the affected equipment and confirm when someone can visit?",
  plumbing:
    "I’m having a plumbing issue in my unit. Could maintenance check which fixtures are affected and what work is needed?",
  electrical:
    "I’m having an electrical or lighting issue in my unit. Could you arrange a qualified inspection and confirm any diagnostic fee?",
  deposit:
    "Could you send an itemized breakdown of the repair deductions from my deposit, with the work performed, dates, and available receipts or estimates?",
  other:
    "Could maintenance check the repair issue in my unit and let me know what information would help you arrange a visit?",
};

export function generalRepairRequest(
  issue: UsGuideInput["issue"],
  contact: UsGuideInput["contact"],
) {
  const opening = {
    "not-yet": "Hello,",
    reported: "Hello, I’m following up on my earlier message.",
    refused: "Hello, I’m following up after my earlier request was declined.",
  }[contact];
  const lastLine =
    issue === "deposit"
      ? "Please identify the room or item each deduction relates to so I can compare it with my records."
      : "Please confirm the next step and let me know about any visit fee before work is booked.";
  return [opening, concerns[issue], lastLine].join("\n");
}
