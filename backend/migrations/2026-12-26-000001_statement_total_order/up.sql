-- One total order for the account statement.
--
-- Ordering by instant and kind alone leaves entries of one instant tied, and a tie may be
-- resolved differently by the window that accumulates the running total than by the sort that
-- returns the rows. The balances then do not add up from row to row, and the first row, which
-- the page shows as the closing balance, carries an intermediate one.
CREATE OR REPLACE FUNCTION analysis_statement(
    p_user_id uuid,
    p_account_id uuid,
    p_from timestamptz,
    p_to timestamptz
)
RETURNS TABLE (
    seq bigint,
    kind text,
    entry_date timestamptz,
    title text,
    store text,
    expense_id uuid,
    amount double precision,
    balance double precision,
    drift double precision
)
LANGUAGE sql
STABLE
AS $$
    WITH entries AS (
        -- kind_order breaks ties within one instant: a balance is stated *before* the
        -- expenses of that same instant (balances_rendered.date includes expenses with
        -- date < it), and the opening balance is stated before everything. entry_id breaks the
        -- ties that leaves: nothing stops two expenses, or two recorded balances, from sharing
        -- an instant.
        SELECT
            0 AS kind_order,
            NULL::uuid AS entry_id,
            'opening'::text AS kind,
            p_from AS entry_date,
            ''::text AS title,
            ''::text AS store,
            NULL::uuid AS expense_id,
            NULL::double precision AS amount,
            -- an account with no recorded balance anywhere cannot be anchored; starting from
            -- zero at least makes the movements in the range readable
            coalesce(
                (SELECT s.amount FROM simulate_balances(p_user_id, ARRAY[p_from], p_account_id) s),
                0
            ) AS anchor

        UNION ALL

        SELECT
            1, b.id, 'balance', b.date, ''::text, ''::text, NULL::uuid, NULL::double precision,
            b.amount::double precision
        FROM balances_rendered b
        WHERE b.user_id = p_user_id AND b.account_id = p_account_id
          AND b.date >= p_from AND b.date <= p_to

        UNION ALL

        -- grouped by (expense, instant): splitting one purchase into two legs on the same
        -- account at the same moment is an accounting detail, not two movements. Legs on
        -- different dates stay separate rows, which is what a bank statement shows.
        SELECT
            2, t.expense_id, 'expense', t.date, e.title, e.store, t.expense_id,
            sum(t.calculated_amount), NULL::double precision
        FROM expense_transactions_rendered t
        JOIN expenses e ON e.id = t.expense_id
        WHERE t.user_id = p_user_id AND t.account_id = p_account_id
          AND t.date >= p_from AND t.date <= p_to
          -- a rule's stanza carries a real account and a real date but never happened, and
          -- the opening balance already leaves it out
          AND NOT e.is_template
        GROUP BY t.date, e.title, e.store, t.expense_id
        HAVING sum(t.calculated_amount) <> 0
    ),
    -- The one place the order is decided. Everything below follows seq, because the running
    -- total only adds up against the row beneath it if both were ordered by the same rule.
    sequenced AS (
        SELECT
            e.*,
            row_number() OVER (ORDER BY e.entry_date, e.kind_order, e.entry_id) AS seq
        FROM entries e
    ),
    -- Every anchor row (the opening, and each recorded balance) starts an island. Within one
    -- island the balance is the anchor plus the expenses since it, which is what makes a
    -- recorded balance override the total carried into it instead of being absorbed by it.
    islands AS (
        SELECT
            s.*,
            count(s.anchor) OVER (ORDER BY s.seq ROWS UNBOUNDED PRECEDING) AS island
        FROM sequenced s
    ),
    running AS (
        SELECT
            i.*,
            max(i.anchor) OVER (PARTITION BY i.island)
                + sum(coalesce(i.amount, 0)) OVER (
                    PARTITION BY i.island ORDER BY i.seq ROWS UNBOUNDED PRECEDING
                ) AS balance
        FROM islands i
    )
    SELECT
        r.seq,
        r.kind,
        r.entry_date,
        r.title,
        r.store,
        r.expense_id,
        r.amount,
        r.balance,
        -- what the recorded balance says minus what was carried into it
        CASE WHEN r.kind = 'balance'
             THEN r.anchor - lag(r.balance) OVER (ORDER BY r.seq)
        END AS drift
    FROM running r
    -- accumulated ascending, returned descending: newest first is what you want to read
    ORDER BY r.seq DESC
$$;
