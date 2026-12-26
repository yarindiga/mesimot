// בדיקת "המשימה הזאת שייכת למשתמש הזה?" — משותפת ל-updates.mjs ול-edit.mjs.
//
// הרקע: shared/_owners.mjs נוצר בסנכרון המלא האחרון בלבד. משימה שנוצרה
// במאנדיי אחרי אותו סנכרון, או שהועברה מאז לאחראי אחר, כן מופיעה בדף של
// המשתמש — הרענון החי (functions/refresh.mjs) מזהה אותה לפי עמודת "אחראי" —
// אבל היא איננה במפה הסטטית. בלי הבדיקה הזאת כל ניסיון לסמן אותה היה מוחזר
// כ-not_yours, והמשתמש היה רואה "לא נשמר. בדקו חיבור ונסו שוב." בלי שום דרך
// להבין למה. זה בדיוק מה שקרה כשהסנכרון היומי נתקע (1-11.12.2026).
//
// לכן: קודם המפה הסטטית — מיידית, בלי רשת. רק אם היא לא מאשרת, שאילתת
// קריאה אחת למאנדיי על עמודת "אחראי" של אותה משימה. שאילתה בלבד, לעולם לא
// mutation. אם מאנדיי לא זמין או השם לא מזוהה — מסרבים, כמו קודם.
//
// 27.12.2026: עמודת האימייל נמחקה מהלוח, והשיוך נשען על עמודת "אחראי" בלבד.
import { OWNERS } from "./_owners.mjs";

const BOARD_ID = 5094207356;
const COL_OWNER = "dropdown_mmadnss8";   // "אחראי" — רשימה נפתחת עם שמות המשתמשים

// שם המשתמש -> מזהה המאגר שלו, מתוך APP_USERS (שכבר מכיל את השם).
const OWNER_BY_NAME = (() => {
  try {
    const m = {};
    for (const w of Object.values(JSON.parse(process.env.APP_USERS || "{}"))) {
      if (w && w.name && w.id) m[w.name] = w.id;
    }
    return m;
  } catch (_) { return {}; }
})();

export async function ownsTask(taskId, ownerId) {
  if (!ownerId) return false;
  if (OWNERS[taskId] === ownerId) return true;

  const token = process.env.MONDAY_TOKEN || "";
  if (!token) return false;

  try {
    const res = await fetch("https://api.monday.com/v2", {
      method: "POST",
      headers: { Authorization: token, "Content-Type": "application/json", "API-Version": "2024-10" },
      body: JSON.stringify({
        query: `query($i: [ID!]) {
                  items(ids: $i) {
                    board { id }
                    column_values(ids: ["${COL_OWNER}"]) { id text }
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

    const label = ((item.column_values?.[0]?.text) || "").split(",")[0].trim();
    if (!label) return false;
    return OWNER_BY_NAME[label] === ownerId;
  } catch (_) {
    return false;
  }
}
