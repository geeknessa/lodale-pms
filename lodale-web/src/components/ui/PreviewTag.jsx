import Badge from "./Badge";

export default function PreviewTag({ className = "" }) {
  if (import.meta.env.VITE_SHOW_PREVIEW_TAGS !== "true") return null;
  return (
    <Badge variant="info" className={`text-[10px] px-1.5 py-0 ${className}`}>
      Preview
    </Badge>
  );
}

