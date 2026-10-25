/** Employee sign-in emails: <name>@<company domain>. Pure. */

const NAMES: Record<string, string> = {
  "محمد": "mohamed", "احمد": "ahmed", "أحمد": "ahmed", "محمود": "mahmoud", "مصطفى": "mostafa", "مصطفي": "mostafa",
  "علي": "ali", "على": "ali", "حسن": "hassan", "حسين": "hussein", "ابراهيم": "ibrahim", "إبراهيم": "ibrahim",
  "اسماعيل": "ismail", "عمر": "omar", "عمرو": "amr", "خالد": "khaled", "سعيد": "saeed", "سيد": "sayed", "السيد": "elsayed",
  "يوسف": "youssef", "كريم": "karim", "طارق": "tarek", "وليد": "walid", "هاني": "hany", "هانى": "hany", "عماد": "emad",
  "اشرف": "ashraf", "أشرف": "ashraf", "ايمن": "ayman", "أيمن": "ayman", "عبدالله": "abdallah", "عبد": "abd",
  "مروة": "marwa", "مروه": "marwa", "فاطمة": "fatma", "فاطمه": "fatma", "سارة": "sara", "ساره": "sara",
  "اسماء": "asmaa", "أسماء": "asmaa", "هبة": "heba", "هبه": "heba", "منى": "mona", "مني": "mona", "نهى": "noha",
  "ياسمين": "yasmin", "ساميه": "samia", "سامية": "samia", "هاجر": "hagar", "ايمان": "eman", "إيمان": "eman",
  "دنيا": "donia", "رضا": "reda", "علاء": "alaa", "عز": "ezz", "منصور": "mansour", "سليمان": "soliman", "حمدى": "hamdy", "حمدي": "hamdy",
};
const CHARS: Record<string, string> = {
  "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ب": "b", "ت": "t", "ث": "th", "ج": "g", "ح": "h", "خ": "kh", "د": "d", "ذ": "z",
  "ر": "r", "ز": "z", "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "k",
  "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "ة": "a", "و": "o", "ي": "y", "ى": "a", "ئ": "e", "ؤ": "o", "ء": "a",
};

export function transliterate(word: string): string {
  const w = word.trim();
  if (NAMES[w]) return NAMES[w]!;
  return [...w].map((c) => CHARS[c] ?? "").join("");
}

const isLatin = (s: string) => /[a-z]/i.test(s) && !/[\u0600-\u06FF]/.test(s);
const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^@/, "");
}

/** Latin name → first.last@domain; Arabic name → <first name in Latin><code>@domain. */
export function loginEmail(fullName: string, code: string, domain: string): string {
  const d = normalizeDomain(domain);
  const c = clean(code);
  const words = fullName.replace(/\(.*?\)/g, " ").split(/\s+/).filter(Boolean);
  if (isLatin(fullName)) {
    const parts = words.map(clean).filter(Boolean);
    const local = parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : `${parts[0] ?? "emp"}${c}`;
    return `${local}@${d}`;
  }
  const first = clean(transliterate(words[0] ?? "")) || "emp";
  return `${first}${c}@${d}`;
}

/** Same rule, but adds the code when the plain Latin address is already taken. */
export function uniqueLoginEmail(fullName: string, code: string, domain: string, taken: Set<string>): string {
  const base = loginEmail(fullName, code, domain);
  if (!taken.has(base)) return base;
  const [local, d] = base.split("@");
  return `${local}${clean(code)}@${d}`;
}
