const { loadKnowledge } = require("./knowledgeService");

// ========================================
// Settings
// ========================================

// أقل درجة نقبلها كإجابة كاملة
const MIN_SCORE = 0.3;

// أقل درجة نقبلها كمعلومة جزئية (نبعتها للموديل وهو يوضح الناقص)
const NEAR_MISS_SCORE = 0.12;

const MAX_RESULTS = 4;

// أقل طول لجذع الكلمة عشان نقبل تطابق بالبداية
const MIN_PREFIX_MATCH = 3;

// وزن الكلمة اللي جاية من المترادفات (أقل من كلمة المستخدم نفسها)
const SYNONYM_WEIGHT = 0.35;

// أقل وزن للمصطلحات المطابقة عشان نعتبر الإجابة موثوقة
// (بيمنع إن كلمة عامة زي "عشيرة" لوحدها تعتبر إجابة)
const MIN_MATCH_IDF = 1;


// ========================================
// Stop Words
// (كلمات السؤال والوصل، مش محتوى، فمش بتحسب في الدرجة)
// ========================================

const STOPWORDS = new Set([
    // أدوات سؤال
    "مين", "فين", "امتي", "ازاي", "ايه", "اي", "هل", "كام", "كم", "ليه",
    "لماذا", "ليش", "متي", "انهي", "اني", "كام", "ايهما",
    // ضمائر وأسماء إشارة
    "انا", "انت", "انتي", "انتم", "انتو", "احنا", "هو", "هي", "هم", "هن",
    "ده", "دي", "دا", "ديه", "كده", "اللي", "الي", "الذي", "التي", "اللذين",
    // حروف جر ووصل
    "عن", "من", "في", "علي", "علي", "الي", "مع", "بين", "بعد", "قبل",
    "عشان", "علشان", "بس", "كمان", "برضو", "ايضا", "ثم", "او", "و",
    // أفعال طلب
    "قولي", "قول", "قوللي", "اذكر", "اذكرلي", "اشرح", "اشرحلي", "وضح",
    "وضحلي", "عايز", "عايزه", "محتاج", "اعرف", "اعرفني", "عرفني",
    "ممكن", "ياريت", "لو", "سمحت", "منفضلك", "برجاء", "مش", "لا", "نعم",
    // كلمات عامة
    "معلومات", "معلومه", "تفاصيل", "حاجه", "شيء", "حول", "بخصوص", "خصوص",
    "دلوقتي", "حاليا", "الان", "النهارده", "اليوم", "امبارح", "بكره",
    "عندكم", "عندك", "عندنا", "موجود", "موجوده", "فيه", "فيها", "بتاع",
    "ظبط", "بالظبط", "مر", "تقريبا", "بقي", "طب", "طيب", "خلاص",
    "اكتبلي", "اكتب", "كتبلي", "قوليلي", "وريني", "عايزني", "تقدر", "ينفع",
    "بتاعت", "بتاعك", "يعني", "ازيك", "اخبارك", "اهلا", "مرحبا", "شكرا",
    "السلام", "عليكم", "ورحمة", "الله", "وبركاته",
    // إنجليزي
    "the", "a", "an", "is", "are", "what", "where", "when", "how", "who",
    "about", "of", "to", "in", "on", "and", "or", "tell", "me", "please",
    "can", "you", "i", "do", "does",
]);


// ========================================
// Synonyms
// (بتتطبع بعد التطبيع والتجذيع)
// ========================================

const SYNONYMS = {
    "انضم": ["انضمام", "التقديم", "تسجيل", "اشترك", "اشتراك", "التحاق", "انتساب"],
    "عشير": ["جواله", "عشاير"],
    "لجن": ["لجان", "لجنه", "committee"],
    "نشاط": ["انشطه", "نشاطات", "فعاليات", "انشط"],
    "فعاليه": ["فعاليات", "حدث", "احداث", "ايفنت", "مسابقه", "مسابقات"],
    "مسابقه": ["مسابقات", "مسابق", "competition", "فعاليه"],
    "قسم": ["اقسام", "برنامج", "برامج", "شعبه", "تخصص"],
    "تاسس": ["تاسيس", "تاسست", "انشا", "انشات", "بدايه", "تاريخ"],
    "هيكل": ["تنظيم", "تنظيمي", "تنظيميه", "هياكل", "اداري"],
    "مكان": ["موقع", "مقر", "عنوان", "لوكيشن"],
    "قائد": ["قاده", "رئيس", "ليدر", "قياده", "قايد"],
    "تواصل": ["ايميل", "بريد", "تليفون", "رقم", "واتساب", "فيسبوك", "ماسنجر"],
    "دراسه": ["ساعات", "مقررات", "مواد", "منهج", "مناهج"],
    "تقدير": ["تقديرات", "درجات", "نقاط", "gpa", "معدل", "cgpa"],
    "تربيه": ["عسكريه", "تجنيد", "جيش"],
    "موقع": ["سايت", "صفحه", "لينك", "رابط"],
    "صور": ["تصوير", "صوره", "ميديا", "جالبوم", "gallery", "كاميرا"],
};


// ========================================
// Normalize Arabic Text
// ========================================

function normalizeArabic(text) {

    return String(text || "")
        .toLowerCase()

        // تشكيل + تطويل + علامات مد
        .replace(/[\u064B-\u0652\u0670\u0640]/g, "")

        // توحيد الحروف
        .replace(/[أإآٱ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/ئ/g, "ي")
        .replace(/ؤ/g, "و")
        .replace(/ة/g, "ه")

        // شيل الرموز
        .replace(/[^\u0621-\u064Aa-z0-9\s]/g, " ")

        .replace(/\s+/g, " ")
        .trim();
}


// ========================================
// Light Arabic Stemmer
// (بيشيل "ال" و "و/ب/ل" من الأول و "ها/ات/ين" من الآخر)
// ========================================

const ARTICLE_PREFIXES = ["وال", "بال", "كال", "فال", "لل", "ال"];
const SUFFIXES = ["هما", "ها", "هم", "هن", "كم", "كن", "نا", "ات", "ون", "ين", "ان", "ه", "ك", "ي", "ت", "ا"];

function stem(word) {

    let result = word;

    // 1) أداة التعريف وحروف الجر المدمجة (وال/بال/كال/فال/لل/ال)
    if (result.length > 4) {
        for (const prefix of ARTICLE_PREFIXES) {
            if (result.startsWith(prefix) && result.length - prefix.length >= 3) {
                result = result.slice(prefix.length);
                break;
            }
        }
    }

    // 2) همزة الوصل في الأفعال (اتواصل / انضم / اشترك)
    //    بتتشال بعد أداة التعريف عشان "الانضمام" و "انضم" يوصلوا لنفس الجذر
    if (result.length >= 4 && result.startsWith("ا") && result.length - 1 >= 3) {
        result = result.slice(1);
    }

    // 3) لواحق الملكية والجمع
    if (result.length > 3) {
        for (const suffix of SUFFIXES) {
            if (result.endsWith(suffix) && result.length - suffix.length >= 3) {
                result = result.slice(0, result.length - suffix.length);
                break;
            }
        }
    }

    return result;
}


function tokenize(text) {
    return normalizeArabic(text)
        .split(" ")
        .filter(Boolean);
}


// ========================================
// Build Query Terms (weighted)
// ========================================

function buildQueryTerms(contentWords) {

    // المصطلح -> وزنه (1 لكلمة المستخدم، 0.5 للمترادفات)
    const terms = new Map();

    const baseStems = contentWords.map((word) => stem(word));

    for (const baseStem of baseStems) {
        if (!terms.has(baseStem)) {
            terms.set(baseStem, 1);
        }
    }

    for (const baseStem of baseStems) {

        for (const [key, values] of Object.entries(SYNONYMS)) {

            const keyStem = stem(normalizeArabic(key));
            const valueStems = values.map((value) => stem(normalizeArabic(value)));

            if (baseStem === keyStem || valueStems.includes(baseStem)) {

                if (!terms.has(keyStem)) {
                    terms.set(keyStem, SYNONYM_WEIGHT);
                }

                for (const valueStem of valueStems) {
                    if (!terms.has(valueStem)) {
                        terms.set(valueStem, SYNONYM_WEIGHT);
                    }
                }
            }
        }
    }

    return terms;
}


// ========================================
// Index
// ========================================

function buildIndex(chunks) {

    return chunks.map((chunk) => {

        const normalized = normalizeArabic(chunk.content);

        return {
            ...chunk,
            normalized,
            terms: new Set(normalized.split(" ").filter(Boolean).map(stem)),
        };
    });
}


const indexCache = new WeakMap();

function getIndex(chunks) {

    let index = indexCache.get(chunks);

    if (!index) {
        index = buildIndex(chunks);
        indexCache.set(chunks, index);
    }

    return index;
}


// ========================================
// Term Matching
// ========================================

function matchesTerm(term, contentTerms) {

    if (contentTerms.has(term)) {
        return true;
    }

    for (const contentTerm of contentTerms) {

        const shortest = Math.min(contentTerm.length, term.length);

        if (shortest < MIN_PREFIX_MATCH) continue;

        if (
            contentTerm.startsWith(term) ||
            term.startsWith(contentTerm)
        ) {
            return true;
        }
    }

    return false;
}


// ========================================
// Phrase Score
// ========================================

function phraseScore(phraseQuery, normalizedContent) {

    if (!phraseQuery) {
        return 0;
    }

    if (normalizedContent.includes(phraseQuery)) {
        return 1;
    }

    const words = phraseQuery.split(" ").filter(Boolean);

    if (words.length < 2) {
        return 0;
    }

    let hits = 0;

    for (let i = 0; i < words.length - 1; i++) {
        if (normalizedContent.includes(`${words[i]} ${words[i + 1]}`)) {
            hits++;
        }
    }

    return hits / (words.length - 1);
}


// ========================================
// Score One Chunk
// ========================================

function scoreChunk(phraseQuery, queryTerms, idfMap, chunk) {

    let matchedWeight = 0;
    let totalWeight = 0;
    let matchedIdf = 0;
    let matchedCount = 0;

    let baseTerms = 0;
    let matchedBaseTerms = 0;

    const matchedTerms = [];

    for (const [term, weight] of queryTerms) {

        const idf = idfMap.get(term) || 0;

        // كلمة مش موجودة في أي ملف: مش بتتحسب لا في البسط ولا في المقام
        if (idf <= 0) continue;

        const weighted = weight * idf;
        totalWeight += weighted;

        const isBaseTerm = weight >= 1;

        if (isBaseTerm) {
            baseTerms++;
        }

        if (matchesTerm(term, chunk.terms)) {
            matchedWeight += weighted;
            matchedIdf += idf;
            matchedCount++;
            matchedTerms.push(term);

            if (isBaseTerm) {
                matchedBaseTerms++;
            }
        }
    }

    if (!totalWeight || !matchedCount) {
        return {
            score: 0,
            matchedCount: 0,
            matchedIdf: 0,
            matchedTerms: [],
        };
    }

    const coverage = matchedWeight / totalWeight;
    const phrase = phraseScore(phraseQuery, chunk.normalized);

    let score = (coverage * 0.8) + (phrase * 0.2);

    // لو كل كلمات المستخدم نفسها اتطابقت، دي إشارة قوية
    if (baseTerms >= 1 && matchedBaseTerms === baseTerms) {
        score += 0.1;
    }

    return {
        score: Math.min(1, score),
        matchedCount,
        matchedIdf,
        matchedTerms,
    };
}


// ========================================
// Content Words (كلمات السؤال من غير أدوات السؤال)
// ========================================

function getContentWords(question) {

    const normalizedQuery = normalizeArabic(question);

    return [...new Set(
        normalizedQuery
            .split(" ")
            .filter((word) => {

                if (!word) return false;

                // "وكمان" -> "كمان" عشان تتعرف إنها كلمة وصل
                const bareWord = word.replace(/^و/, "");

                return !(
                    STOPWORDS.has(word) ||
                    STOPWORDS.has(bareWord) ||
                    STOPWORDS.has(stem(word)) ||
                    STOPWORDS.has(stem(bareWord))
                );
            })
    )];
}


// ========================================
// Main Search
// ========================================

async function searchKnowledge(question) {

    const normalizedQuery = normalizeArabic(question);

    if (!normalizedQuery) {
        return {
            found: false,
            partial: false,
            results: [],
            searchType: null,
        };
    }

    // كلمات السؤال بدون أدوات السؤال والوصل
    const contentWords = getContentWords(question);

    if (!contentWords.length) {
        return {
            found: false,
            partial: false,
            emptyQuery: true,
            results: [],
            searchType: null,
        };
    }

    const queryTerms = buildQueryTerms(contentWords);

    // بنستخدم كلمات المستخدم نفسها (بدون أدوات السؤال) في حساب تطابق الجملة
    const phraseQuery = contentWords.join(" ");

    const chunks = await loadKnowledge();
    const index = getIndex(chunks);

    // ====================================
    // IDF: الكلمة النادرة وزنها أعلى
    // ====================================

    const totalChunks = index.length || 1;
    const idfMap = new Map();

    for (const term of queryTerms.keys()) {

        let documentFrequency = 0;

        for (const chunk of index) {
            if (matchesTerm(term, chunk.terms)) {
                documentFrequency++;
            }
        }

        idfMap.set(
            term,
            Math.log(1 + (totalChunks / (1 + documentFrequency)))
        );
    }

    // ====================================
    // Score Every Chunk
    // ====================================

    const scored = index
        .map((chunk) => {

            const { score, matchedCount, matchedIdf, matchedTerms } =
                scoreChunk(phraseQuery, queryTerms, idfMap, chunk);

            return {
                category: chunk.category,
                file: chunk.file,
                content: chunk.content,
                score: Number(score.toFixed(3)),
                matchedCount,
                matchedIdf: Number(matchedIdf.toFixed(3)),
                matchedTerms,
            };
        })
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_RESULTS);

    const best = scored[0];

    if (best && best.score >= MIN_SCORE && best.matchedIdf >= MIN_MATCH_IDF) {
        return {
            found: true,
            partial: false,
            results: scored,
            searchType: "strong",
        };
    }

    if (best && (best.score >= NEAR_MISS_SCORE || best.matchedIdf >= MIN_MATCH_IDF)) {
        return {
            found: false,
            partial: true,
            results: scored,
            searchType: "partial",
        };
    }

    return {
        found: false,
        partial: false,
        results: [],
        searchType: null,
    };
}


module.exports = {
    searchKnowledge,
    getContentWords,
    normalizeArabic,
    stem,
    STOPWORDS,
};
