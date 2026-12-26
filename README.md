<div align="center">

# DOT AI

### Enterprise Knowledge Assistant with RAG, LangGraph, LangSmith, Authentication + Authorization, Postgresql (supabase), LLM APIs, Pinecone, DeepEval, Caching

**Document intelligence · Conversational memory · Guardrails · Evaluation · Observability · CI/CD**

</div>

---
## Overview

**DOT AI** is a full-stack, educational enterprise knowledge assistant. Users can ask questions in natural language and get answers from uploaded company documents using **Retrieval-Augmented Generation (RAG)**.

It uses **FastAPI** for the backend, **LangGraph** for the AI workflow, **Hugging Face and Google gemini** models, **Pinecone** for vector search, **Supabase** for authentication, database and file storage, and **HTML, CSS and JavaScript** for the frontend.


## Role-Based Access Control (RBAC) & Architecture

This RAG system supports multi-tenant document isolation and strict Role-Based Access Control (RBAC) across three user roles:

### 1. Regular Users
**Personal Workspace:** Users can upload and chat exclusively with their own personal documents.
**Data Isolation:** Complete isolation ensures persoanl files remain private and inaccessible to other users or employees.

### 2. Employees (Unified Search)
**Dual Access:** Employees can query both their **personal documents** and **authorized company documents** simultaneously in a single chat interface.
**Department/Group Filtering:** Access to internal company documents is strictly governed by group permissions (e.g., HR, Engineering, Management). Employees can only retrive information from documents explicitly tagged for their assigned department(s).

### 3. Admin
**Knowledge Base Management:** Only Admins have privileges to **upload, update, replace, and delete** company-wide documents.
**Permission Control:** Admins assign department/group access tags ('allowed_groups') during upload to control document visibility across the organization.

| Role | Personal Docs | Company Docs Access | Document Management (Upload/Replace/Delete/Modify Groups) |
| :--- | :---: | :---: | :---: |
| **User** | ✅ (Own only) | ❌ | Personal docs only |
| **Employee** | ✅ (Own only) | ✅ (Based on Dept/Group) | Personal docs only |
| **Admin** | ✅ (Own only) | ✅ (Full Access) | ✅ Full Company Docs Control | 


### Key Features

**For Users / Employees**
- Register and log in securely.
- Upload and delete documents.
- Retrieve relevant chunks from Pinecone and generate grounded answers using OpenAI models.
- Chat with the AI assistant and ask questions about documents.
- Persist chat turns in PostgreSQL and reuse recent history for follow-up questions.
- Store relevant application events and user feedback in PostgreSQL.

**For Admins**
- A separate admin page that only admins can use.
- Upload, replace and delete company documents.
- Change the department of a document.


## Technology Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Backend | Python, FastAPI, Uvicorn | APIs and application server |
| Frontend | HTML, CSS, JavaScript | Browser-based user interface |
| Security | Supabase Auth | Authentication & Authorization | 
| Orchestration | LangGraph | Stateful RAG workflow |
| LLM | Google gemini APIs - gemini-3.8-flash | Response generation |
| Embeddings | HuggingFace — sentence-transformers/all-MiniLM-L6-v2 | Document and query vectors (384 dimensions in this project) |
| Vector database | Pinecone | Semantic retrieval and document chunk indexing |
| Object storage | Supabase S3 Bucket | Original uploaded documents |
| Relational database | PostgreSQL on Supabase | Document metadata, conversations, feedback, audit |
| Observability | LangSmith| Optional AI workflow tracing |
| Evaluation | DeepEval | Rag evaluation| 
| Containerization | Docker | Portable application runtime |
| CI/CD | GitHub Actions | Automated build, publish, and deployment |


### Document Processing and Storage

- Supports PDF, DOCX and text files using `PyPDFLoader`, `Docx2txtLoader` and `TextLoader`.
- Splits documents into smaller chunks using `RecursiveCharacterTextSplitter`.
- Stores document embeddings in **Pinecone**.
- Stores uploaded files in **Supabase Storage** and provides access through **signed URLs**.
- Saves the embedding model locally in the `embedding_model` folder.



## Architecture

### Application architecture

```mermaid
flowchart TD
    U[User / Browser UI] -->|Upload request| API[FastAPI]
    API -->|Presigned upload URL| U
    U -->|Direct file upload| S3[Supabase S3]
    U -->|Upload complete| API
    API --> ING[Document ingestion]
    ING -->|Read file| S3
    ING -->|Create embeddings| HUGGINGFACE[sentence-transformers/all-MiniLM-L6-v2 ]
    ING -->|Upsert vectors| PC[Pinecone]
    ING --> DB[(Supabase PostgreSQL)]

    U -->|Ask question| API
    API --> GR[LangGraph RAG + guardrails]
    GR -->|Conversation history| DB
    GR -->|Vector retrieval| PC
    GR -->|Generate answer| Google gemini[gemini-3.8-flash]
    GR -->|Answer + sources| API
    API --> U
    API -->|feedback, audit| DB
    API -.->|Configured traces| LANGSMITH
```

### Repository Structure

```text
.
├── app/
│   ├──static/
│   │     ├──css/
│   │     │    ├──auth.css
│   │     │    ├──admin.css
│   │     │    └──chat.css
│   │     ├──js/
│   │     │    ├──auth.js
│   │     │    ├──admin.js
│   │     │    └──chat.js
│   │     │
│   │     ├──html/
│   │        ├──auth.html
│   │        ├──admin.html
│   │        └──chat.html
│   │
│   ├──__init__.py
│   ├──admin.py                 # FastAPI routes (admin page)
│   ├──auth.py                  # FastAPI routes (authentication page)
│   ├──config.py                # all configurations
│   ├──logined_user.py          # fetch current logined user        
│   ├──models.py                # embed + chat models
│   ├──storage.py               # supbase storage s3 bucket
│   ├── main.py                 # FastAPI routes and UI serving
│   ├── graph.py                # LangGraph workflow
│   ├── rag.py                  # RAG integration
│   ├── vector.py               # Pinecone operations
│   ├── supabse_client.py       #initialize subase client
│   ├── db.py                   # PostgreSQL access and audit
│   ├── memory.py               # Conversation persistence
│   └── guardrails.py           # Input/output safety checks
│
├──embedding_cache/            # uploade + query embed cache
│
├── worker/
│    ├──__init__.py
│    └── ingest.py               # File processing and indexing
├── infra/
│   └── schema.sql              # Database schema
├── scripts/
│   └── init_db.py              # Database initialization
│
├──Eval
│    ├──dataset.json            # golder dataset (for eval)
│    ├──tests.py                # tests (precision/recall)
│    ├──rag_traid.py            # RAG traid ()
│    └──online_eval.py          # online evaluation
│
├── requirements.txt
├── create_structure.py         # create files and folders
├── README.md
├── Dockerfile
├──.gitignore
├──.dockerignore
└── .env
```

## Prerequisites

- Python 3.11+ and pip (use the version compatible with your dependencies)
- Docker Desktop or Docker Engine for container testing
- Supabase account with access to S3 and the required Any LLM.
- Pinecone account and API key
- PostgreSQL database (the project uses Render)
- LangSmith account


## Performance

Caching is used to avoid repeated work and requests:
- **User checks:** reduces repeated requests to Supabase.
- **Pinecone:** reuses the index connection and search results.
- **embedding cache:** cache uploaded docs and queries.


## User Interface

**Auth Page**
<p align="center">
  <img src="Screenshot 2026-12-23 203238.png", width="46%" />

  <img src="Screenshot 2026-12-23 203300.png", width="46%" />
</p>

**Home Page**
<p align="center">
  <img src="Screenshot_25-12-2026_15011_127.0.0.1.jpeg", width="46%" />
  <img src="Screenshot_25-12-2026_14941_127.0.0.1.jpeg", width="46%" />
</p>

<p align="center">
  <img src="Screenshot_25-12-2026_14844_127.0.0.1.jpeg", width="55%" />
</p>

**Admin Page**
<p align="center">
  <img src="Screenshot_26-12-2026_112259_127.0.0.1.jpeg", width="46%" />
  <img src="Screenshot_26-12-2026_112320_127.0.0.1.jpeg", width="46%" />
</p>

<p align="center">
  <img src="Screenshot 2026-12-26 112338.png", width="46%" />
  <img src="Screenshot 2026-12-26 112351.png", width="46%" />
</p>

<p align="center">
  <img src="Screenshot 2026-12-26 112404.png", width="55%" />
</p>

## Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
cd YOUR_REPOSITORY
```

Replace the placeholders with your actual repository URL and folder name.

### 2. Create a virtual environment

```bash
python -m venv .venv
```

**Windows PowerShell:**

```powershell
.venv\Scripts\Activate.ps1
```

**Linux / macOS:**

```bash
source .venv/bin/activate
```

### 3. Install dependencies

```bash
python -m pip install -r requirements.txt
```

### 4. Configure environment variables

`.env`, then update the values for your environment:

```dotenv
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
HUGGINGFACE_API_KEY=''
GEMINI_API_KEY=''
OLLAMA_API_KEY=''
CHAT_MODEL=gimini-3.8-flash
EMBED_DIM=384

PINECONE_API_KEY=your-pinecone-key
PINECONE_INDEX_NAME=dot
PINECONE_READY_TIMEOUT=100
PINECONE_CLOUD=aws
PINECONE_REGION=us-east-1

DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
SUPABASE_URL=''
SUPABASE_KEY=''
MAX_UPLOAD_BYTES=''
BUCKET_NAME=pdf-documents

MEMORY_TURNS=6

LANGSMITH
```

### 5. Initialize PostgreSQL

```bash
python scripts/init_db.py
```

Ensure your database is reachable and the schema is initialized before starting the application. The Pinecone index can be created automatically by the indexing path if the configured account permits it.

### 6. Run FastAPI

```bash
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000**. FastAPI documentation, if enabled in your version, is available at **http://127.0.0.1:8000/api/docs**.

### 7. Configure S3 CORS for browser uploads

Because the browser uploads directly to S3, add the actual frontend origin to your bucket's CORS configuration. For local development:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["PUT"],
    "AllowedOrigins": [
      "http://127.0.0.1:8000",
      "http://localhost:8000"
    ],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

For cloud deployment, replace or supplement these with your exact deployed HTTPS origin. Keep the S3 bucket private.

## Run with Docker

Build the image:

```bash
docker build -t dot-ai:local .
```

Run it locally:

```bash
docker run --rm --name dot-ai \
  --env-file .env -p 8000:8000 dot-ai:local
```

## Evaluation (DeepEval)
.
.
.
.
.

## Deployment

The project can be deployed using **Docker**, **Render** and **GitHub Actions** with a self-hosted runner.

## Security

- **Supabase Auth** with **JWT tokens** for registration and login.
- Checks the logged-in user and their role (user or admin) before allowing actions.
- **Input and output guardrails** to check user questions and AI responses.
- Move long-running document ingestion to a durable background job system.
- Supabase security.



