import DOMPurify from "dompurify";
import { useMemo } from "react";

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "sub",
  "sup",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "blockquote",
  "pre",
  "code",
  "span",
  "div",
  "a",
];

function looksLikeSavedMarkup(s) {
  return /<[a-z!?\\/]/i.test(String(s || ""));
}

export default function ExerciseInstructionRichText({ html, fallbackPlain }) {
  const raw = html || fallbackPlain || "";

  const plainBranch = useMemo(() => !looksLikeSavedMarkup(raw), [raw]);

  const cleanHtml = useMemo(
    () =>
      DOMPurify.sanitize(raw, {
        ALLOWED_TAGS,
        ALLOWED_ATTR: ["href", "target", "rel"],
      }),
    [raw]
  );

  if (!String(raw).trim()) {
    return <p className="muted">Нет инструкции</p>;
  }

  if (plainBranch) {
    return <div className="exercise-instruction-plain">{raw}</div>;
  }

  return (
    <div className="exercise-instruction-html" dangerouslySetInnerHTML={{ __html: cleanHtml }} />
  );
}
