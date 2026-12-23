import { ButtonHTMLAttributes, forwardRef } from "react";

// THE GAME'S BUTTON: a key with a front lip that shortens when pressed. go = the one main action of a
// screen, stop = destructive, paper = on paperwork, wall = everything else.
interface KeyProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: "go" | "stop" | "paper" | "wall";
  size?: "sm" | "md" | "lg";
}

const Key = forwardRef<HTMLButtonElement, KeyProps>(function Key({ tone = "wall", size = "md", className = "", type = "button", ...rest }, ref) {
  return <button {...rest} ref={ref} type={type} data-tone={tone} data-size={size} className={`m-key ${className}`} />;
});
export default Key;

export function BackKey({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} type="button" className={`m-back ${rest.className ?? ""}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M10.5 2 4.5 8l6 6" /></svg>
      {children}
    </button>
  );
}
