import logging
import os
import re
import numpy as np
import faiss
from email.utils import formataddr

from django.core.mail import EmailMessage
from django.db import DatabaseError
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from django.conf import settings
from pypdf import PdfReader
from dotenv import load_dotenv
from sklearn.feature_extraction.text import TfidfVectorizer
import json
from .models import ContactSubmission
from .serializers import ContactSerializer
from .throttling import ChatThrottle, ContactThrottle

load_dotenv()

logger = logging.getLogger(__name__)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
RESUME_PATH = os.path.join(os.path.dirname(__file__), "static/Shubham_AI.pdf")

# Small chunks with overlap. The corpus is tiny (a resume plus ~25 short project
# blurbs), so a 350-word chunk covered half the resume and drowned out the
# project that actually answered the question.
CHUNK_SIZE = 120
CHUNK_OVERLAP = 30
TOP_K = 4

# Relevance gate, tuned against the TF-IDF space below - not universal values.
# A flat cosine floor does not work here: scores are spread thin across a
# bigram vocabulary, so "tell me about the pneumonia project" peaks near 0.2
# while a perfectly answerable "what is his tech stack?" peaks near 0.06. So
# gate on the *best* match, then keep the rest only if they are in its league.
# Everything below is incidental word overlap, and feeding that to the model is
# how the answers started inventing things.
MIN_BEST_SCORE = 0.04
RELATIVE_FLOOR = 0.35

# Enough turns for "what about that one?" to resolve, short enough that the
# history cannot crowd out the retrieved context.
MAX_HISTORY_TURNS = 4

# Contact questions are answered by policy, not by retrieval. They used to fall
# through to the model, which meant the reply depended on whichever chunks came
# back - and the resume chunks contain the real address. Match them up front and
# answer with a fixed line instead.
#
# Every alternative has to be about reaching Shubham. Bare "cv" caught computer
# vision questions, and bare "mobile", "phone" or "email" caught questions about
# apps and email automations he has built.
CONTACT_PATTERN = re.compile(
    r"\b((his|shubham'?s?|your|the)\s+(personal\s+|work\s+)?(e-?mail|mail|phone|mobile|cell|whatsapp|telephone|number)"
    r"(?!\s+(app|application|automation|agent|assistant|bot|project|system|workflow|integration)s?\b)"
    r"|e-?mail\s+(id|address|him|shubham)|mail\s+(id|address|him)"
    r"|(phone|mobile|cell|contact|whatsapp|telephone)\s*(number|no\b)"
    r"|(call|phone|message|text|contact|whatsapp)\s+(him|shubham)|contact\s+(details?|info\w*)"
    r"|get\s+in\s+touch|reach\s+(him|shubham|out\s+to)"
    r"|linkedin|(resume|cv)\s+(link|copy)|(copy\s+of|download|send\s+me)\s+(his|the)\s+(resume|cv))\b"
    r"|^\W*(e-?mail|phone|mobile|whatsapp|contact)\W*$",
    re.IGNORECASE,
)
CONTACT_ANSWER = (
    "For anything direct, use the Contact section on this site - it goes straight "
    "to Shubham. I don't hand out personal details here."
)
# Only surfaced if the visitor says the form itself is broken. Checked on its
# own, before CONTACT_PATTERN: "the contact form is not working" asks for no
# contact detail, so nesting it under that pattern meant it never fired.
FAILURE_PATTERN = re.compile(
    r"\b((not|isn'?t|doesn'?t|won'?t|didn'?t)\s+(\w+\s+)?(work|send|submit|go|load)(ing|s)?"
    r"|(can'?t|cannot|can\s+not|unable\s+to)\s+(\w+\s+)?(send|submit|use|contact)"
    r"|broken|fail(s|ed|ing)?|errors?|stuck|down)\b",
    re.IGNORECASE,
)
CONTACT_FORM_PATTERN = re.compile(
    r"\b(contact\s+(form|section|page|us)|(the|this|your|web)\s+form|(my|a)\s+(message|enquiry|inquiry))\b",
    re.IGNORECASE,
)
CONTACT_FALLBACK_ANSWER = (
    "Sorry about that - if the Contact form isn't going through, email Shubham "
    "directly at shubham.chougale001@gmail.com."
)

OFF_TOPIC_ANSWER = (
    "I don't have anything on that here - I only know Shubham's portfolio: his "
    "projects, skills and experience in AI, ML and computer vision. Ask me about "
    "one of those and I'll dig it out."
)

GREETING_PATTERN = re.compile(
    r"^\W*(hi+|hey+|hello+|hiya|yo|namaste|greetings|good\s+(morning|afternoon|evening))"
    r"(\s+(there|shubham|bot|all|everyone))?\W*$",
    re.IGNORECASE,
)
GREETING_ANSWER = (
    "Hi! I can tell you about Shubham's projects, skills, work experience and "
    "education. What would you like to know?"
)

# Availability is stated on the site itself, not in the resume, so retrieval has
# nothing to find. Keep this in step with the badge in Contact.tsx.
AVAILABILITY_PATTERN = re.compile(
    r"\b((is|are)\s+(he|shubham|you)\s+(\w+\s+)?(available|free|hireable|looking|open\s+to)"
    r"|(his|shubham'?s)\s+availability|open\s+to\s+(work|opportunit\w+|offers|freelanc\w+)"
    r"|(hire|recruit)\s+(him|shubham)|notice\s+period"
    r"|(does|can|will)\s+(he|shubham)\s+(do|take|accept|work)\s+(on\s+)?(\w+\s+)?(freelanc\w+|contract)"
    r"|(looking\s+for|available\s+for)\s+(a\s+|new\s+)?(work|job|role|roles|hire|freelanc\w+|contract))\b",
    re.IGNORECASE,
)
AVAILABILITY_ANSWER = (
    "Yes, Shubham is open to opportunities: freelance, contract and full-time. "
    "Use the Contact section on this site to start a conversation."
)

# Questions about the resume as a whole share almost no words with it ("where
# does he work?" never says "engineer" or "Coditas"), so word matching cannot
# find the answer. Map the intent straight to the resume section holding it.
SECTION_INTENTS = [
    ("Experience", re.compile(
        r"\b((does|did|is|has|was)\s+(he|shubham)\s+(\w+\s+)?(work|works|worked|working|employed)(?!\s+(on|with))"
        r"|employ(er|ers|ment)|jobs?|compan(y|ies)|career|work\s+(experience|history)"
        r"|(his|shubham'?s|years\s+of|professional)\s+(\w+\s+)?experience"
        r"|current\s+(role|position)|(his|shubham'?s)\s+role|what\s+does\s+(he|shubham)\s+do)\b",
        re.IGNORECASE)),
    ("Education", re.compile(
        r"\b(stud(y|ied|ies|ying)|educat(ion|ed|ional)|college|university|degrees?|graduat\w+"
        r"|qualifications?|cgpa|gpa|masters?|bachelors?|mca|bsc)\b",
        re.IGNORECASE)),
    ("Certifications", re.compile(r"\b(certifi\w+|certs?|credentials?)\b", re.IGNORECASE)),
    ("Technical Skills", re.compile(
        r"\b(tech(nical)?\s+(stack|skills?)|(his|shubham'?s|what|which)\s+(\w+\s+)?skills?)\b",
        re.IGNORECASE)),
    ("Summary", re.compile(
        r"\b(who\s+is\s+(he|shubham)|about\s+(him|shubham|yourself)|introduce)\b",
        re.IGNORECASE)),
]

# A question that leans on the conversation rather than standing on its own.
FOLLOW_UP_PATTERN = re.compile(
    r"\b(more|else|that|this|it|its|those|these|them|same|one|elaborate|continue|go\s+on)\b"
    r"|^\W*(and|what\s+about|how\s+about|why|how\s+so|so)\b",
    re.IGNORECASE,
)
# Weight of the previous exchange relative to the question; halves per exchange.
HISTORY_WEIGHT = 0.6

RESUME_HEADINGS = (
    "Summary", "Technical Skills", "Experience", "Education", "Projects", "Certifications",
)

faiss_index = None
resume_sections = {}
corpus_chunks = []
chunk_metadatas = []
vectorizer = None


def chunk_text(text, chunk_size=CHUNK_SIZE, overlap=CHUNK_OVERLAP):
    """Split into overlapping word windows.

    The overlap keeps a fact that straddles a boundary retrievable from either
    side; without it a role and its dates could land in different chunks and
    neither would answer "when did he work there".
    """
    words = text.split()
    if not words:
        return []
    step = max(1, chunk_size - overlap)
    chunks = []
    for i in range(0, len(words), step):
        window = words[i:i + chunk_size]
        if not window:
            break
        chunks.append(" ".join(window))
        if i + chunk_size >= len(words):
            break
    return chunks


EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE_RE = re.compile(r"(?<!\d)(?:\+\d{1,3}[\s-]?)?\d{10}(?!\d)")


def redact_contact_details(text):
    """Strip the address and phone number out of the resume before indexing.

    The header line of the resume carries both, so a loosely-matching question
    could pull them into context and the model would dutifully read them out.
    Keeping them out of the corpus makes the privacy rule structural rather
    than something the prompt has to win an argument about.
    """
    text = EMAIL_RE.sub("[contact via the site's Contact section]", text)
    return PHONE_RE.sub("[contact via the site's Contact section]", text)


def load_resume_text():
    reader = PdfReader(RESUME_PATH)
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    return redact_contact_details(text)


def split_resume_sections(text):
    """Map each resume heading to its body.

    A heading is on its own line, except where a page break glues it to the end
    of the previous one ("2018 – 2021Projects").
    """
    pattern = re.compile(
        rf"(?:^|(?<=\d))({'|'.join(RESUME_HEADINGS)})[ \t]*$", re.MULTILINE
    )
    matches = list(pattern.finditer(text))
    return {
        m.group(1): text[m.end():following.start() if following else len(text)].strip()
        for m, following in zip(matches, matches[1:] + [None])
    }


def load_resume_chunks(text):
    return [f"From Shubham's resume: {c}" for c in chunk_text(text)]

PROJECTS_JSON_PATH = os.path.join(
    os.path.dirname(__file__), "..", "..", "frontend", "src", "data", "projects.json"
)

def load_projects():
    try:
        with open(PROJECTS_JSON_PATH, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        logger.warning("Could not load projects.json (%s); portfolio RAG context will be empty.", e)
        return []

projects = load_projects()

def load_portfolio_chunks():
    chunks = []
    for proj in projects:
        text = (
            f"Project: {proj['title']}\n{proj['description']}\n{proj['details']}\n"
            f"Category: {proj['category']}\nTech: {', '.join(proj['tech'])}"
        )
        # Repeat the title on every chunk so a split project stays attributable.
        for i, chunk in enumerate(chunk_text(text)):
            chunks.append(chunk if i == 0 else f"Project: {proj['title']} (cont.)\n{chunk}")
    return chunks

def build_faiss_index():
    global faiss_index, corpus_chunks, chunk_metadatas, vectorizer, resume_sections
    resume_text = load_resume_text()
    resume_sections = split_resume_sections(resume_text)
    for missing in set(RESUME_HEADINGS) - resume_sections.keys():
        logger.warning("Resume heading %r not found; questions about it rely on word matching.", missing)
    resume_chunks = load_resume_chunks(resume_text)
    portfolio_chunks = load_portfolio_chunks()
    corpus_chunks = resume_chunks + portfolio_chunks
    chunk_metadatas = ([{"source": "resume"}] * len(resume_chunks)) + ([{"source": "portfolio"}] * len(portfolio_chunks))

    # TF-IDF stands in for a real embedding model. Stop words stop "what is his
    # ..." phrasing from dominating the match, bigrams let "computer vision" and
    # "call routing" score as phrases, and sublinear tf stops one repeated term
    # from carrying a chunk.
    vectorizer = TfidfVectorizer(
        stop_words="english",
        ngram_range=(1, 2),
        sublinear_tf=True,
    ).fit(corpus_chunks)
    embeddings = vectorizer.transform(corpus_chunks).toarray().astype(np.float32)
    # Rows are already L2-normalised by TfidfVectorizer, so inner product is
    # cosine similarity - a comparable score we can threshold on, which plain
    # L2 distance is not.
    dim = embeddings.shape[1]
    faiss_index = faiss.IndexFlatIP(dim)
    faiss_index.add(embeddings)

# Build index at startup
try:
    build_faiss_index()
except Exception:
    logger.exception("Failed to build RAG index at startup; /rag will respond with a fallback message.")


def _is_follow_up(question):
    return bool(FOLLOW_UP_PATTERN.search(question)) or len(question.split()) <= 3


def _query_vector(question, history):
    """Embed the question, blended with recent turns if it depends on them.

    "Tell me more" has no searchable words and "what tech did that use?" matches
    every project equally, so on their own they retrieve nothing or anything.
    The question keeps the larger weight, so naming a new topic still wins.
    """
    # The corpus spells it out; without this "CV" only matches "92% CV accuracy".
    question = re.sub(r"\bcv\b", "computer vision", question, flags=re.IGNORECASE)
    vector = vectorizer.transform([question]).toarray().astype(np.float32)
    if history and _is_follow_up(question):
        weight = HISTORY_WEIGHT
        # Newest first, one user turn and one reply at a time.
        for end in range(len(history), 0, -2):
            exchange = " ".join(m["content"] for m in history[max(0, end - 2):end])
            vector += weight * vectorizer.transform([exchange]).toarray().astype(np.float32)
            weight /= 2
        norm = np.linalg.norm(vector)
        if norm:
            vector /= norm
    return vector


def retrieve(question, history=()):
    """Return the chunks that actually match, best first - possibly none.

    A question whose every word is out of vocabulary transforms to an all-zero
    vector, and FAISS happily returns four arbitrary chunks for it. Those chunks
    then read as authoritative context to the model, which is where the
    confident wrong answers came from. Check the norm and bail.
    """
    sections = [
        f"{name} section of Shubham's resume:\n{resume_sections[name]}"
        for name, pattern in SECTION_INTENTS
        if name in resume_sections and pattern.search(question)
    ]
    q_emb = _query_vector(question, history)
    if not np.any(q_emb):
        return sections
    scores, indices = faiss_index.search(q_emb, min(TOP_K, len(corpus_chunks)))
    best = float(scores[0][0])
    if best < MIN_BEST_SCORE:
        return sections
    floor = best * RELATIVE_FLOOR
    return sections + [
        corpus_chunks[idx]
        for score, idx in zip(scores[0], indices[0])
        if idx != -1 and score >= floor
    ]


SYSTEM_PROMPT = """You are the assistant on Shubham Chougale's portfolio site, answering visitors' questions about his work in AI, ML, computer vision and LLMs.

Rules, in order of importance:
1. Answer only from the CONTEXT in the user message. If it does not contain the answer, say you don't have that detail and suggest what you can cover instead. Never guess at a fact, date, employer, metric or technology that is not in the context.
2. Be brief. Two or three sentences, under 70 words. Lead with the answer; drop the preamble, the restated question and the sign-off.
3. Only use a short list when the visitor asks for several items, and keep it to one line each.
4. Plain text only - no markdown, no asterisks, no headings. The chat window renders raw text.
5. For contact details, phone or email, point the visitor to the Contact section of this site and give nothing else. Only if they say the Contact form is broken, give shubham.chougale001@gmail.com.
6. Write as a knowledgeable guide: third person about Shubham, warm but not chatty."""


def _history_messages(history):
    """Normalise the client's turn list into chat messages, newest N kept."""
    messages = []
    if not isinstance(history, list):
        return messages
    for turn in history[-MAX_HISTORY_TURNS * 2:]:
        if not isinstance(turn, dict):
            continue
        role = "assistant" if turn.get("role") == "assistant" else "user"
        content = str(turn.get("content") or "").strip()[:1000]
        if content:
            messages.append({"role": role, "content": content})
    return messages


def _canned_answer(question):
    """Answers that are policy or site facts, needing neither search nor model."""
    question = question.replace("\u2019", "'")
    if GREETING_PATTERN.search(question):
        return GREETING_ANSWER
    if FAILURE_PATTERN.search(question) and (
        CONTACT_FORM_PATTERN.search(question) or CONTACT_PATTERN.search(question)
    ):
        return CONTACT_FALLBACK_ANSWER
    if AVAILABILITY_PATTERN.search(question):
        return AVAILABILITY_ANSWER
    if CONTACT_PATTERN.search(question):
        return CONTACT_ANSWER
    return None


@api_view(['GET', 'HEAD'])
def healthz(request):
    """Pinged by .github/workflows/keep-alive.yml so the free Render instance
    never idles. Touches no database, so it doesn't keep that awake too."""
    return Response({"status": "ok"})


@api_view(['POST'])
@throttle_classes([ChatThrottle])
def rag_answer(request):
    if not isinstance(request.data, dict):
        return Response({"error": "Expected a JSON object."}, status=400)
    if not GROQ_API_KEY:
        return Response({"answer": "GROQ_API_KEY is not set in the environment."})
    if faiss_index is None or vectorizer is None:
        return Response({"answer": "The assistant's knowledge base isn't available right now. Please try again later."})

    question = str(request.data.get("question") or "").strip()
    if not question:
        return Response({"answer": "Ask me something about Shubham's projects, skills or experience."})
    question = question[:500]

    canned = _canned_answer(question)
    if canned:
        return Response({"answer": canned})

    history = _history_messages(request.data.get("history"))
    chunks = retrieve(question, history)
    if not chunks:
        # Nothing relevant retrieved. Answering anyway is exactly how the bot
        # used to make things up, so decline without spending a model call.
        return Response({"answer": OFF_TOPIC_ANSWER})

    context = "\n\n---\n\n".join(chunks)
    try:
        from groq import Groq
        client = Groq(api_key=GROQ_API_KEY)
        response = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                *history,
                {"role": "user", "content": f"CONTEXT:\n{context}\n\nQUESTION: {question}"},
            ],
            temperature=0.2,
            # Headroom over the ~70-word target so a slightly long answer ends
            # on a full stop instead of being cut mid-sentence.
            max_tokens=220,
            reasoning_effort="low",
        )
        answer = (response.choices[0].message.content or "").strip()
        if not answer:
            raise ValueError("empty completion")
    except Exception:
        logger.exception("Groq completion failed for question: %r", question[:120])
        answer = "Sorry, I couldn't get a response from the AI service at the moment. Please try again later."
    return Response({"answer": answer})


@api_view(['POST'])
def chat_endpoint(request):
    if not isinstance(request.data, dict):
        return Response({"error": "Expected a JSON object."}, status=400)
    user_message = request.data.get("message", "")
    response = f"You said: {user_message}"
    return Response({"response": response})

def _sender_display(name, email):
    """Name the visitor in the From line, over our own sending address.

    The address itself has to stay DEFAULT_FROM_EMAIL — Gmail only lets the
    authenticated account send, and rewrites anything else — but it does keep
    the display name, so the inbox shows who wrote in without opening the mail.
    Replying still goes to the visitor via reply_to.
    """
    label = " ".join((name or email or "Portfolio visitor").split())[:60]
    return formataddr((f"{label} (portfolio)", settings.DEFAULT_FROM_EMAIL))


def _send_contact_notification(name, email, subject, message):
    """Email the enquiry on, with the sender as reply-to so a reply goes
    straight back to them.

    Best effort by design: the submission is already stored, so a mail failure
    must not turn a successful submission into an error for the visitor. It is
    logged and reported back as `notified: false` instead.
    """
    if not settings.EMAIL_IS_CONFIGURED:
        # The console backend "sends" successfully, so without this check the
        # endpoint reports notified: true while the enquiry only ever reached
        # the server log. Report the truth; the submission is still stored.
        logger.error(
            "Contact enquiry from %s was NOT emailed: SMTP credentials are not "
            "configured, so it was only written to the log. Set EMAIL_HOST_USER "
            "and EMAIL_HOST_PASSWORD.",
            email,
        )

    body = (
        f"New portfolio enquiry\n\n"
        f"Name:    {name}\n"
        f"Email:   {email}\n"
        f"Subject: {subject}\n\n"
        f"{message}\n"
    )
    try:
        mail = EmailMessage(
            subject=f"Portfolio enquiry — {subject or 'no subject'}",
            body=body,
            from_email=_sender_display(name, email),
            to=[settings.CONTACT_NOTIFY_EMAIL],
            reply_to=[email] if email else None,
        )
        mail.send(fail_silently=False)
        # Still print it locally, but never claim it was delivered.
        return settings.EMAIL_IS_CONFIGURED
    except Exception:
        logger.exception("Contact notification email failed for %s", email)
        return False


@api_view(['POST'])
@throttle_classes([ContactThrottle])
def contact_view(request):
    serializer = ContactSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({'error': _contact_error(serializer.errors)}, status=400)
    fields = serializer.validated_data

    # Storage and email are independent routes to the same inbox: losing one
    # must not lose the enquiry, so only report failure if both are gone.
    try:
        ContactSubmission.objects.create(**fields)
        stored = True
    except DatabaseError:
        logger.exception("Could not store the contact enquiry from %s", fields['email'])
        stored = False
    notified = _send_contact_notification(**fields)
    if not (stored or notified):
        return Response({'error': 'Your message could not be sent.', 'notified': False}, status=503)
    return Response({'status': 'success', 'notified': notified})


def _contact_error(errors):
    """Boil the serializer errors down to the one line the form can show."""
    codes = {field: errs[0].code for field, errs in errors.items()}
    if any(
        codes.get(field) in ('required', 'blank', 'null')
        for field in ('name', 'email', 'message')
    ):
        return 'Name, email and message are required.'
    return str(next(iter(errors.values()))[0])
