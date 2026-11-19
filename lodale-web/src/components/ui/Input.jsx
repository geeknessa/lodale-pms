import BaseInput from "../Input";

export default function Input({ className = "", ...props }) {
  return (
    <BaseInput
      className={`focus-visible:ring-2 focus-visible:ring-[var(--lodale-primary)] ${className}`}
      {...props}
    />
  );
}

