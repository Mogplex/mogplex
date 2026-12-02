import { describe, expect, it } from "vitest";
import {
  averageFinishedRun,
  parseFlowRunActivityRow,
  summarizeFlowRunActivity,
} from "./run-activity";

const NOW = Date.parse("2026-12-01T12:00:00.000Z");
const hoursAgo = (hours: number) =>
  new Date(NOW - hours * 60 * 60 * 1000).toISOString();

describe("summarizeFlowRunActivity", () => {
  it("should bucket runs into seven 24h windows, newest last, counting failures", () => {
    const activity = summarizeFlowRunActivity(
      [
        { status: "success", started_at: hoursAgo(1) },
        { status: "failed", started_at: hoursAgo(2) },
        { status: "success", started_at: hoursAgo(30) },
        { status: "failed", created_at: hoursAgo(6 * 24 + 5) },
      ],
      NOW
    );

    expect(activity.runs_7d).toEqual([
      { total: 1, failed: 1 },
      { total: 0, failed: 0 },
      { total: 0, failed: 0 },
      { total: 0, failed: 0 },
      { total: 0, failed: 0 },
      { total: 1, failed: 0 },
      { total: 2, failed: 1 },
    ]);
  });

  it("should ignore runs older than seven days, in the future, or without a timestamp", () => {
    const activity = summarizeFlowRunActivity(
      [
        { status: "failed", started_at: hoursAgo(7 * 24 + 1), cost_usd: 4 },
        { status: "success", started_at: hoursAgo(-2), cost_usd: 4 },
        { status: "success", cost_usd: 4 },
      ],
      NOW
    );

    expect(activity.runs_7d.every((day) => day.total === 0)).toBe(true);
    expect(activity.cost_7d_usd).toBe(0);
    expect(activity.avg_cost_per_run_usd).toBeNull();
  });

  it("should total spend and average cost and duration over finished runs with recorded values", () => {
    const activity = summarizeFlowRunActivity(
      [
        {
          status: "success",
          started_at: hoursAgo(1),
          cost_usd: "0.20",
          duration_ms: 60_000,
        },
        {
          status: "failed",
          started_at: hoursAgo(2),
          cost_usd: 0.1,
          duration_ms: "30000",
        },
        {
          status: "running",
          started_at: hoursAgo(3),
          cost_usd: 0.05,
          duration_ms: 1,
        },
        {
          status: "success",
          started_at: hoursAgo(4),
          cost_usd: null,
          duration_ms: null,
        },
      ],
      NOW
    );

    expect(activity.cost_7d_usd).toBeCloseTo(0.35);
    expect(activity.avg_cost_per_run_usd).toBeCloseTo(0.15);
    expect(activity.avg_duration_ms).toBe(45_000);
  });
});

describe("averageFinishedRun", () => {
  it("should return nulls when no finished run recorded a value", () => {
    expect(
      averageFinishedRun([
        { status: "running", cost_usd: 1, duration_ms: 10 },
        { status: "success", cost_usd: null, duration_ms: -5 },
      ])
    ).toEqual({ costUsd: null, durationMs: null });
  });
});

describe("parseFlowRunActivityRow", () => {
  it("should read the database aggregate, including numerics sent as strings", () => {
    expect(
      parseFlowRunActivityRow({
        runs_7d: [
          { total: 0, failed: 0 },
          { total: 0, failed: 0 },
          { total: 0, failed: 0 },
          { total: 1, failed: 0 },
          { total: 0, failed: 0 },
          { total: 0, failed: 0 },
          { total: 2, failed: 1 },
        ],
        cost_7d_usd: "0.60000000",
        avg_cost_per_run_usd: "0.2",
        avg_duration_ms: 45_000,
      })
    ).toEqual({
      runs_7d: [
        { total: 0, failed: 0 },
        { total: 0, failed: 0 },
        { total: 0, failed: 0 },
        { total: 1, failed: 0 },
        { total: 0, failed: 0 },
        { total: 0, failed: 0 },
        { total: 2, failed: 1 },
      ],
      cost_7d_usd: 0.6,
      avg_cost_per_run_usd: 0.2,
      avg_duration_ms: 45_000,
    });
  });

  it("should fall back to an empty week when the row is missing or malformed", () => {
    const empty = {
      runs_7d: Array.from({ length: 7 }, () => ({ total: 0, failed: 0 })),
      cost_7d_usd: 0,
      avg_cost_per_run_usd: null,
      avg_duration_ms: null,
    };
    expect(parseFlowRunActivityRow(undefined)).toEqual(empty);
    expect(
      parseFlowRunActivityRow({
        runs_7d: [{ total: "x" }],
        cost_7d_usd: null,
        avg_cost_per_run_usd: null,
        avg_duration_ms: null,
      })
    ).toEqual(empty);
  });
});
