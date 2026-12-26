// בדיקת "המשימה הזאת שייכת למשתמש הזה?" — משותפת ל-updates.mjs ול-edit.mjs.
//
// הרקע: shared/_owners.mjs נוצר בסנכרון המלא האחרון בלבד. משימה שנוצרה
// במאנדיי אחרי אותו סנכרון, או שהועברה מאז לאחראי אחר, כן מופיעה בדף של
// המשתמש — הרענון החי (functions/refresh.mjs) מזהה אותה לפי עמודת האימייל —
// אבל היא איננה במפה הסטטית. עד התיקון הזה כל ניסיון לסמן אותה הוחזר
// כ-not_yours, והמשתמש ראה "לא נשמר. בדקו חיבור ונסו שוב." בלי שום דרך
// להבין למה. זה בדיוק מה שקרה כשהסנכרון היומי נתקע (1-11.12.2026).
//
// לכן: קודם המפה הסטטית — מיידית, בלי רשת. רק אם היא לא מאשרת, שאילתת
// קריאה אחת למאנדיי על עמודת האימייל של אותה משימה. שאילתה בלבד, לעולם לא
// mutation. אם מאנדיי לא זמין או האימייל לא מזוהה — מסרבים, כמו קודם.
import { OWNERS } from "./_owners.mjs";

const BOARD_ID = 5094207356;
const COL_EMAIL = "email_mm2bvkpj";
const COL_OWNER = "dropdown_mmadnss8";   // "אחראי" — מקור האמת לשיוך

// { salt, map: { hash(אימייל) -> blobId } } — נדחף על ידי build_site.py בכל
// בנייה, אותו hash בדיוק כמו uid() באתר. אין כאן אימיילים גלויים.
const OWNER_HASH = (() => {
  try { return JSON.parse(process.env.OWNER_BY_EMAIL_HASH || "null"); }
  catch (_) { return null; }
})();

// שם המשתמש -> מזהה המאגר, מתוך APP_USERS. משמש כשהמשימה משויכת דרך עמודת
// "אחראי" ולא דרך עמודת האימייל.
const OWNER_BY_NAME = (() => {
  try {
    const m = {};
    for (const w of Object.values(JSON.parse(process.env.APP_USERS || "{}"))) {
      if (w && w.name && w.id) m[w.name] = w.id;
    }
    return m;
  } catch (_) { return {}; }
})();

async function uidHash(email, salt) {
  const data = new TextEncoder().encode(salt + ":" + email);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export async function ownsTask(taskId, ownerId) {
  if (!ownerId) return false;
  if (OWNERS[taskId] === ownerId) return true;

  const token = process.env.MONDAY_TOKEN || "";
  if (!token || !OWNER_HASH || !OWNER_HASH.map || !OWNER_HASH.salt) return false;

  try {
    const res = await fetch("https://api.monday.com/v2", {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json", "API-Version": "2024-10" },
      body: JSON.stringify({
        query: `query($i: [ID!]) {
                  items(ids: $i) {
                    board { id }
                    column_values(ids: ["${COL_OWNER}","${COL_EMAIL}"]) { id text }
                  }
                }`,
        variables: { i: [taskId] },
      }),
    });
    const data = await res.json();
    if (data.errors) return false;
    const item = data.data?.items?.[0];
    // רק הלוח שלנו. items(ids:) הוא גלובלי, ומזהה משימה מלוח אחר לא אמור לעבור כאן.
    if (!item || String(item.board?.id) !== String(BOARD_ID)) return false;
    const col = {};
    for (const c of item.column_values || []) col[c.id] = (c.text || "").trim();

    // קודם עמודת "אחראי", ואז עמודת האימייל הישנה — אותו סדר כמו ב-refresh.mjs.
    const label = (col[COL_OWNER] || "").split(",")[0].trim();
    if (label && OWNER_BY_NAME[label]) return OWNER_BY_NAME[label] === ownerId;

    const email = (col[COL_EMAIL] || "").toLowerCase();
    if (!email) return false;
    return OWNER_HASH.map[await uidHash(email, OWNER_HASH.salt)] === ownerId;
  } catch (_) {
    return false;
  }
}
