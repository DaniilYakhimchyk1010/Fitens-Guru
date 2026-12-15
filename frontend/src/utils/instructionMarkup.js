/**
 * Инструкция упражнения хранится как HTML (заголовки, списки), а админ редактирует её простым текстом:
 *
 *   ## Исходное положение      → заголовок раздела
 *   - стопы на ширине плеч     → пункт списка
 *   1. опуститесь вниз         → шаг нумерованного списка
 *   обычная строка             → абзац
 *   **жирный**, *курсив*       → выделение внутри строки
 *
 * Перевод работает в обе стороны, поэтому уже размеченные инструкции открываются для правки без потерь.
 */

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Строка с **жирным** и *курсивом* → HTML. */
function inlineToHtml(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
}

/** Текст с разметкой → HTML для сервера. */
export function markupToHtml(markup) {
  const lines = String(markup || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let list = null; // { tag: "ul" | "ol", items: [] }

  const flush = () => {
    if (!list) return;
    out.push(`<${list.tag}>${list.items.map((i) => `<li>${inlineToHtml(i)}</li>`).join("")}</${list.tag}>`);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    const bullet = line.match(/^[-•*]\s+(.+)$/);
    const step = line.match(/^\d+[.)]\s+(.+)$/);
    if (heading) {
      flush();
      out.push(`<p><strong>${escapeHtml(heading[1])}</strong></p>`);
    } else if (bullet || step) {
      const tag = bullet ? "ul" : "ol";
      if (list && list.tag !== tag) flush();
      if (!list) list = { tag, items: [] };
      list.items.push((bullet || step)[1]);
    } else {
      flush();
      out.push(`<p>${inlineToHtml(line)}</p>`);
    }
  }
  flush();
  return out.join("");
}

function textOf(node) {
  return (node.textContent || "").replace(/\s+/g, " ").trim();
}

/** Содержимое узла → строка с **жирным** и *курсивом*. */
function inlineOf(node) {
  let out = "";
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      out += child.textContent;
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = child.tagName.toLowerCase();
      const inner = inlineOf(child);
      if (tag === "br" || !inner) out += " ";
      else if (tag === "strong" || tag === "b") out += `**${inner}**`;
      else if (tag === "em" || tag === "i") out += `*${inner}*`;
      else out += inner;
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

/** HTML с сервера → текст с разметкой для поля редактирования. Обычный текст возвращается как есть. */
export function htmlToMarkup(html) {
  const source = String(html || "");
  if (!/<[a-z][\s\S]*>/i.test(source.trim())) return source;
  let doc;
  try {
    doc = new DOMParser().parseFromString(source, "text/html");
  } catch {
    return source.replace(/<[^>]+>/g, "");
  }
  const blocks = [];
  for (const node of doc.body.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = textOf(node);
      if (t) blocks.push(t);
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const tag = node.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      const items = [...node.querySelectorAll(":scope > li")].map((li, i) =>
        tag === "ul" ? `- ${inlineOf(li)}` : `${i + 1}. ${inlineOf(li)}`
      );
      blocks.push(items.join("\n"));
      continue;
    }
    const text = textOf(node);
    if (!text) continue;
    const onlyStrong =
      /^h[1-3]$/.test(tag) ||
      (node.children.length === 1 &&
        /^(strong|b)$/i.test(node.children[0].tagName) &&
        textOf(node.children[0]) === text);
    blocks.push(onlyStrong ? `## ${text}` : inlineOf(node));
  }
  return blocks.join("\n\n");
}
