from flask import Flask, request, jsonify, render_template, session
from flask_cors import CORS
import sqlite3
import uuid
import json
import re
import os
from datetime import datetime
import spacy
import nltk
from nltk.tokenize import word_tokenize
from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer
from groq import Groq

# Download required NLTK data
nltk.download('punkt', quiet=True)
nltk.download('punkt_tab', quiet=True)
nltk.download('stopwords', quiet=True)
nltk.download('wordnet', quiet=True)
nltk.download('averaged_perceptron_tagger', quiet=True)

app = Flask(__name__)
app.secret_key = os.urandom(24)
CORS(app)

# ── API KEY ──────────────────────────────────────────────────────────────────
GROQ_API_KEY = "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"
client = Groq(api_key=GROQ_API_KEY)

# ── NLP Setup ────────────────────────────────────────────────────────────────
try:
    nlp = spacy.load("en_core_web_sm")
except OSError:
    from spacy.cli import download
    download("en_core_web_sm")
    nlp = spacy.load("en_core_web_sm")

lemmatizer = WordNetLemmatizer()
stop_words = set(stopwords.words('english'))

# ── Database ─────────────────────────────────────────────────────────────────
DB_PATH = "career_chatbot.db"

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS conversations (
            id TEXT PRIMARY KEY,
            user_id TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            conversation_id TEXT,
            role TEXT,
            content TEXT,
            intent TEXT,
            entities TEXT,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (conversation_id) REFERENCES conversations(id)
        )
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS user_profiles (
            user_id TEXT PRIMARY KEY,
            name TEXT,
            interests TEXT,
            skills TEXT,
            experience_level TEXT,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# ── NLP Processing ────────────────────────────────────────────────────────────
CAREER_KEYWORDS = {
    'resume': ['resume', 'cv', 'curriculum', 'vitae'],
    'interview': ['interview', 'behavioral', 'technical', 'panel', 'hiring'],
    'salary': ['salary', 'pay', 'compensation', 'negotiate', 'raise', 'income'],
    'skills': ['skill', 'learn', 'course', 'certification', 'training', 'upskill'],
    'career_change': ['switch', 'change', 'transition', 'pivot', 'new career', 'different field'],
    'job_search': ['job', 'search', 'apply', 'application', 'position', 'opportunity', 'openings'],
    'networking': ['network', 'linkedin', 'connection', 'referral', 'mentor'],
    'education': ['degree', 'college', 'university', 'bootcamp', 'mba', 'masters'],
    'entrepreneurship': ['startup', 'business', 'entrepreneur', 'freelance', 'self-employed'],
    'workplace': ['manager', 'colleague', 'office', 'remote', 'work-life', 'promotion'],
}

def extract_nlp_features(text):
    doc = nlp(text.lower())
    tokens = word_tokenize(text.lower())
    filtered = [lemmatizer.lemmatize(t) for t in tokens if t not in stop_words and t.isalpha()]
    detected_intents = []
    for intent, keywords in CAREER_KEYWORDS.items():
        for kw in keywords:
            if kw in text.lower():
                detected_intents.append(intent)
                break
    entities = []
    for ent in doc.ents:
        if ent.label_ in ['ORG', 'GPE', 'PERSON', 'PRODUCT', 'DATE', 'MONEY']:
            entities.append({'text': ent.text, 'label': ent.label_})
    noun_phrases = [chunk.text for chunk in doc.noun_chunks if len(chunk.text.split()) <= 4]
    return {
        'intents': detected_intents or ['general'],
        'entities': entities,
        'noun_phrases': noun_phrases[:5],
        'keywords': filtered[:10]
    }

# ── Groq AI Integration ───────────────────────────────────────────────────────
SYSTEM_PROMPT = """You are CareerCompass, an expert AI career guidance counselor with 20+ years of combined experience across HR, recruitment, career coaching, and professional development.

Your expertise spans:
- Resume writing and optimization (ATS-friendly formats)
- Interview preparation (behavioral, technical, case studies)
- Salary negotiation strategies
- Career transitions and pivots
- Job search strategies and LinkedIn optimization
- Skills gap analysis and learning pathways
- Networking and personal branding
- Workplace challenges and professional growth
- Industry insights across tech, finance, healthcare, education, and more
- Entrepreneurship and freelancing guidance

Your communication style:
- Warm, encouraging, and professional
- Give concrete, actionable advice (not generic platitudes)
- Use bullet points for lists but maintain conversational tone
- Ask clarifying questions when needed
- Celebrate user wins and milestones
- Be honest about challenges while remaining optimistic
- Tailor advice to the user's experience level and context

Always provide specific, practical next steps the user can take immediately."""

def get_conversation_history(conversation_id):
    db = get_db()
    messages = db.execute(
        'SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY timestamp',
        (conversation_id,)
    ).fetchall()
    db.close()
    return [{'role': m['role'], 'content': m['content']} for m in messages]

def chat_with_groq(user_message, conversation_id, nlp_features):
    history = get_conversation_history(conversation_id)
    intent_context = f"\n[Detected intents: {', '.join(nlp_features['intents'])}]" if nlp_features['intents'] != ['general'] else ""
    messages = [{"role": "system", "content": SYSTEM_PROMPT}] + history + [{"role": "user", "content": user_message + intent_context}]
    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=messages,
        max_tokens=1024,
        temperature=0.7
    )
    return response.choices[0].message.content

# ── Routes ────────────────────────────────────────────────────────────────────
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/conversation/new', methods=['POST'])
def new_conversation():
    conv_id = str(uuid.uuid4())
    user_id = request.json.get('user_id', str(uuid.uuid4()))
    db = get_db()
    db.execute('INSERT INTO conversations (id, user_id) VALUES (?, ?)', (conv_id, user_id))
    db.commit()
    db.close()
    return jsonify({'conversation_id': conv_id, 'user_id': user_id})

@app.route('/api/chat', methods=['POST'])
def chat():
    data = request.json
    user_message = data.get('message', '').strip()
    conversation_id = data.get('conversation_id')
    if not user_message or not conversation_id:
        return jsonify({'error': 'Missing message or conversation_id'}), 400
    nlp_features = extract_nlp_features(user_message)
    db = get_db()
    db.execute(
        'INSERT INTO messages (conversation_id, role, content, intent, entities) VALUES (?, ?, ?, ?, ?)',
        (conversation_id, 'user', user_message,
         json.dumps(nlp_features['intents']),
         json.dumps(nlp_features['entities']))
    )
    db.commit()
    try:
        bot_response = chat_with_groq(user_message, conversation_id, nlp_features)
    except Exception as e:
        bot_response = f"I'm having trouble connecting right now. Please try again shortly. (Error: {str(e)[:100]})"
    db.execute(
        'INSERT INTO messages (conversation_id, role, content, intent) VALUES (?, ?, ?, ?)',
        (conversation_id, 'assistant', bot_response, 'response')
    )
    db.commit()
    db.close()
    return jsonify({
        'response': bot_response,
        'nlp_features': nlp_features,
        'timestamp': datetime.now().isoformat()
    })

@app.route('/api/history/<conversation_id>', methods=['GET'])
def get_history(conversation_id):
    history = get_conversation_history(conversation_id)
    return jsonify({'messages': history})

@app.route('/api/suggestions', methods=['GET'])
def get_suggestions():
    suggestions = [
        "How do I write a standout resume?",
        "Tips for salary negotiation",
        "How to prepare for a technical interview?",
        "I want to switch careers — where do I start?",
        "How to build a professional network?",
        "What skills should I learn for data science?",
        "How to handle a difficult manager?",
        "Should I pursue an MBA?",
        "Tips for working remotely effectively",
        "How to ask for a promotion?",
    ]
    return jsonify({'suggestions': suggestions})

@app.route('/api/stats', methods=['GET'])
def get_stats():
    db = get_db()
    total_convs = db.execute('SELECT COUNT(*) as c FROM conversations').fetchone()['c']
    total_msgs = db.execute("SELECT COUNT(*) as c FROM messages WHERE role='user'").fetchone()['c']
    db.close()
    return jsonify({'conversations': total_convs, 'messages': total_msgs})

if __name__ == '__main__':
    init_db()
    print("🚀 CareerCompass is running at http://localhost:5000")
    app.run(debug=True, port=5000)
