const sanitizeHtml = require("sanitize-html");

function sanitizeExerciseInstruction(html) {
  if (html == null) return null;
  const str = String(html).trim();
  if (!str) return null;
  return sanitizeHtml(str, {
    allowedTags: [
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
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    },
  });
}

module.exports = { sanitizeExerciseInstruction };
