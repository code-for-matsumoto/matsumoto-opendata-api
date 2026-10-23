// ごみ・資源物収集日程表（地区別 PDF、A3 2ページ、月ごとのカレンダー）から 日付×品目 を取り出す。
// pdftotext -bbox の単語の座標で、日付の数字のマス（7列×週）に品目の文字を割り当てる。
// 確かめられないもの（未知の品目・日付の抜け・曜日のずれ・毎週の収集日の抜け）は problems に入れ、呼び出し側で配信しない。
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type Word = { x0: number; y0: number; x1: number; y1: number; t: string; page: number };
export type CalendarRow = { 日付: string; 曜日: string; 品目: string };
export type Legend = { 品目: string; 説明: string };
export type Calendar = { title: string; rows: CalendarRow[]; legend: Legend[]; problems: string[] };

const WD = ["日", "月", "火", "水", "木", "金", "土"];
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');

function words(buf: Buffer): Word[] {
  const file = join(mkdtempSync(join(tmpdir(), "pdf-")), "in.pdf");
  writeFileSync(file, buf);
  const html = execFileSync("pdftotext", ["-bbox", file, "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 });
  const out: Word[] = [];
  html.split(/<page /).slice(1).forEach((pg, page) => {
    for (const m of pg.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g))
      out.push({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], t: decode(m[5]), page });
  });
  return out;
}

const h = (w: Word) => w.y1 - w.y0;
const cx = (w: Word) => (w.x0 + w.x1) / 2;
const isDay = (w: Word) => /^\d{1,2}$/.test(w.t) && +w.t >= 1 && +w.t <= 31;
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const weekday = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();

export function parseCalendar(buf: Buffer): Calendar {
  const ws = words(buf);
  const problems: string[] = [];
  const all = ws.map((w) => w.t).join("");
  const title = (all.match(/^(.*?ごみ・資源物収集日程表)/) ?? [])[1] ?? "";
  const r = all.match(/令和(\d+)年4月1日/);
  if (!r) return { title, rows: [], legend: [], problems: ["年度（令和N年4月1日）が見つからない"] };
  const fy = 2018 + Number(r[1]);

  // 月の見出し: 大きい数字＋「月」
  const heads: { page: number; month: number; x: number; y: number }[] = [];
  for (const w of ws) {
    if (w.t !== "月" || h(w) < 18) continue;
    const n = ws.find((v) => v.page === w.page && /^\d{1,2}$/.test(v.t) && Math.abs(v.x1 - w.x0) < 5 && Math.abs(v.y0 - w.y0) < 3);
    if (n) heads.push({ page: w.page, month: +n.t, x: w.x0, y: w.y1 });
  }
  const months = heads.map((x) => x.month).sort((a, b) => ((a + 8) % 12) - ((b + 8) % 12));
  if (months.join() !== "4,5,6,7,8,9,10,11,12,1,2,3") problems.push(`月の見出しが12か月そろわない: ${months.join(",")}`);

  const rows: CalendarRow[] = [];
  const fragments = new Map<string, string[]>();
  const seen = new Map<string, number>();
  for (const hd of heads) {
    const year = hd.month >= 4 ? fy : fy + 1;
    const left = hd.x < 420;
    const [bx0, bx1] = left ? [20, 422] : [422, 830];
    const below = heads.filter((o) => o.page === hd.page && (o.x < 420) === left && o.y > hd.y).map((o) => o.y);
    const by1 = below.length ? Math.min(...below) - 25 : Infinity;
    const inBlock = (w: Word) => w.page === hd.page && cx(w) >= bx0 && cx(w) < bx1 && w.y0 > hd.y - 2 && w.y0 < by1;
    const blockWords = ws.filter(inBlock);
    // 日付の数字（大きいもの）で列の位置（7列）を合わせる
    const big = blockWords.filter((w) => isDay(w) && h(w) >= 14);
    // 週の行: y の近い大きい数字をまとめる
    const lines: number[] = [];
    for (const w of [...big].sort((a, b) => a.y0 - b.y0)) if (!lines.length || w.y0 - lines[lines.length - 1] > 8) lines.push(w.y0);
    const pitch = lines.length > 1 ? (lines[lines.length - 1] - lines[0]) / (lines.length - 1) : 40;
    // 1日の曜日から、最初の行の数字は 1..7 のはず。列の中心 = a + b*曜日 を最小二乗で
    const pts = big.filter((w) => +w.t <= daysIn(year, hd.month)).map((w) => ({ wd: weekday(year, hd.month, +w.t), x: cx(w) }));
    const n = pts.length, sx = pts.reduce((s, p) => s + p.wd, 0), sy = pts.reduce((s, p) => s + p.x, 0);
    const sxx = pts.reduce((s, p) => s + p.wd * p.wd, 0), sxy = pts.reduce((s, p) => s + p.wd * p.x, 0);
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n;
    const bad = pts.filter((p) => Math.abs(a + b * p.wd - p.x) > b * 0.3);
    if (bad.length || !(b > 40 && b < 70)) problems.push(`${hd.month}月: 日付の数字が曜日の列に並ばない（${bad.length}件）`);
    const col = (x: number) => Math.round((x - a) / b);
    const lineOf = (y: number) => { let k = -1; lines.forEach((l, i) => { if (y >= l - 4) k = i; }); return k; };

    // マス（週の行×曜日）→ そのマスの日付の数字（2つの日が1マスに入る「23/30」「24/31」は小さい数字）
    const cells = new Map<string, Word[]>();
    for (const w of blockWords.filter(isDay)) {
      if (+w.t > daysIn(year, hd.month)) continue;
      const li = lineOf(w.y0);
      if (li < 0) continue;
      const c = h(w) >= 14 ? col(cx(w)) : weekday(year, hd.month, +w.t);
      if (h(w) < 14 && Math.abs(col(cx(w)) - c) > 1) { problems.push(`${hd.month}月${w.t}日: 2日入りのマスの位置が曜日と合わない`); continue; }
      if (c !== weekday(year, hd.month, +w.t)) { problems.push(`${hd.month}月${w.t}日: 列の曜日が違う`); continue; }
      const k = `${li}:${c}`;
      cells.set(k, [...(cells.get(k) ?? []), w]);
    }
    for (let d = 1; d <= daysIn(year, hd.month); d++) seen.set(ymd(year, hd.month, d), seen.get(ymd(year, hd.month, d)) ?? 0);
    for (const ds of cells.values()) for (const d of ds) seen.set(ymd(year, hd.month, +d.t), (seen.get(ymd(year, hd.month, +d.t)) ?? 0) + 1);

    // 品目の文字: 数字以外で、週の行（数字の高さ）から次の行の手前までにあるもの。1マスの幅より広い文（注記）は除く
    const items = new Map<string, Word[]>();
    for (const w of blockWords) {
      if (isDay(w) || w.x1 - w.x0 > b * 1.2) continue;
      const li = lineOf(w.y0 + 3);
      if (li < 0) continue; // 最初の週より上（見出し・標語）
      if (w.y0 - lines[li] > pitch - 2) continue; // 最後の週より下（凡例など）
      const k = `${li}:${col(cx(w))}`;
      items.set(k, [...(items.get(k) ?? []), w]);
    }
    const emit = (d: number, v: Word[]) => {
      v.sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
      const txt = v.map((w) => w.t).join("").replace(/\s/g, "");
      // 2行に折り返した略号（「スチール缶・」「その他金属」）は行ごとの断片も覚えておき、凡例との照合に使う
      const frags: string[] = [];
      let lastY = -1e9;
      for (const w of v) { if (w.y0 - lastY > 4) frags.push(""); frags[frags.length - 1] += w.t.replace(/\s/g, ""); lastY = w.y0; }
      fragments.set(txt, frags);
      rows.push({ 日付: ymd(year, hd.month, d), 曜日: WD[weekday(year, hd.month, d)], 品目: txt });
      return txt;
    };
    for (const [k, v] of items) {
      const ds = cells.get(k);
      const label = v.map((w) => w.t).join("");
      if (!ds) { problems.push(`${hd.month}月: 日付のないマスに「${label}」`); continue; }
      if (ds.length === 1) {
        // ふつうのマス: 品目は数字より下にある
        // 「13※」のように数字の右に付く「※」（特別収集）は別の品目にする
        const mark = v.filter((w) => w.t === "※");
        const body = v.filter((w) => w.t !== "※");
        if (body.some((w) => w.y0 < ds[0].y1 - 4)) { problems.push(`${hd.month}月${ds[0].t}日: 「${label}」が日付の数字と同じ高さにある`); continue; }
        if (mark.length) emit(+ds[0].t, mark);
        if (body.length) emit(+ds[0].t, body);
        continue;
      }
      // 2日入りのマス: 小さい数字の右に並ぶ品目はその日。両方の下にある品目は、毎週の「可」「プラ資」なら両日、それ以外は決められない
      const rest: Word[] = [];
      const byDay = new Map<number, Word[]>();
      for (const w of v) {
        const n = ds.find((d) => Math.abs((d.y0 + d.y1) / 2 - (w.y0 + w.y1) / 2) < 7 && w.x0 >= d.x1 - 2);
        if (n) byDay.set(+n.t, [...(byDay.get(+n.t) ?? []), w]); else rest.push(w);
      }
      for (const [d, ws2] of byDay) emit(d, ws2);
      if (rest.length) {
        const txt = rest.map((w) => w.t).join("").replace(/\s/g, "");
        if (byDay.size || !["可", "プラ資"].includes(txt)) { problems.push(`${hd.month}月${ds.map((d) => d.t).join("/")}日: 2日入りのマスの「${txt}」がどちらの日か決められない`); continue; }
        for (const d of ds) emit(+d.t, rest);
      }
    }
  }
  const missing = [...seen].filter(([, c]) => c !== 1).map(([d, c]) => `${d}(${c})`);
  if (missing.length) problems.push(`日付が0回か2回以上: ${missing.slice(0, 10).join(" ")}${missing.length > 10 ? " …" : ""}`);
  if (seen.size !== (new Date(Date.UTC(fy + 1, 2, 31)).getTime() - new Date(Date.UTC(fy, 3, 1)).getTime()) / 864e5 + 1) problems.push(`日数が ${seen.size}`);

  // 凡例（1ページ目の下）: 大きい字の略号と、その右の小さい字の説明
  const p0 = ws.filter((w) => w.page === 0);
  const top = Math.max(...p0.filter((w) => isDay(w) && w.x1 < 430).map((w) => w.y1)) + 12;
  const used = new Set(rows.map((x) => x.品目));
  const legend = parseLegend(p0, top, used);
  // 「※」は凡例の下の「※ 特別収集（有料）」
  if (used.has("※")) {
    if (all.replace(/\s/g, "").includes("※特別収集（有料）")) legend.push({ 品目: "※", 説明: "特別収集（有料）" });
    else problems.push("「※」の説明が見つからない");
  }
  // 品目の略号は凡例にあるはず（凡例の略号が2行に折り返しているものは、凡例の文字の並びに含まれるかで確かめる）
  const flat = (t: string) => t.replace(/[・\s]/g, "");
  const legendText = flat(p0.filter((w) => w.y0 > top && w.x1 < 430).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map((w) => w.t).join(""));
  const legendCols = flat(p0.filter((w) => w.y0 > top && w.x1 < 430).sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0).map((w) => w.t).join(""));
  const legendWords = new Set(p0.filter((w) => w.y0 > top && w.x1 < 430).map((w) => w.t.replace(/\s/g, "")));
  for (const t of used) {
    if (legend.some((l) => l.品目 === t) || legendText.includes(flat(t)) || legendCols.includes(flat(t))) continue;
    if ((fragments.get(t) ?? []).every((f) => legendWords.has(f))) continue;
    problems.push(`凡例にない品目「${t}」`);
  }

  // 毎週の収集日（凡例の「毎週 月・金曜日」）に抜けがないか
  for (const l of legend) {
    const m = l.説明.match(/毎週([月火水木金土日・]+)曜日/);
    if (!m) continue;
    const wds = m[1].split("・").map((c) => WD.indexOf(c));
    const have = new Set(rows.filter((x) => x.品目 === l.品目 || x.品目.startsWith(`${l.品目}・`)).map((x) => x.日付));
    const miss = [...seen.keys()].filter((d) => { const [y, mo, dd] = d.split("-").map(Number); return wds.includes(weekday(y, mo, dd)) && !have.has(d); });
    // 祝日と年末年始（12/29〜1/3）は収集しないことがある。それ以外の抜けは読み取りの誤りとみなす
    const odd = miss.filter((d) => !HOLIDAYS[fy]?.includes(d) && !/-(12-29|12-30|12-31|01-01|01-02|01-03)$/.test(d));
    if (!HOLIDAYS[fy]) problems.push(`${fy}年度の祝日の一覧が無い（gomi-calendar.ts の HOLIDAYS に足す）`);
    if (odd.length) problems.push(`「${l.品目}」（毎週${m[1]}）が無い日: ${odd.join(" ")}`);
  }
  return { title, rows: rows.sort((p, q) => p.日付.localeCompare(q.日付)), legend, problems };
}

/** 年度ごとの祝日（内閣府「国民の祝日」。振替休日・国民の休日を含む）。毎週の収集日の抜けを確かめるのに使う */
const HOLIDAYS: Record<number, string[]> = {
  2026: ["2026-04-29", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06", "2026-07-20", "2026-08-11", "2026-09-21", "2026-09-22", "2026-09-23",
    "2026-10-12", "2026-11-03", "2026-11-23", "2027-01-01", "2027-01-11", "2027-02-11", "2027-02-23", "2027-03-21", "2027-03-22"],
};

/** 凡例: 大きい字の略号と、その右の小さい字の説明。説明に別の略号が混ざる・長すぎるなど、読み取りが怪しいものは説明を空にする */
function parseLegend(ws: Word[], top: number, used: Set<string>): Legend[] {
  const area = ws.filter((w) => w.y0 > top && w.x1 < 430);
  const end = Math.min(...area.filter((w) => w.t === "※" || /^大型プラスチック資源$/.test(w.t) && h(w) > 13).map((w) => w.y0), Infinity);
  const zone = area.filter((w) => w.y0 < end - 2);
  const codes = zone.filter((w) => h(w) >= 14);
  // 略号: 大きい字で、同じ行の近い単語をつなぐ（「資」「源」→「資源」）
  const groups: Word[][] = [];
  for (const w of [...codes].sort((a, b) => a.x0 - b.x0)) {
    const g = groups.find((g) => Math.abs(g[0].y0 - w.y0) < 3 && w.x0 - g[g.length - 1].x1 < 12 && w.x0 > g[g.length - 1].x1 - 2);
    if (g) g.push(w); else groups.push([w]);
  }
  const out: Legend[] = [];
  for (const g of groups) {
    const x1 = g[g.length - 1].x1, y = (g[0].y0 + g[0].y1) / 2;
    const nextX = Math.min(...groups.filter((o) => Math.abs((o[0].y0 + o[0].y1) / 2 - y) < 15 && o[0].x0 > x1).map((o) => o[0].x0), 430);
    const desc = zone.filter((w) => h(w) < 14 && w.x0 >= x1 - 2 && w.x1 <= nextX + 2 && Math.abs((w.y0 + w.y1) / 2 - y) < 14)
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)
      .reduce<{ lines: string[]; y: number }>((acc, w) => {
        if (w.y0 - acc.y > 4) acc.lines.push("");
        acc.lines[acc.lines.length - 1] += w.t.replace(/\s/g, "");
        acc.y = w.y0;
        return acc;
      }, { lines: [], y: -1e9 }).lines
      // 2行の説明は、行末が「・」「と」でなく次の行が「（」「・」で始まらなければ「・」でつなぐ（「プラスチック資源」「小型家電・電池類」）
      .reduce((a, l) => (!a || /[・と（]$/.test(a) || /^[（・【]/.test(l) ? a + l : `${a}・${l}`), "");
    const code = g.map((w) => w.t).join("");
    const d = desc.replace(/\s/g, "").replace(/^資源物(?=.)/, ""); // 「資源物」は凡例のまとまりの見出し
    const others = [...used].filter((u) => u !== code && u.length >= 3 && d.includes(u));
    out.push({ 品目: code, 説明: d && d.length <= 40 && !others.length && !/[。、]/.test(d) ? d : "" });
  }
  return out;
}
