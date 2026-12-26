const fs = require("fs").promises;
const path = require("path");

const knowledgePath = path.join(__dirname, "../knowledge");

// ========================================
// Settings
// ========================================

// الملفات ثابتة، فبنقراها مرة ونخزنها في الذاكرة
const CACHE_TTL_MS = 5 * 60 * 1000;

// حجم القطعة الواحدة: صغير كفاية إن البحث يبقى دقيق،
// وكبير كفاية إن الجواب يبقى فيه سياق
const MAX_CHUNK_CHARS = 900;

let cache = {
    at: 0,
    chunks: [],
};


// ========================================
// Split File Into Chunks
// ========================================

function splitIntoChunks(content) {

    const blocks = content
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .filter(Boolean);

    const chunks = [];
    let current = "";

    function flush() {
        if (current.trim()) {
            chunks.push(current.trim());
        }
        current = "";
    }

    for (let block of blocks) {

        // بلوك أطول من الحد: نقصه عند أقرب سطر أو مسافة
        while (block.length > MAX_CHUNK_CHARS) {

            let cut = block.lastIndexOf("\n", MAX_CHUNK_CHARS);

            if (cut < MAX_CHUNK_CHARS / 2) {
                cut = block.lastIndexOf(" ", MAX_CHUNK_CHARS);
            }

            if (cut < MAX_CHUNK_CHARS / 2) {
                cut = MAX_CHUNK_CHARS;
            }

            flush();
            chunks.push(block.slice(0, cut).trim());
            block = block.slice(cut).trim();
        }

        if (!block) continue;

        if (current && current.length + block.length + 2 > MAX_CHUNK_CHARS) {
            flush();
        }

        current = current
            ? `${current}\n\n${block}`
            : block;
    }

    flush();

    return chunks;
}


// ========================================
// Load Knowledge
// ========================================

async function readKnowledge() {

    const chunks = [];

    async function readFolder(folderPath, category) {

        const files = await fs.readdir(folderPath);

        for (const file of files) {

            if (!file.endsWith(".txt")) continue;

            const filePath = path.join(folderPath, file);
            const content = await fs.readFile(filePath, "utf-8");

            const parts = splitIntoChunks(content);

            parts.forEach((part, index) => {
                chunks.push({
                    category,
                    file,
                    chunkIndex: index,
                    content: part,
                });
            });
        }
    }

    const categories = await fs.readdir(knowledgePath, {
        withFileTypes: true,
    });

    for (const category of categories) {
        if (!category.isDirectory()) continue;

        await readFolder(
            path.join(knowledgePath, category.name),
            category.name
        );
    }

    return chunks;
}


async function loadKnowledge() {

    const now = Date.now();

    if (cache.chunks.length && now - cache.at < CACHE_TTL_MS) {
        return cache.chunks;
    }

    const chunks = await readKnowledge();

    cache = {
        at: now,
        chunks,
    };

    return chunks;
}


module.exports = {
    loadKnowledge,
    splitIntoChunks,
};
