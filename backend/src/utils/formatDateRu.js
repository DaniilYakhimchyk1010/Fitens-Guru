/** «13 января 2027», без «г.»: дата часто стоит в конце предложения. */
function formatDateRu(date) {
  return new Date(date)
    .toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
    .replace(/\s*г\.$/, "");
}

module.exports = { formatDateRu };
