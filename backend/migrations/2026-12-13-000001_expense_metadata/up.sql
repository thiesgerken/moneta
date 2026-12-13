ALTER TABLE expenses
    ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'
    CONSTRAINT expenses_metadata_object CHECK (jsonb_typeof(metadata) = 'object');
