CREATE TABLE auth_rate_limits (
  bucket_key TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (bucket_key, window_start)
);
CREATE INDEX auth_rate_limits_window_idx ON auth_rate_limits(window_start);
