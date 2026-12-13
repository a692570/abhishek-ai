import reading from "../../data/goodreads.json";
import personalNotes from "../../data/book-notes.json";

export type BookCategory = "Fiction" | "Fantasy" | "Non-fiction" | "Philosophy";

export type CatalogBook = {
  id: string;
  title: string;
  shortTitle: string;
  author: string;
  description: string;
  quote: string;
  url: string;
  spineBg: string;
  spineAccent: string;
  spineInk: string;
  heightPx: number;
  widthPx: number;
  coverImage?: string;
  rating: number;
  readAt: string | null;
  reviewUrl: string | null;
  noteLabel: string;
  category: BookCategory;
};

const PALETTES: Array<[string, string, string]> = [
  ["#1d3649", "#e0a96d", "#f3eadb"],
  ["#4a2323", "#e2b275", "#f5ecdf"],
  ["#244236", "#d9b468", "#f1eadc"],
  ["#37284a", "#dfa974", "#f3eaf5"],
  ["#4a3a22", "#e3be76", "#f5efe1"],
  ["#27383f", "#df8c68", "#eff2f0"],
  ["#3d2c28", "#e5a676", "#f4ebe4"],
  ["#1f3a3a", "#d6b072", "#edf3ef"],
];

const FANTASY_AUTHORS = new Set(["Brandon Sanderson", "J.R.R. Tolkien"]);
const PHILOSOPHY_IDS = new Set(["34946912", "18693655", "25234783", "26114571"]);
const NONFICTION_IDS = new Set([
  "28815", "52038578", "41881472", "36590405", "27220736",
  "40499078", "37976541", "7066579", "31920777", "29780253", "32620358",
]);

function classifyBook(id: string, author: string): BookCategory {
  if (FANTASY_AUTHORS.has(author)) return "Fantasy";
  if (PHILOSOPHY_IDS.has(id)) return "Philosophy";
  if (NONFICTION_IDS.has(id)) return "Non-fiction";
  return "Fiction";
}

const notes: Record<string, string> = personalNotes;
const seenTitles = new Set<string>();

// Keep the newest edition of each featured 5-star title. Full history retains every entry.
export const catalog: CatalogBook[] = reading.books
  .filter((book) => {
    if (book.rating !== 5 || /^(Death Note|One Piece)\b/i.test(book.title)) return false;
    const title = book.title.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
    const key = `${title}|${book.author.toLowerCase()}`;
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  })
  .map((book) => {
    const seed = Number(book.id) || book.title.length * 13;
    const [spineBg, spineAccent, spineInk] = PALETTES[seed % PALETTES.length];
    const rating = book.rating ? `My Goodreads rating: ${book.rating} of 5.` : "On my Goodreads read shelf.";
    const note = book.review || notes[book.id] || "";
    const shortTitle = book.title.replace(/\s*\([^)]*#\d[^)]*\)$/, "").replace(/\s*:\s+.*$/, (m) => (book.title.length > 44 ? "" : m));
    return {
      id: book.id,
      title: book.title,
      shortTitle,
      author: book.author,
      description: rating,
      quote: note,
      url: book.url,
      spineBg,
      spineAccent,
      spineInk,
      heightPx: 214 + (seed % 6) * 9,
      widthPx: 38 + (seed % 4) * 5,
      rating: book.rating,
      readAt: book.readAt,
      reviewUrl: book.reviewUrl,
      coverImage: book.imageUrl ?? undefined,
      noteLabel: book.review ? "My Goodreads review" : "My take",
      category: classifyBook(book.id, book.author),
    };
  });

export const bookCategories: Array<{ label: "All" | BookCategory; count: number }> = [
  { label: "All", count: catalog.length },
  { label: "Fiction", count: catalog.filter((b) => b.category === "Fiction").length },
  { label: "Fantasy", count: catalog.filter((b) => b.category === "Fantasy").length },
  { label: "Non-fiction", count: catalog.filter((b) => b.category === "Non-fiction").length },
  { label: "Philosophy", count: catalog.filter((b) => b.category === "Philosophy").length },
];
