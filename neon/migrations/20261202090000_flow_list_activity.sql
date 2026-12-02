-- The automations list summarizes each automation's last seven days of runs
-- (the run bars, spend, and averages) and its failures in the last 24 hours.
-- It used to read every job run in that window into the app and count there.
-- This function counts in the database and returns one row per automation,
-- plus the ids of the rows the list still reads in full: the latest run by
-- creation, the latest run in the window, and the latest dispatch event with
-- a pressure reason.
--
-- The windows match lib/flows/run-activity.ts and lib/job-runs.ts exactly:
-- a run happens at coalesce(started_at, created_at); a run is in day bucket
-- floor((p_now - happened_at) / 24h) when that is 0..6; future runs add no
-- bar but do count as a failure in the last 24 hours. Fixed-length hours keep
-- the windows independent of the session time zone.
CREATE OR REPLACE FUNCTION public.flow_list_activity(
  p_flow_ids UUID[],
  p_now TIMESTAMPTZ
)
RETURNS TABLE (
  flow_id UUID,
  runs_7d JSONB,
  cost_7d_usd NUMERIC,
  avg_cost_per_run_usd NUMERIC,
  avg_duration_ms DOUBLE PRECISION,
  failed_24h INTEGER,
  latest_run_id UUID,
  latest_window_run_id UUID,
  latest_reason_event_id UUID
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH requested AS (
    SELECT DISTINCT requested_flow.id
    FROM unnest(p_flow_ids) AS requested_flow(id)
    WHERE requested_flow.id IS NOT NULL
  ),
  window_runs AS MATERIALIZED (
    SELECT
      run.id,
      run.flow_id,
      run.status,
      run.cost_usd,
      run.duration_ms,
      coalesce(run.started_at, run.created_at) AS happened_at
    FROM public.job_runs run
    WHERE run.flow_id = ANY (p_flow_ids)
      AND (
        run.created_at >= p_now - INTERVAL '168 hours'
        OR run.started_at >= p_now - INTERVAL '168 hours'
      )
  ),
  in_window AS (
    SELECT
      window_run.*,
      floor(extract(epoch FROM (p_now - window_run.happened_at)) / 86400)::INTEGER
        AS days_ago
    FROM window_runs window_run
    WHERE window_run.happened_at <= p_now
      AND window_run.happened_at > p_now - INTERVAL '168 hours'
  ),
  day_counts AS (
    SELECT
      requested.id AS flow_id,
      day.days_ago,
      count(in_window.id)::INTEGER AS total,
      count(in_window.id) FILTER (WHERE in_window.status = 'failed')::INTEGER
        AS failed
    FROM requested
    CROSS JOIN generate_series(0, 6) AS day(days_ago)
    LEFT JOIN in_window
      ON in_window.flow_id = requested.id
     AND in_window.days_ago = day.days_ago
    GROUP BY requested.id, day.days_ago
  ),
  days AS (
    SELECT
      day_counts.flow_id,
      jsonb_agg(
        jsonb_build_object('total', day_counts.total, 'failed', day_counts.failed)
        ORDER BY day_counts.days_ago DESC
      ) AS runs_7d
    FROM day_counts
    GROUP BY day_counts.flow_id
  ),
  totals AS (
    SELECT
      in_window.flow_id,
      coalesce(sum(in_window.cost_usd), 0) AS cost_7d_usd,
      avg(in_window.cost_usd) FILTER (
        WHERE in_window.status IN ('success', 'failed')
          AND in_window.cost_usd IS NOT NULL
      ) AS avg_cost_per_run_usd,
      avg(in_window.duration_ms) FILTER (
        WHERE in_window.status IN ('success', 'failed')
          AND in_window.duration_ms >= 0
      )::DOUBLE PRECISION AS avg_duration_ms
    FROM in_window
    GROUP BY in_window.flow_id
  ),
  failures AS (
    SELECT window_run.flow_id, count(*)::INTEGER AS failed_24h
    FROM window_runs window_run
    WHERE window_run.status = 'failed'
      AND window_run.happened_at >= p_now - INTERVAL '24 hours'
    GROUP BY window_run.flow_id
  ),
  latest_window AS (
    SELECT DISTINCT ON (window_run.flow_id)
      window_run.flow_id,
      window_run.id
    FROM window_runs window_run
    ORDER BY window_run.flow_id, window_run.happened_at DESC NULLS LAST, window_run.id
  )
  SELECT
    requested.id AS flow_id,
    days.runs_7d,
    coalesce(totals.cost_7d_usd, 0) AS cost_7d_usd,
    totals.avg_cost_per_run_usd,
    totals.avg_duration_ms,
    coalesce(failures.failed_24h, 0) AS failed_24h,
    (
      SELECT latest_run.id
      FROM public.job_runs latest_run
      WHERE latest_run.flow_id = requested.id
      ORDER BY latest_run.created_at DESC
      LIMIT 1
    ) AS latest_run_id,
    latest_window.id AS latest_window_run_id,
    (
      SELECT latest_event.id
      FROM public.automation_dispatch_events latest_event
      WHERE latest_event.flow_id = requested.id
        AND latest_event.reason IS NOT NULL
      ORDER BY latest_event.created_at DESC
      LIMIT 1
    ) AS latest_reason_event_id
  FROM requested
  JOIN days ON days.flow_id = requested.id
  LEFT JOIN totals ON totals.flow_id = requested.id
  LEFT JOIN failures ON failures.flow_id = requested.id
  LEFT JOIN latest_window ON latest_window.flow_id = requested.id;
$$;

REVOKE ALL ON FUNCTION public.flow_list_activity(UUID[], TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.flow_list_activity(UUID[], TIMESTAMPTZ) TO service_role;
-- Native Neon installations do not have the legacy browser roles.
DO $$
DECLARE client_role TEXT;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = client_role) THEN
      EXECUTE format(
        'REVOKE ALL ON FUNCTION public.flow_list_activity(UUID[], TIMESTAMPTZ) FROM %I',
        client_role
      );
    END IF;
  END LOOP;
END;
$$;
