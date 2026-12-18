const PALETTE = {
  deep: "123A37", green: "075C4D", ink: "142D2D", muted: "48605B",
  white: "FFFFFF", alternate: "F0F8F4", border: "D2E6DD",
  conflict: "FCEBDB", unknown: "FFF4D8",
};

let excelLibrary;
function loadExcel() {
  if (!excelLibrary) {
    excelLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("../assets/vendor/exceljs-4.4.0.min.js", import.meta.url).href;
      script.onload = () => {
        if (globalThis.ExcelJS?.Workbook) resolve(globalThis.ExcelJS);
        else reject(new Error("تعذّر تشغيل مكتبة Excel."));
      };
      script.onerror = () => {
        script.remove();
        reject(new Error("تعذّر تحميل مكتبة Excel. تحقّق من الاتصال وأعد المحاولة."));
      };
      document.head.append(script);
    }).catch(error => {
      excelLibrary = undefined;
      throw error;
    });
  }
  return excelLibrary;
}

const color = (argb) => ({ argb: "FF" + argb });
const fill = (tone) => ({ type: "pattern", pattern: "solid", fgColor: color(tone) });
const line = { style: "thin", color: color(PALETTE.border) };
const ratio = (n, d) => d ? n / d : null;
const isKnown = (r) => Boolean(r?.status && r.status !== "unknown");
const TZ = "Asia/Gaza";
const dateLabel = (date) => new Intl.DateTimeFormat("ar-PS-u-nu-latn", {
  timeZone: TZ, dateStyle: "medium", timeStyle: "short",
}).format(date);
// Excel dates are stored without timezone. Convert the Gaza wall-clock fields
// to the serial Excel displays so changing the reader's timezone has no effect.
function excelDate(timestamp) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.valueOf()) || !timestamp) return null;
  const fields = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(fields.year, Number(fields.month) - 1, fields.day,
    fields.hour, fields.minute, fields.second));
}

function sheet(book, name, title, headers, widths, values, exported, options = {}) {
  const ws = book.addWorksheet(name, {
    views: [{ state: "frozen", rightToLeft: true, ySplit: 4, xSplit: options.freeze || 0 }],
    pageSetup: {
      paperSize: 9, orientation: options.portrait ? "portrait" : "landscape",
      fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.4, header: 0.12, footer: 0.15 },
      printTitlesRow: "1:4",
    },
  });
  ws.headerFooter.oddFooter = "&Rللاستخدام الإداري الداخلي&L&P / &N";
  widths.forEach((width, i) => { ws.getColumn(i + 1).width = width; });
  const last = ws.getColumn(headers.length).letter;
  const titles = [
    [title, PALETTE.deep, PALETTE.white, 18],
    ["إدارة مخيم أبو عريبان  |  تقييم الحالة الوظيفية لأرباب الأسر", PALETTE.green, PALETTE.white, 11],
    ["نسخة داخلية سرية  |  " + dateLabel(exported), PALETTE.alternate, PALETTE.muted, 10],
  ];
  for (const [i, [text, bg, fg, size]] of titles.entries()) {
    ws.mergeCells("A" + (i + 1) + ":" + last + (i + 1));
    const cell = ws.getCell(i + 1, 1);
    cell.value = text;
    cell.fill = fill(bg);
    cell.font = { name: "IBM Plex Sans Arabic", bold: i === 0, size, color: color(fg) };
    cell.alignment = { horizontal: "right", vertical: "middle", readingOrder: "rtl" };
    ws.getRow(i + 1).height = i === 0 ? 33 : 23;
  }
  const header = ws.getRow(4);
  header.values = headers;
  header.height = options.headerHeight || 29;
  header.eachCell(cell => {
    cell.fill = fill(PALETTE.green);
    cell.font = { name: "IBM Plex Sans Arabic", size: 11, bold: true, color: color(PALETTE.white) };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true, readingOrder: "rtl" };
    cell.border = { bottom: line };
  });
  for (const [i, entry] of values.entries()) {
    const row = ws.addRow(entry.cells);
    row.height = options.rowHeight || 25;
    for (let column = 1; column <= headers.length; column++) {
      const cell = row.getCell(column);
      const value = cell.value;
      cell.fill = fill(entry.tone || (i % 2 ? PALETTE.alternate : PALETTE.white));
      cell.border = { bottom: line, left: line };
      cell.font = { name: "IBM Plex Sans Arabic", size: 11, color: color(PALETTE.ink) };
      cell.alignment = { horizontal: typeof value === "number" || value instanceof Date ? "center" : "right",
        vertical: "middle", wrapText: true, readingOrder: "rtl" };
      if (options.percent?.includes(column)) cell.numFmt = "0.0%";
      if (value instanceof Date) cell.numFmt = "yyyy-mm-dd hh:mm";
    }
  }
  const end = 4 + values.length;
  if (values.length && options.filter !== false) ws.autoFilter = "A4:" + last + end;
  ws.pageSetup.printArea = "A1:" + last + end;
  return ws;
}

export function makeWorkbook(Workbook, data, statusLabels, incomeLabels, exported = new Date()) {
  const book = new Workbook();
  book.creator = "إدارة مخيم أبو عريبان";
  book.created = exported;
  book.title = "نتائج تقييم أرباب الأسر";
  const { reviewers, families, reviews } = data;
  const member = new Map(reviewers.map(r => [r.id, r.name]));
  const byFamily = new Map(families.map(f => [f.id, new Map()]));
  const byReviewer = new Map(reviewers.map(r => [r.id, []]));
  for (const r of reviews) {
    if (byFamily.has(r.family) && byReviewer.has(r.reviewer)) {
      byFamily.get(r.family).set(r.reviewer, r);
      byReviewer.get(r.reviewer).push(r);
    }
  }
  const familyInfo = new Map(families.map(f => [f.id, f]));
  const counts = { received: 0, known: 0, evaluated: 0, conflict: 0 };
  const comparison = families.map(f => {
    const values = reviewers.map(r => byFamily.get(f.id).get(r.id));
    const choices = values.filter(isKnown);
    const received = values.filter(Boolean).length;
    const frequencies = new Map();
    for (const r of choices) frequencies.set(r.status, (frequencies.get(r.status) || 0) + 1);
    const conflict = frequencies.size > 1;
    const label = !received ? "لم يُقيّم" : !choices.length ? "غير معلوم" :
      conflict ? "تعارض للمراجعة" : choices.length === 1 ? "معلومة واحدة" : "متوافق";
    counts.received += received;
    counts.known += choices.length;
    counts.evaluated += Number(received > 0);
    counts.conflict += Number(conflict);
    return {
      conflict, tone: conflict ? PALETTE.conflict : !choices.length && received ? PALETTE.unknown : null,
      cells: [f.seq, f.id, f.name, ...values.map(r => r ? statusLabels[r.status] || r.status : "لم يرسل"),
        received, choices.length, ratio(choices.length, reviewers.length),
        ratio(Math.max(0, ...frequencies.values()), choices.length), label],
    };
  });
  const total = families.length * reviewers.length;
  sheet(book, "الملخص", "ملخص التقييمات", ["المؤشر", "القيمة", "التوضيح"], [35, 16, 49], [
    { cells: ["الأسر المستهدفة", families.length, "الأسر المعتمدة في كشف MOOD"] },
    { cells: ["أعضاء التقييم", reviewers.length, "الأعضاء المضافون إلى المسح"] },
    { cells: ["التقييمات المتوقعة", total, "عدد الأسر × عدد الأعضاء"] },
    { cells: ["التقييمات المستلمة", counts.received, "يشمل اختيار «غير معلوم»"] },
    { cells: ["نسبة الإنجاز", ratio(counts.received,total), "التقييمات المستلمة ÷ التقييمات المتوقعة"] },
    { cells: ["التقييمات المعلومة", counts.known, "حالة وظيفية محددة"] },
    { cells: ["الأسر التي استُلم لها تقييم", counts.evaluated, "تقييم واحد على الأقل"] },
    { cells: ["الأسر التي لم تُقيّم", families.length-counts.evaluated, "لم يصل أي تقييم"] },
    { cells: ["أسر تحتاج إلى مراجعة", counts.conflict, "اختلف عضوان أو أكثر في الحالة الوظيفية"] },
  ], exported, { portrait:true, filter:false }).getCell("B9").numFmt = "0.0%";

  sheet(book, "إنجاز الأعضاء", "إنجاز الأعضاء", ["العضو", "المطلوب", "المستلم", "المعلوم", "غير معلوم", "المتبقي", "نسبة الإنجاز"],
    [32,12,12,12,13,12,15], reviewers.map(r => {
      const entries = byReviewer.get(r.id);
      const known = entries.filter(isKnown).length;
      return { cells:[r.name, families.length, entries.length, known, entries.length-known,
        families.length-entries.length, ratio(entries.length, families.length)] };
    }), exported, { percent:[7] });

  const headers = ["التسلسل", "رمز الأسرة", "رب الأسرة", ...reviewers.map(r => r.name),
    "المستلم", "المعلوم", "التغطية", "الاتفاق", "حالة المقارنة"];
  const widths = [8,12,26,...reviewers.map(() => 17),8,8,9,9,16];
  const compareOptions = { percent:[6+reviewers.length,7+reviewers.length], freeze:3, headerHeight:42, rowHeight:37 };
  sheet(book,"مقارنة الأسر","مقارنة الحالات الوظيفية حسب الأسرة",headers,widths,comparison,exported,compareOptions);
  sheet(book,"التعارضات","أسر تحتاج مراجعة الحالة الوظيفية",headers,widths,comparison.filter(r => r.conflict),exported,compareOptions);
  sheet(book,"التقييمات التفصيلية","سجل التقييمات المستلمة",
    ["التسلسل","رمز الأسرة","رب الأسرة","العضو","الحالة الوظيفية","انتظام الدخل","تفاصيل الحالة","آخر تحديث بتوقيت غزة"],
    [9,12,28,27,22,18,44,23],
    reviews.filter(r => familyInfo.has(r.family) && member.has(r.reviewer)).map(r => {
      const f = familyInfo.get(r.family);
      return { cells:[f.seq,f.id,f.name,member.get(r.reviewer),statusLabels[r.status] || r.status,
        incomeLabels[r.income] || "",r.detail || "",excelDate(r.updated)] };
    }),exported,{ freeze:3,rowHeight:60 });
  return book;
}

export async function downloadExcel(data, statusLabels, incomeLabels) {
  const { Workbook } = await loadExcel();
  const now = new Date();
  const report = makeWorkbook(Workbook,data,statusLabels,incomeLabels,now);
  const buffer = await report.xlsx.writeBuffer();
  const file = new Blob([buffer],{ type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "MOOD-تقييم-أرباب-الأسر-" + now.toISOString().slice(0,10) + ".xlsx";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30_000);
}
