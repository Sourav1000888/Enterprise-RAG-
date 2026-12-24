CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users (normal user, employee, admin)
CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY ,
    email text NOT NULL UNIQUE,
    full_name text NOT NULL DEFAULT '',
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'employee', 'admin')),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_role on users (role, id);

-- 2. Groups (employee ACL: HR, Finance, Engineering...)
CREATE TABLE IF NOT EXISTS groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS user_groups (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, group_id)
);

CREATE INDEX IF NOT EXISTS idx_user_groups_group_id ON user_groups (group_id);

-- 3. Documents
--    category = 'user'     -> personal PDF  (Supabase: users/{owner_id}/..., Pinecone ns: user_{owner_id})
--    category = 'employee' -> company PDF   (Supabase: company/...,          Pinecone ns: dot_ai_docs)
CREATE TABLE IF NOT EXISTS documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category text NOT NULL CHECK (category IN ('user', 'employee')),
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title text NOT NULL,
    storage_path text NOT NULL UNIQUE,
    allowed_groups text[] NOT NULL DEFAULT '{}',   -- sirf employee docs ke liye
    status text NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'processing', 'ready', 'failed', 'retired')
    ),
    current_version integer NOT NULL DEFAULT 1,
    error text,
    created_at timestamptz NOT NULL DEFAULT now()
);


CREATE INDEX IF NOT EXISTS documents_owner_idx ON documents(category, owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_id_owner on documents(id, owner_id);
CREATE INDEX IF NOT EXISTS idx_documents_category on documents(id, category);
CREATE INDEX IF NOT EXISTS idx_documents_category_owner on documents(id, category, owner_id);
CREATE INDEX IF NOT EXISTS documents_groups_idx ON documents USING GIN (allowed_groups);
CREATE INDEX IF NOT EXISTS idx_documents_status_created_at on documents(status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_storage_path on documents(storage_path);

-- 4. Chat memory
CREATE TABLE IF NOT EXISTS chat_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title text NOT NULL DEFAULT 'New chat',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_session_id_user on chat_sessions(id, user_id);
CREATE INDEX IF NOT EXISTS chat_sessions_user_idx ON chat_sessions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
    id bigserial PRIMARY KEY,                                                                       
    session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('user', 'assistant')),
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_session_idx ON chat_messages(session_id, id DESC);

-- 5. Feedback (thumbs up/down on an answer)
CREATE TABLE IF NOT EXISTS feedback (
    id bigserial PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message_id bigint REFERENCES chat_messages(id) ON DELETE SET NULL,
    rating integer NOT NULL CHECK (rating BETWEEN -1 AND 1),
    note text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Audit log (upload, delete, login, role change...)
CREATE TABLE IF NOT EXISTS audit_events (
    id bigserial PRIMARY KEY,
    actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
    action text NOT NULL,
    detail jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_time_idx ON audit_events(created_at DESC);

