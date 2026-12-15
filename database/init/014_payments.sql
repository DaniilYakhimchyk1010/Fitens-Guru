-- Stripe payments (test/live Checkout sessions)

CREATE TABLE IF NOT EXISTS payments (
    id                      BIGSERIAL PRIMARY KEY,
    user_id                 BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_cents            INTEGER NOT NULL CHECK (amount_cents > 0),
    currency                VARCHAR(3) NOT NULL DEFAULT 'usd',
    product_code            VARCHAR(64) NOT NULL DEFAULT 'coach_subscription',
    product_name            VARCHAR(200) NOT NULL,
    status                  VARCHAR(32) NOT NULL DEFAULT 'pending',
    stripe_checkout_session_id VARCHAR(255) UNIQUE,
    stripe_payment_intent_id   VARCHAR(255),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payments_status_chk CHECK (
      status IN ('pending', 'paid', 'failed', 'canceled', 'expired')
    )
);

CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments (user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);
