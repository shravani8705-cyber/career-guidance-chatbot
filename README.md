# 🧭 CareerCompass — AI Career Guidance Chatbot

A full-stack career guidance chatbot using Python (Flask), NLP (NLTK + spaCy), and Claude AI.

## 🗂 Project Structure

```
career_chatbot/
├── app.py                  # Flask backend + NLP + Claude API
├── requirements.txt        # Python dependencies
├── career_chatbot.db       # SQLite database (auto-created)
├── templates/
│   └── index.html          # Main HTML page
└── static/
    ├── style.css           # Dark editorial UI styles
    └── script.js           # Frontend logic & API calls
```

## ⚙️ Setup Instructions

### 1. Create a virtual environment
```bash
python -m venv venv
source venv/bin/activate        # macOS/Linux
venv\Scripts\activate           # Windows
```

### 2. Install dependencies
```bash
pip install -r requirements.txt
python -m spacy download en_core_web_sm
```

### 3. Add your API key
Open `app.py` and replace on line ~20:
```python
ANTHROPIC_API_KEY = "YOUR_ANTHROPIC_API_KEY_HERE"
```
Get your key at: https://console.anthropic.com/

### 4. Run the server
```bash
python app.py
```

### 5. Open in browser
Visit: http://localhost:5000

---

## 🛠 Tech Stack

| Layer       | Technology                     |
|-------------|-------------------------------|
| Backend     | Python 3.10+, Flask           |
| AI          | Claude (Anthropic API)        |
| NLP         | NLTK, spaCy (en_core_web_sm) |
| Database    | SQLite (via sqlite3)          |
| Frontend    | HTML5, CSS3, Vanilla JS       |
| Browsers    | Chrome, Firefox, Edge, Safari |

## 🔌 API Endpoints

| Method | Route                          | Description                   |
|--------|-------------------------------|-------------------------------|
| GET    | `/`                           | Serve the chat UI             |
| POST   | `/api/conversation/new`       | Start a new conversation      |
| POST   | `/api/chat`                   | Send a message, get response  |
| GET    | `/api/history/<conv_id>`      | Fetch message history         |
| GET    | `/api/suggestions`            | Get starter questions         |
| GET    | `/api/stats`                  | Usage statistics              |

## 🧠 NLP Features

- **Intent detection** — Identifies topics like resume, interview, salary, skills, career change, networking
- **Entity extraction** — Finds organizations, locations, job titles using spaCy NER
- **Keyword lemmatization** — NLTK WordNet lemmatizer for normalized keyword matching
- **Noun phrase chunking** — Extracts meaningful phrases from user input
- **Live NLP preview** — Tags appear in the input area as you type

## 💾 Database Schema

- `conversations` — Session tracking per user
- `messages` — Full chat history with intent + entity metadata
- `user_profiles` — (Optional) Save user interests and skills

## 🔄 To use MySQL instead of SQLite

Replace the SQLite connection in `app.py`:
```python
import mysql.connector
conn = mysql.connector.connect(
    host="localhost", user="root",
    password="yourpassword", database="career_chatbot"
)
```

## 📦 Optional: Use Django instead of Flask

The frontend (HTML/CSS/JS) is framework-agnostic.
Move `templates/` and `static/` into a Django app and recreate the API views using Django REST Framework.
