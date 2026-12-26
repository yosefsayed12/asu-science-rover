const aiChatBtn = document.getElementById("aiChatBtn");
const aiChatBox = document.getElementById("aiChatBox");
const aiCloseBtn = document.getElementById("aiCloseBtn");

const aiForm = document.getElementById("aiForm");
const aiInput = document.getElementById("aiInput");
const aiMessages = document.getElementById("aiMessages");
const aiSendBtn = document.getElementById("aiSendBtn");

// ========================================
// Settings
// ========================================

const AI_API_URL = "https://asu-science-rover-3o4z.vercel.app/api/ai/ask";

// آخر 6 رسائل بنبعتها مع السؤال عشان الشات يفتكر المحادثة
const MAX_HISTORY_MESSAGES = 6;

let anonymousUserId = localStorage.getItem("anonymousUserId");

if (!anonymousUserId) {
    anonymousUserId = crypto.randomUUID();

    localStorage.setItem(
        "anonymousUserId",
        anonymousUserId
    );
}

// تاريخ المحادثة (بيتبعت مع كل سؤال)
const chatHistory = [];

let isStreaming = false;


// ========================================
// Markdown بسيط
// (بنعمل escape الأول، وبعدين نحوّل ** و - و ` لعناصر HTML)
// ========================================

function escapeHtml(text) {

    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function renderInline(text) {

    return text
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/__(.+?)__/g, "<strong>$1</strong>")
        .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderMarkdown(raw) {

    // شيل حروف التطويل (ـ) اللي بتطلع شكلها بايظ
    const text = String(raw || "").replace(/\u0640/g, "");

    const lines = escapeHtml(text).split(/\r?\n/);

    const html = [];

    let listType = null;
    let paragraph = [];

    function flushParagraph() {
        if (paragraph.length) {
            html.push(
                `<p>${paragraph.map(renderInline).join("<br>")}</p>`
            );
            paragraph = [];
        }
    }

    function closeList() {
        if (listType) {
            html.push(`</${listType}>`);
            listType = null;
        }
    }

    for (const line of lines) {

        const trimmed = line.trim();

        if (!trimmed) {
            flushParagraph();
            closeList();
            continue;
        }

        const bullet = trimmed.match(/^[-*•]\s+(.*)$/);

        if (bullet) {
            flushParagraph();

            if (listType !== "ul") {
                closeList();
                html.push("<ul>");
                listType = "ul";
            }

            html.push(`<li>${renderInline(bullet[1])}</li>`);
            continue;
        }

        const ordered = trimmed.match(/^\d+[.)]\s+(.*)$/);

        if (ordered) {
            flushParagraph();

            if (listType !== "ol") {
                closeList();
                html.push("<ol>");
                listType = "ol";
            }

            html.push(`<li>${renderInline(ordered[1])}</li>`);
            continue;
        }

        const heading = trimmed.match(/^#{1,6}\s+(.*)$/);

        if (heading) {
            flushParagraph();
            closeList();
            html.push(
                `<div class="md-heading">${renderInline(heading[1])}</div>`
            );
            continue;
        }

        closeList();
        paragraph.push(trimmed);
    }

    flushParagraph();
    closeList();

    return html.join("");
}


// ========================================
// UI Helpers
// ========================================

if (aiChatBtn && aiChatBox) {

    aiChatBtn.addEventListener("click", () => {

        aiChatBox.classList.add("active");

        if (aiInput) {
            aiInput.focus();
        }
    });
}

if (aiCloseBtn && aiChatBox) {

    aiCloseBtn.addEventListener("click", () => {

        aiChatBox.classList.remove("active");
    });
}


function addMessage(message, type) {

    const messageContainer =
        document.createElement("div");

    messageContainer.classList.add(
        "ai-message",
        type
    );

    const icon =
        document.createElement("span");

    icon.classList.add("message-icon");

    icon.textContent =
        type === "bot" ? "🤖" : "👤";

    const bubble =
        document.createElement("div");

    bubble.classList.add("message-bubble");

    // رسائل البوت بتتعرض كـHTML بسيط، رسائل المستخدم كنص عادي
    if (type === "bot") {
        bubble.innerHTML = renderMarkdown(message);
    } else {
        bubble.textContent = message;
    }

    messageContainer.appendChild(icon);
    messageContainer.appendChild(bubble);

    aiMessages.appendChild(messageContainer);

    aiMessages.scrollTop =
        aiMessages.scrollHeight;

    // مهم جدًا للـ Streaming
    return bubble;
}


function updateBotMessage(bubble, text) {

    bubble.innerHTML = renderMarkdown(text);

    aiMessages.scrollTop =
        aiMessages.scrollHeight;
}


function showTyping() {

    const typingMessage =
        document.createElement("div");

    typingMessage.classList.add(
        "ai-message",
        "bot"
    );

    typingMessage.id = "typingMessage";


    typingMessage.innerHTML = ` 
        <span class="message-icon"><i class="fa-solid fa-robot" style="color: rgb(86, 84, 87)"></i></span>

        <div class="message-bubble">
            <div class="typing">
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>`;


    aiMessages.appendChild(typingMessage);

    aiMessages.scrollTop =
        aiMessages.scrollHeight;
}

function removeTyping() {

    const typingMessage =
        document.getElementById("typingMessage");

    if (typingMessage) {
        typingMessage.remove();
    }
}


function setStreaming(value) {

    isStreaming = value;

    if (aiInput) {
        aiInput.disabled = value;
    }

    if (aiSendBtn) {
        aiSendBtn.disabled = value;
    }
}


// ========================================
// Send Question
// ========================================

aiForm.addEventListener("submit", async (event) => {

    event.preventDefault();

    if (isStreaming) {
        return;
    }

    const message = aiInput.value.trim();

    if (!message) {
        return;
    }

    addMessage(message, "user");
    aiInput.value = "";

    showTyping();
    setStreaming(true);

    try {

        const response = await fetch(
            AI_API_URL,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "x-anonymous-user-id": anonymousUserId
                },

                body: JSON.stringify({
                    question: message,
                    history: chatHistory.slice(-MAX_HISTORY_MESSAGES)
                })
            }
        );


        // ================================
        // Error Response
        // ================================

        if (!response.ok) {

            let errorMessage = "حصل خطأ، حاول تاني.";

            try {
                const data = await response.json();
                errorMessage = data.message || errorMessage;
            } catch (error) {
                // الرد مش JSON، بنسيب الرسالة الافتراضية
            }

            removeTyping();

            addMessage(errorMessage, "bot");

            return;
        }


        // ================================
        // Start Reading Stream
        // ================================

        const reader =
            response.body.getReader();

        const decoder =
            new TextDecoder("utf-8");

        let aiMessage = "";
        let aiMessageElement = null;


        while (true) {

            const { value, done } =
                await reader.read();

            if (done) {
                break;
            }

            const chunk =
                decoder.decode(value, {
                    stream: true
                });

            aiMessage += chunk;


            // ============================
            // First Chunk
            // ============================

            if (!aiMessageElement) {

                removeTyping();

                aiMessageElement =
                    addMessage("", "bot");
            }


            // ============================
            // Update AI Message
            // ============================

            updateBotMessage(aiMessageElement, aiMessage);
        }


        // Finish decoding
        aiMessage += decoder.decode();


        if (aiMessageElement) {
            updateBotMessage(aiMessageElement, aiMessage);
        }


        // ================================
        // Save To History
        // ================================

        if (aiMessage.trim()) {

            chatHistory.push(
                { role: "user", content: message },
                { role: "assistant", content: aiMessage.trim() }
            );

            if (chatHistory.length > MAX_HISTORY_MESSAGES * 2) {
                chatHistory.splice(
                    0,
                    chatHistory.length - (MAX_HISTORY_MESSAGES * 2)
                );
            }
        }

    } catch (error) {

        console.error(
            "AI Request Error:",
            error
        );

        removeTyping();

        addMessage(
            "حصل خطأ في الاتصال بالسيرفر، حاول تاني.",
            "bot"
        );

    } finally {

        removeTyping();
        setStreaming(false);

        aiInput.focus();
    }

});


// ================================================
// فقاعة الترحيب
// ================================================

const bubbleCloseBtn = document.querySelector("#closeBtn");
const welcomeBubble = document.querySelector(".bubble");

if (bubbleCloseBtn && welcomeBubble) {

    bubbleCloseBtn.addEventListener("click", () => {
        welcomeBubble.style.display = "none";
    });
}
