// ========================================
// يبني ملف معرفة الشات من بيانات الفعاليات الحقيقية
// (js/event-data.js) بدل ما الفعاليات تتكتب بايد في الكود
//
// التشغيل:  npm run build:events
// ========================================

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = process.cwd();

const sourcePath = path.join(root, "js", "event-data.js");
const outputPath = path.join(root, "backend", "knowledge", "site", "events.txt");

const source = fs.readFileSync(sourcePath, "utf8");

const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { filename: "event-data.js" });

const events = Array.isArray(sandbox.window.eventsData) ? sandbox.window.eventsData : [];

function clean(text, limit) {
    return String(text || "")
        .replace(/\r/g, "")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{2,}/g, "\n")
        .trim()
        .slice(0, limit);
}

const lines = [
    "فعاليات وأنشطة عشيرة جوالة كلية العلوم بجامعة عين شمس.",
    "الملف ده بيتولد أوتوماتيك من بيانات الموقع (js/event-data.js)، فمتعدلهوش بإيدك.",
    "لو عايز تضيف فعالية، ضيفها في event-data.js وبعدها شغل: npm run build:events",
    "",
];

const sorted = [...events].sort(
    (a, b) => String(a.date || "").localeCompare(String(b.date || ""))
);

for (const event of sorted) {

    if (!event || !event.name) continue;

    lines.push(`فعالية: ${clean(event.name, 120)}`);

    if (event.dateText || event.date) {
        lines.push(`الموعد: ${clean(event.dateText || event.date, 120)}`);
    }

    if (event.endDate && event.date) {
        lines.push(`بتنتهي: ${clean(event.endDate, 40)}`);
    }

    if (event.location) {
        lines.push(`المكان: ${clean(event.location, 120)}`);
    }

    if (event.category) {
        lines.push(`النوع: ${clean(event.category, 60)}`);
    }

    const details = clean(event.description || event.details, 400);

    if (details) {
        lines.push(`تفاصيل: ${details}`);
    }

    if (event.link) {
        lines.push(`صفحة الفعالية: ${clean(event.link, 200)}`);
    }

    lines.push("");
}

if (!sorted.length) {
    lines.push("مفيش فعاليات مضافة حاليًا.");
    lines.push("");
}

fs.mkdirSync(path.dirname(outputPath), {recursive: true});
fs.writeFileSync(outputPath, lines.join("\n"), "utf8");

console.log(`كتبت ${sorted.length} فعالية في ${outputPath}`);
