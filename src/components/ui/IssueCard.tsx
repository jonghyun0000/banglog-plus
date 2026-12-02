import { ArrowIcon } from "./Elements";
import { IssueIcon, type IssueIconName } from "./IssueIcon";

export function IssueCard({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: IssueIconName;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="issue-option" onClick={onClick}>
      <span className="issue-icon">
        <IssueIcon issue={icon} />
      </span>
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <ArrowIcon />
    </button>
  );
}
