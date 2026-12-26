const { askAI, BUSY_MESSAGE, ERROR_MESSAGE } = require("../services/aiService");

// ========================================
// Settings
// ========================================

const MAX_QUESTION_CHARS = 500;


// ========================================
// Ask AI (Streaming)
// ========================================

async function ask(req, res) {

    let sentAny = false;

    try {

        const { question, history } = req.body || {};


        // ================================
        // Validate Question
        // ================================

        if (
            !question ||
            typeof question !== "string" ||
            !question.trim()
        ) {

            return res.status(400).json({
                success: false,
                message: "من فضلك اكتب سؤالك.",
            });
        }

        const trimmedQuestion = question.trim();

        if (trimmedQuestion.length > MAX_QUESTION_CHARS) {

            return res.status(400).json({
                success: false,
                message: `سؤالك طويل شوية. اختصره في ${MAX_QUESTION_CHARS} حرف وجرب تاني.`,
            });
        }


        // ================================
        // Streaming Headers
        // ================================

        res.setHeader(
            "Content-Type",
            "text/plain; charset=utf-8"
        );

        res.setHeader(
            "Cache-Control",
            "no-cache, no-transform"
        );

        // مهم على Vercel عشان الرد يتبعت جزء جزء مش مرة واحدة
        res.setHeader(
            "X-Accel-Buffering",
            "no"
        );


        // ================================
        // Ask AI Service
        // ================================

        await askAI(
            trimmedQuestion,
            (chunk) => {
                sentAny = true;
                res.write(chunk);
            },
            history
        );


        // ================================
        // End Response
        // ================================

        res.end();

    } catch (error) {

        console.error(
            "AI Controller Error:",
            error?.message || error
        );


        // ================================
        // Server Busy
        // ================================

        if (error.code === "BUSY") {

            if (!res.headersSent) {
                return res.status(429).json({
                    success: false,
                    message: BUSY_MESSAGE,
                });
            }

            return res.end();
        }


        // ================================
        // Error Before Streaming
        // ================================

        if (!res.headersSent) {

            return res.status(503).json({
                success: false,
                message: "الخدمة مش متاحة دلوقتي. جرب تاني بعد لحظة.",
            });
        }


        // ================================
        // Error In The Middle
        // ================================

        if (!sentAny) {
            res.write(ERROR_MESSAGE);
        } else {
            res.write(`\n\n${ERROR_MESSAGE}`);
        }

        res.end();
    }
}


module.exports = {
    ask,
};
