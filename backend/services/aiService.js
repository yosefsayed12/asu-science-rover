const groq = require("../config/groq");
const { searchKnowledge, getContentWords, normalizeArabic } = require("./searchService");
const systemPrompt = require("../prompts/systemPrompt");

// ========================================
// Settings
// ========================================

const MODEL = "openai/gpt-oss-120b";

const MAX_TOKENS = 700;
const TEMPERATURE = 0.3;

// آخر 6 رسائل من المحادثة (3 أسئلة و3 ردود) كحد أقصى
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_CHARS = 800;

// عدد الردود اللي ممكن تشتغل في نفس الوقت على نفس السيرفر
const MAX_CONCURRENT_STREAMS = 6;

// محاولات الاتصال بالموديل
const GROQ_MAX_ATTEMPTS = 3;
const GROQ_RETRY_DELAY_MS = 400;

const NO_INFO_MESSAGE =
'معلش، معنديش معلومات كافية عن النقطة دي حاليًا. لو سؤالك متعلق بالكلية أو عشيرة الجوالة، تقدر تتواصل معانا من قسم "تواصل معنا"، وإحنا هنساعدك ❤️'
const BUSY_MESSAGE =
    "الخدمة عليها ضغط دلوقتي. جرب تبعت سؤالك تاني بعد لحظة 🙏";

const ERROR_MESSAGE =
    "حصلت مشكلة وأنا بجهز الرد. جرب تاني بعد لحظة 🙏";

// كلمات بتدل إن السؤال متابعة للي قبله
const FOLLOW_UP_MARKERS = [
    "وكمان", "كمان", "وكده", "وبعدين", "تاني", "اكتر", "اكثر",
    "ليه", "ليه؟", "يعني", "وكمل", "كمل", "وغيرها", "مثال", "امثله",
    "وبالنسبه", "وبالنسبه", "وكذلك", "طب", "طيب", "وبعدين",
];

const PARTIAL_NOTE = `ملاحظة: المعلومات اللي فوق ممكن تكون جزئية ومش كاملة.
لو السياق فيه جزء من الإجابة، جاوب على الجزء ده باختصار ووضّح إن الباقي مش متاح عندك.
لو السياق مش متعلق بالسؤال خالص، قول إنك مش لاقي المعلومة، واقترح التواصل على sciencerover@gmail.com
او التواصل على صفحة الفيسبوك.`;


// ========================================
// Helpers
// ========================================

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}


// بيشيل التطويل (ـ) والحروف المخفية اللي بتطلع شكلها بايظ
function sanitize(text) {
    return String(text || "")
        .replace(/\u0640+/g, "")
        .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, "")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}


function cleanHistory(history) {

    if (!Array.isArray(history)) {
        return [];
    }

    return history
        .filter((message) => (
            message &&
            typeof message.content === "string" &&
            (message.role === "user" || message.role === "assistant") &&
            message.content.trim()
        ))
        .slice(-MAX_HISTORY_MESSAGES)
        .map((message) => ({
            role: message.role,
            content: message.content.trim().slice(0, MAX_HISTORY_CHARS),
        }));
}


// ========================================
// Conversational Questions
// ========================================

const CONVERSATIONAL_PATTERNS = [
    "اسمك",
    "مين انت",
    "مين إنت",
    "انت مين",
    "إنت مين",
    "ازيك",
    "إزيك",
    "اهلا",
    "أهلا",
    "مرحبا",
    "شكرا",
    "شكراً",
    "السلام عليكم",
    "صباح الخير",
    "مساء الخير",
    "عامل ايه",
    "اخبارك",
    "ايه الاخبار",
    "الاخبار",
];

function isConversationalQuestion(question) {

    const normalizedQuestion = question.toLowerCase().trim();

    return CONVERSATIONAL_PATTERNS.some(
        (pattern) => normalizedQuestion.includes(pattern)
    );
}


// ========================================
// Build Messages
// ========================================

function buildMessages(prompt, history) {

    return [
        {
            role: "system",
            content: systemPrompt,
        },
        ...history,
        {
            role: "user",
            content: prompt,
        },
    ];
}


// ========================================
// Groq Call With Retry
// ========================================

async function createStream(messages, attempt = 1) {

    try {

        return await groq.chat.completions.create({
            model: MODEL,
            messages,
            stream: true,
            temperature: TEMPERATURE,
            max_tokens: MAX_TOKENS,
        });

    } catch (error) {

        const status =
            error?.status ||
            error?.response?.status ||
            0;

        // 429 (ضغط على الموديل) أو 5xx (مشكلة عندهم) أو مشكلة شبكة
        const retryable =
            status === 429 ||
            status >= 500 ||
            status === 0;

        if (retryable && attempt < GROQ_MAX_ATTEMPTS) {

            await sleep(GROQ_RETRY_DELAY_MS * attempt);

            return createStream(messages, attempt + 1);
        }

        throw error;
    }
}


async function streamAnswer(messages, onChunk) {

    const stream = await createStream(messages);

    let sentAny = false;

    for await (const chunk of stream) {

        const text = sanitize(chunk.choices?.[0]?.delta?.content);

        if (text) {
            sentAny = true;
            onChunk(text);
        }
    }

    return sentAny;
}


// ========================================
// Ask AI - Streaming
// ========================================

let activeStreams = 0;


async function askAI(question, onChunk, history = []) {

    if (activeStreams >= MAX_CONCURRENT_STREAMS) {

        const error = new Error("Too many concurrent requests");
        error.code = "BUSY";
        throw error;
    }

    activeStreams++;

    try {

        const cleanMessages = cleanHistory(history);

        // ====================================
        // 1. سؤال عادي عن الشخص نفسه
        // ====================================

        if (isConversationalQuestion(question)) {

            const sent = await streamAnswer(
                buildMessages(question, cleanMessages),
                onChunk
            );

            if (!sent) {
                onChunk(ERROR_MESSAGE);
            }

            return;
        }


        // ====================================
        // 2. سؤال متابعة قصير (زي "وكمان؟" أو "ليه؟")
        //    بنضيف سؤال المستخدم اللي قبله للبحث
        // ====================================

        let searchQuestion = question;

        const lastUserMessage = [...cleanMessages]
            .reverse()
            .find((message) => message.role === "user");

        if (lastUserMessage) {

            const contentWords = getContentWords(question);
            const words = question.trim().split(/\s+/).filter(Boolean);

            const normalizedQuestion = normalizeArabic(question);

            const isFollowUp =
                contentWords.length === 0 ||
                (
                    words.length <= 2 &&
                    FOLLOW_UP_MARKERS.some((marker) =>
                        normalizedQuestion.includes(normalizeArabic(marker))
                    )
                );

            if (isFollowUp) {
                searchQuestion = `${lastUserMessage.content} ${question}`;
            }
        }


        // ====================================
        // 3. البحث في ملفات المعرفة
        // ====================================

        const searchResult = await searchKnowledge(searchQuestion);


        // ====================================
        // 4. مفيش أي معلومة
        // ====================================

        if (!searchResult.found && !searchResult.partial) {

            onChunk(NO_INFO_MESSAGE);
            return;
        }


        // ====================================
        // 5. تجهيز السياق
        // ====================================

        const knowledgeContext = searchResult.results
            .map((result) => (
                `Category: ${result.category} Source: ${result.file}\n${result.content}`
            ))
            .join("\n--------------------\n");


        const prompt = `Knowledge Context:
${knowledgeContext}
--------------------
${searchResult.found ? "" : `${PARTIAL_NOTE}\n--------------------\n`}User Question:
${question}`;


        // ====================================
        // 6. الرد
        // ====================================

        const sent = await streamAnswer(
            buildMessages(prompt, cleanMessages),
            onChunk
        );

        if (!sent) {
            onChunk(ERROR_MESSAGE);
        }

    } catch (error) {

        if (error.code !== "BUSY") {
            console.log("====== AI SERVICE ERROR ======");
            console.error(error?.message || error);
            console.log("==============================");
        }

        throw error;

    } finally {

        activeStreams--;
    }
}


module.exports = {
    askAI,
    sanitize,
    NO_INFO_MESSAGE,
    BUSY_MESSAGE,
    ERROR_MESSAGE,
};
