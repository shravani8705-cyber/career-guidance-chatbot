/* ── State ─────────────────────────────────────────────────────────────── */
let conversationId = null;
let userId = localStorage.getItem('cc_user_id') || null;
let isLoading = false;

const WELCOME_CARDS = [
    { emoji: '📄', text: 'Resume tips that get callbacks' },
    { emoji: '🎯', text: 'Ace your next interview' },
    { emoji: '💰', text: 'Negotiate a higher salary' },
    { emoji: '🔄', text: 'Plan a career transition' },
    { emoji: '🛠️', text: 'Identify skills to learn' },
    { emoji: '🤝', text: 'Build your professional network' },
];

/* ── Init ──────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
    await startNewChat();
    loadSuggestions();
    loadStats();
    renderWelcomeCards();
});

async function startNewChat() {
    const res = await fetch('/api/conversation/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId })
    });
    const data = await res.json();
    conversationId = data.conversation_id;
    userId = data.user_id;
    localStorage.setItem('cc_user_id', userId);

    // Reset UI
    document.getElementById('messages').innerHTML = '';
    document.getElementById('welcomeScreen').style.display = 'flex';
    document.getElementById('nlpTags').innerHTML = '';
}

function renderWelcomeCards() {
    const container = document.getElementById('welcomeCards');
    container.innerHTML = WELCOME_CARDS.map(c => `
        <div class="welcome-card" onclick="quickSend('${c.text}')">
            <div class="card-emoji">${c.emoji}</div>
            <div class="card-text">${c.text}</div>
        </div>
    `).join('');
}

async function loadSuggestions() {
    try {
        const res = await fetch('/api/suggestions');
        const data = await res.json();
        const container = document.getElementById('suggestionChips');
        container.innerHTML = data.suggestions.slice(0, 5).map(s => `
            <button class="topic-chip" onclick="quickSend('${s.replace(/'/g, "\\'")}')">${s}</button>
        `).join('');
    } catch (e) { console.warn('Could not load suggestions'); }
}

async function loadStats() {
    try {
        const res = await fetch('/api/stats');
        const data = await res.json();
        document.getElementById('statConvs').textContent = data.conversations;
        document.getElementById('statMsgs').textContent = data.messages;
    } catch (e) {}
}

/* ── Messaging ─────────────────────────────────────────────────────────── */
function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
}

function autoResize(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';

    // Live NLP preview
    const text = el.value.trim();
    if (text.length > 3) showNlpPreview(text);
    else document.getElementById('nlpTags').innerHTML = '';
}

const KEYWORD_MAP = {
    resume: 'resume', cv: 'resume', vitae: 'resume',
    interview: 'interview', behavioral: 'interview', hiring: 'interview',
    salary: 'salary', pay: 'salary', negotiate: 'salary', compensation: 'salary',
    skill: 'skills', learn: 'skills', course: 'skills', certif: 'skills',
    switch: 'career change', pivot: 'career change', transition: 'career change',
    job: 'job search', apply: 'job search', position: 'job search',
    network: 'networking', linkedin: 'networking', mentor: 'networking',
    startup: 'entrepreneurship', freelance: 'entrepreneurship',
    degree: 'education', college: 'education', university: 'education',
    promot: 'workplace', manager: 'workplace', remote: 'workplace',
};

function showNlpPreview(text) {
    const lower = text.toLowerCase();
    const detected = new Set();
    for (const [kw, label] of Object.entries(KEYWORD_MAP)) {
        if (lower.includes(kw)) detected.add(label);
    }
    const container = document.getElementById('nlpTags');
    container.innerHTML = [...detected].map(tag =>
        `<span class="nlp-tag">🔍 ${tag}</span>`
    ).join('');
}

async function sendMessage() {
    const input = document.getElementById('messageInput');
    const message = input.value.trim();
    if (!message || isLoading) return;

    // Hide welcome, show messages
    document.getElementById('welcomeScreen').style.display = 'none';
    document.getElementById('nlpTags').innerHTML = '';

    // Append user message
    appendMessage('user', message);
    input.value = '';
    input.style.height = 'auto';

    // Typing indicator
    const typingId = showTyping();
    setLoading(true);

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, conversation_id: conversationId })
        });
        const data = await res.json();
        removeTyping(typingId);
        appendMessage('bot', data.response, data.nlp_features);
        loadStats();
    } catch (err) {
        removeTyping(typingId);
        appendMessage('bot', '⚠️ Connection error. Please check your server is running and try again.');
    }
    setLoading(false);
}

function quickSend(text) {
    document.getElementById('messageInput').value = text;
    sendMessage();
}

function setTopic(topic) {
    const messages = {
        resume: 'Can you help me improve my resume?',
        interview: 'How should I prepare for my upcoming interview?',
        salary: 'I want to negotiate a higher salary. Any tips?',
        skills: 'What skills should I focus on developing for my career?',
        career_change: 'I\'m thinking about changing careers. Where should I start?',
        networking: 'How can I build a stronger professional network?',
    };
    if (messages[topic]) quickSend(messages[topic]);
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    event.target.closest('.nav-item')?.classList.add('active');
}

/* ── DOM Helpers ───────────────────────────────────────────────────────── */
function appendMessage(role, content, nlpFeatures = null) {
    const container = document.getElementById('messages');
    const div = document.createElement('div');
    div.className = `message ${role}`;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const avatar = role === 'bot'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
        : '👤';

    let intentTagsHtml = '';
    if (nlpFeatures?.intents && nlpFeatures.intents[0] !== 'general') {
        intentTagsHtml = `<div class="intent-tags">
            ${nlpFeatures.intents.map(i => `<span class="intent-tag">${i.replace('_', ' ')}</span>`).join('')}
        </div>`;
    }

    div.innerHTML = `
        <div class="msg-avatar">${avatar}</div>
        <div class="msg-body">
            <div class="msg-bubble">${formatMessage(content)}</div>
            ${intentTagsHtml}
            <span class="msg-time">${time}</span>
        </div>
    `;

    container.appendChild(div);
    scrollToBottom();
}

function formatMessage(text) {
    // Convert markdown-like formatting to HTML
    return text
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code>$1</code>')
        .replace(/^### (.*$)/gm, '<h4 style="font-family:var(--font-display);margin:12px 0 6px;font-size:15px">$1</h4>')
        .replace(/^## (.*$)/gm, '<h3 style="font-family:var(--font-display);margin:14px 0 8px;font-size:16px">$1</h3>')
        .replace(/^• (.*$)/gm, '<li>$1</li>')
        .replace(/^\- (.*$)/gm, '<li>$1</li>')
        .replace(/^\d+\. (.*$)/gm, '<li>$1</li>')
        .replace(/(<li>.*<\/li>\n?)+/g, m => `<ul>${m}</ul>`)
        .replace(/\n\n/g, '</p><p>')
        .replace(/\n/g, '<br/>')
        .replace(/^(.+)$/, '<p>$1</p>');
}

let typingCounter = 0;
function showTyping() {
    const id = `typing-${++typingCounter}`;
    const container = document.getElementById('messages');
    const div = document.createElement('div');
    div.className = 'message bot typing-indicator';
    div.id = id;
    div.innerHTML = `
        <div class="msg-avatar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </div>
        <div class="msg-body">
            <div class="msg-bubble">
                <div class="dot"></div><div class="dot"></div><div class="dot"></div>
            </div>
        </div>
    `;
    container.appendChild(div);
    scrollToBottom();
    return id;
}

function removeTyping(id) {
    document.getElementById(id)?.remove();
}

function setLoading(state) {
    isLoading = state;
    document.getElementById('sendBtn').disabled = state;
}

function scrollToBottom() {
    const c = document.getElementById('chatContainer');
    c.scrollTop = c.scrollHeight;
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}
