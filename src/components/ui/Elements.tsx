import {
  createContext,
  useContext,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;
export const ButtonRenderer = createContext<
  ((props: ButtonProps) => ReactNode) | null
>(null);

export function Button({
  secondary = false,
  ...props
}: ButtonProps & { secondary?: boolean }) {
  const renderButton = useContext(ButtonRenderer);
  const attributes = {
    className: secondary ? "button secondary" : "button primary",
    ...props,
  };
  return renderButton ? renderButton(attributes) : <button {...attributes} />;
}
export function SectionTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-title">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 tabIndex={-1}>{title}</h1>
      {children && <div className="intro">{children}</div>}
    </div>
  );
}
export function Choice({
  value,
  current,
  name,
  label,
  onChange,
}: {
  value: string;
  current: string;
  name?: string;
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={`choice ${current === value ? "selected" : ""}`}>
      <input
        type="radio"
        name={name}
        checked={current === value}
        onChange={() => onChange(value)}
      />
      <span>{label}</span>
      <span aria-hidden="true" className="radio-mark" />
    </label>
  );
}
export function ChoiceButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`choice ${selected ? "selected" : ""}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span>{label}</span>
      <span aria-hidden="true" className="radio-mark" />
    </button>
  );
}
export function ArrowIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m9 5 7 7-7 7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
