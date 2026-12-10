export const FORMATS = ["stationary", "online", "hybrid"];
export const AUDIENCES = ["students", "doctoral", "everyone"];
export const STATUSES = ["draft", "published", "withdrawn"];

export const FORMAT_LABELS = {
  stationary: "Stacjonarne",
  online: "Online",
  hybrid: "Hybrydowe",
};

export const AUDIENCE_LABELS = {
  students: "Studenci",
  doctoral: "Doktoranci",
  everyone: "Wszyscy zainteresowani",
};

export const STATUS_LABELS = {
  draft: "Szkic",
  published: "Opublikowane",
  withdrawn: "Wycofane",
};

export const CATEGORY_SEED = [
  ["meet-the-company", "Meet the Company", "#0f6e56", 1],
  ["space-seminars", "Space Seminars", "#1d4e89", 2],
  ["popularyzacja", "Wydarzenia popularyzujące naukę", "#9a3412", 3],
  ["konferencje", "Konferencje i wydarzenia branżowe", "#5b2a86", 4],
  ["studenckie", "Wydarzenia studenckie", "#9f1239", 5],
  ["pozostale", "Pozostałe", "#3f3f46", 6],
];

const FOLD = {
  ą: "a",
  ć: "c",
  ę: "e",
  ł: "l",
  ń: "n",
  ó: "o",
  ś: "s",
  ź: "z",
  ż: "z",
};

export function slugify(title) {
  const folded = [...title.toLocaleLowerCase("pl")]
    .map((char) => FOLD[char] || char)
    .join("")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  const slug = folded
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "wydarzenie";
}

export function placeLabel(event) {
  if (event.format === "online") return event.online_url ? "Spotkanie online" : "Spotkanie online";
  if (event.format === "hybrid") {
    return event.location ? `${event.location} · hybrydowo` : "Hybrydowo";
  }
  return event.location || "Miejsce zostanie podane";
}
