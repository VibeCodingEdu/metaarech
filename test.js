// בדיקות חישוב הלוח. הרצה: node test.js
// מקור בלתי תלוי להשוואה: הלוח העברי והיוליאני של ICU, דרך Intl.
const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const source = html.match(/<script id="calendar">([\s\S]*?)<\/script>/)[1];
const HebCal = new Function(source + '; return HebCal;')();

const fmt = calendar => new Intl.DateTimeFormat('en-u-ca-' + calendar, {
  timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric'
});
const hebrew = fmt('hebrew');
const parts = (f, date) => Object.fromEntries(f.formatToParts(date).map(p => [p.type, p.value]));

const ICU_MONTHS = {
  Tishri: 'tishrei', Heshvan: 'cheshvan', Kislev: 'kislev', Tevet: 'tevet', Shevat: 'shevat',
  Adar: 'adar', 'Adar I': 'adar1', 'Adar II': 'adar2',
  Nisan: 'nisan', Iyar: 'iyar', Sivan: 'sivan', Tamuz: 'tammuz', Av: 'av', Elul: 'elul'
};

// rd של 1.1.1970
const UNIX_RD = 719163;
const toDate = rd => new Date((rd - UNIX_RD) * 86400000);

// כל יום בשנים העבריות 5300–5900 (בערך 1540–2140)
let checked = 0;
for (let year = 5300; year <= 5900; year++) {
  for (const m of HebCal.months(year)) {
    for (let day = 1; day <= m.days; day++) {
      const rd = m.start + day - 1;
      const icu = parts(hebrew, toDate(rd));
      const got = `${day} ${m.key} ${year}`;
      const want = `${icu.day} ${ICU_MONTHS[icu.month]} ${parseInt(icu.year, 10)}`;
      assert.strictEqual(got, want, `אי התאמה ב-rd ${rd}`);
      const date = toDate(rd), g = HebCal.gregorian(rd);
      assert.deepStrictEqual([g.y, g.m, g.d], [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()]);
      assert.strictEqual(HebCal.weekday(rd), date.getUTCDay());
      checked++;
    }
  }
}
console.log(`לוח עברי, גרגוריאני ויום בשבוע: ${checked} ימים תואמים`);

// יוליאני: נקודות ידועות
const rdOf = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000 + UNIX_RD;
for (const [g, j] of [
  [[1582, 10, 15], [1582, 10, 5]],
  [[1752, 9, 14], [1752, 9, 3]],
  [[1917, 11, 7], [1917, 10, 25]],
  [[1900, 3, 14], [1900, 3, 1]]
]) {
  const got = HebCal.julian(rdOf(...g));
  assert.deepStrictEqual([got.y, got.m, got.d], j);
}
console.log('לוח יוליאני: תואם');

// חיפוש: ביום ד' כ' טבת, 1880–1910, מול מעבר יום־יום על ICU
const expected = [];
for (let rd = rdOf(1880, 1, 1); rd <= rdOf(1910, 12, 31); rd++) {
  const icu = parts(hebrew, toDate(rd));
  if (icu.day === '20' && icu.month === 'Tevet' && toDate(rd).getUTCDay() === 3) expected.push(rd);
}
const q = { weekday: 3, day: 20, month: 'tevet', era: 'civil', from: 1880, to: 1910 };
assert.deepStrictEqual(HebCal.search(q).map(r => r.rd), expected);
console.log(`חיפוש לדוגמה: ${expected.length} תוצאות, ${expected.map(rd => toDate(rd).toISOString().slice(0, 10)).join(', ')}`);

// ר"ח טבת: יומיים רק כשכסלו מלא
for (const y of [5640, 5641, 5642, 5643, 5644]) {
  const kislev = HebCal.months(y).find(m => m.key === 'kislev');
  const rc = HebCal.search({ weekday: null, day: 'rc', month: 'tevet', era: 'hebrew', from: y, to: y });
  assert.strictEqual(rc.length, kislev.days === 30 ? 2 : 1);
}
// אדר בלי ציון: בשנה מעוברת שתי תוצאות
assert(HebCal.isLeap(5642) === false && HebCal.isLeap(5643));
assert.strictEqual(HebCal.search({ weekday: null, day: 14, month: 'adar', era: 'hebrew', from: 5643, to: 5643 }).length, 2);
// א' תשרי לעולם אינו חל ביום ראשון, רביעי או שישי
for (const weekday of [0, 3, 5])
  assert.strictEqual(HebCal.search({ weekday, day: 1, month: 'tishrei', era: 'hebrew', from: 5000, to: 6000 }).length, 0);
console.log('מקרי קצה: תקינים');
// כ' טבת לעולם אינו חל ביום שלישי
assert.strictEqual(HebCal.search({ weekday: 2, day: 20, month: 'tevet', era: 'hebrew', from: 4700, to: 6700 }).length, 0);
console.log('כ׳ טבת לא חל ביום שלישי');

// פרשות: טביעת אצבע לכל 14 סוגי השנים, בארץ ובחו"ל.
// הערכים הושוו ל-Hebcal (hebcal.com) ב-30.12.2026: 1,389 שבתות, בלי אף הבדל.
const crypto = require('crypto');
const lines = [];
for (const y of [5750, 5751, 5752, 5753, 5754, 5755, 5756, 5757, 5760, 5761, 5762, 5765, 5771, 5790])
  for (const israel of [true, false])
    lines.push([...HebCal.sidraYear(y, israel)].filter(([, v]) => v.length)
      .sort((a, b) => a[0] - b[0]).map(([rd, v]) => rd + ':' + v.join('+')).join(';'));
const print = crypto.createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);
assert.strictEqual(lines.join(';').split(';').length, 1389);
assert.strictEqual(print, '393eee600e95588e', `טביעת אצבע: ${print}`);
console.log('פרשות: תקינות');

// שנה באותיות
for (const [text, year] of [['תרמ״ג', 5643], ['תרמ"ג', 5643], ['ה׳תרמ״ג', 5643], ["ה'תרמ\"ג", 5643],
  ['שנת תרמ״ג לפ״ק', 5643], ['עת״ר', 5670], ['5643', 5643], ['תשפ״ז', 5787], ['abc', null]])
  assert.strictEqual(HebCal.parseYear(text), year, text);
console.log('שנה באותיות: תקין');

// חיפוש לפי פרשה, חג ומוצ"ש
const base = { weekday: null, day: null, month: null, parsha: null, holiday: null, year: 5643, israel: false, era: 'civil', from: 0, to: 0 };
const noach = HebCal.search({ ...base, parsha: 1 });
assert.strictEqual(noach.length, 7);
const motzash = HebCal.search({ ...base, parsha: 1, weekday: 'motzash' });
assert.strictEqual(motzash.length, 1);
assert.strictEqual(motzash[0].rd, noach[noach.length - 1].rd + 1, 'מוצ"ש פרשת נח הוא אחרי שבת נח');
assert.strictEqual(HebCal.search({ ...base, holiday: 'chanuka' }).length, 8);
assert.strictEqual(HebCal.search({ ...base, holiday: 'pesach' }).length, 8);
assert.strictEqual(HebCal.search({ ...base, holiday: 'pesach', israel: true }).length, 7);
assert(HebCal.search({ ...base, parsha: 53 }).length > 0);
console.log('פרשה, חג ומוצ״ש: תקין');
