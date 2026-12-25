import logging
import tempfile
from pathlib import Path

from langchain_community.document_loaders import (
    PyPDFLoader,
    Docx2txtLoader,
    TextLoader
)
from langchain_text_splitters import RecursiveCharacterTextSplitter
from app.storage import sb, BUCKET
from app.vector import get_vectorstore
from app.config import settings
from app.db import connection, audit
from langsmith import traceable
# from app.observability import trace, initialize

# initialize()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s"
)

log = logging.getLogger("atlas.worker")
s = settings()

@traceable(name="load documents")
def load_document(blob: bytes, suffix: str):

    with tempfile.NamedTemporaryFile(
        suffix=suffix,
        delete=False
    ) as temp:

        temp.write(blob)
        file_path = temp.name

    try:
        if suffix == ".pdf":
            loader = PyPDFLoader(file_path)

        elif suffix == ".docx":
            loader = Docx2txtLoader(file_path)

        elif suffix == ".txt":
            loader = TextLoader(
                file_path,
                encoding="utf-8"
            )

        else:
            raise ValueError("Unsupported file format")

        documents = loader.load()

        for doc in documents:
            # PDF loader pages are zero-indexed.
            if suffix == ".pdf":
                doc.metadata["page"] = doc.metadata.get("page", 0) + 1
            else:
                doc.metadata["page"] = 1

        return documents

    finally:
        Path(file_path).unlink(missing_ok=True)


splitter = RecursiveCharacterTextSplitter(
    chunk_size=400,
    chunk_overlap=80
)


@traceable(name="process_supabase_key")
def process_supabase_key(key, role):
    s = settings()

    with connection() as conn:
        doc = conn.execute(
            "SELECT * FROM documents WHERE storage_path=%s FOR UPDATE",
            (key,),
        ).fetchone()

        if not doc or doc["status"] not in ("pending", "failed"): # type: ignore
            return

        conn.execute(
            "UPDATE documents SET status='processing', error=NULL WHERE id=%s",
            (doc["id"],), # type: ignore
        )

    try:
        category = doc["category"] # type: ignore
        owner_id = str(doc["owner_id"]) # type: ignore

        # 0. Safety: path document ke owner/category se match hona chahiye
        expected = (
            f"users/{owner_id}/" if role == "user"
            else "company/" if role == "admin"
            else "employees/" if role == "employee"
            else None
        )
        if not key.startswith(expected):
            raise ValueError("Storage path does not match document owner")

        # 1. Download
        blob = sb.storage.from_(s.bucket_name).download(key)

        # 2. Validate
        if len(blob) > s.max_upload_bytes:
            raise ValueError("Upload too large")

        suffix = Path(key).suffix.lower()
        if suffix not in (".pdf", ".docx", ".txt"):
            raise ValueError("Unsupported file format")
        if suffix == ".pdf" and not blob.startswith(b"%PDF"):
            raise ValueError("Invalid PDF")

        # 3. Load + split
        documents = load_document(blob, suffix)
        chunks = splitter.split_documents(documents)
        if not chunks:
            raise ValueError("No extractable text found")

        # 4. Metadata (purana metadata replace, taaki temp file path leak na ho)
        ids = []
        for i, chunk in enumerate(chunks):
            meta = {
                "document_id": str(doc["id"]), # type: ignore
                "title": doc["title"], # type: ignore
                "page": chunk.metadata.get("page", 0) + 1,
                "category": category
            }
            if role == "admin":
                meta["allowed_groups"] = list(doc["allowed_groups"]) # type: ignore
            chunk.metadata = meta
            ids.append(f'{doc["id"]}:{doc["current_version"]}:{i}') # type: ignore

        # 5. Sahi namespace mein upsert
        vector_store = get_vectorstore(
            role, owner_id
        )
        for i in range(0, len(chunks), 50):
            vector_store.add_documents(
                documents=chunks[i:i + 50], ids=ids[i:i + 50]
            )

        # 6. Status ready
        with connection() as conn:
            conn.execute(
                "UPDATE documents SET status='ready' WHERE id=%s", (doc["id"],) # type: ignore
            )
            audit(
                conn,
                doc["owner_id"], # type: ignore
                "ingest_ready",
                {"document_id": str(doc["id"]), "chunks": len(chunks)}, # type: ignore
            )

        log.info("Ingested document %s chunks=%d", doc["id"], len(chunks)) # type: ignore

    except Exception as exc:
        log.exception("Ingestion failed for key %s", key)
        with connection() as conn:
            conn.execute(
                "UPDATE documents SET status='failed', error=%s WHERE id=%s",
                (str(exc)[:500], doc["id"]), # type: ignore
            )
        raise