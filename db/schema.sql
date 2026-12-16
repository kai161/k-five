CREATE TABLE IF NOT EXISTS sessions (
    digest text PRIMARY KEY,
    owner text NOT NULL,
    expires timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS wishes (
    slot integer PRIMARY KEY CHECK (slot >= 0 AND slot < 10000),
    owner text NOT NULL,
    body text NOT NULL,
    created timestamptz NOT NULL DEFAULT now(),
    share text UNIQUE
);

-- Also upgrade databases created before public wishes were introduced.
ALTER TABLE wishes ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS wishes_owner ON wishes(owner);
