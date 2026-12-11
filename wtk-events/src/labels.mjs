export const FORMATS = ["stationary", "online", "hybrid"];
export const AUDIENCES = ["students", "doctoral", "everyone"];
export const STATUSES = ["draft", "published", "withdrawn"];

export const FORMAT_LABELS = {
  stationary: "In person",
  online: "Online",
  hybrid: "Hybrid",
};

export const AUDIENCE_LABELS = {
  students: "Students",
  doctoral: "Doctoral students",
  everyone: "Everyone interested",
};

export const STATUS_LABELS = {
  draft: "Draft",
  published: "Published",
  withdrawn: "Withdrawn",
};

export const CATEGORY_SEED = [
  ["meet-the-company", "Meet the Company", "#D6590C", 1],
  ["space-seminars", "Space Seminars", "#122359", 2],
  ["popularyzacja", "Science outreach", "#1B6CA8", 3],
  ["konferencje", "Conferences and industry events", "#3E4C6E", 4],
  ["studenckie", "Student events", "#8A4B12", 5],
  ["pozostale", "Other", "#5C6B7A", 6],
];

export const CATEGORY_PREVIOUS = {
  "meet-the-company": { names: ["Meet the Company"], color: "#0f6e56" },
  "space-seminars": { names: ["Space Seminars"], color: "#1d4e89" },
  popularyzacja: { names: ["Wydarzenia popularyzujące naukę", "Science outreach"], color: "#9a3412" },
  konferencje: { names: ["Konferencje i wydarzenia branżowe"], color: "#5b2a86" },
  studenckie: { names: ["Wydarzenia studenckie"], color: "#9f1239" },
  pozostale: { names: ["Pozostałe"], color: "#3f3f46" },
};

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
  if (event.format === "online") return "Online meeting";
  if (event.format === "hybrid") return event.location ? `${event.location} · hybrid` : "Hybrid";
  return event.location || "Location to be announced";
}
