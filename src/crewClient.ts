/**
 * Crew AI Studio — REST client for Flask backend.
 * Base URL from config: crew-ai.backendUrl (or Che auto-detect).
 */

import axios, { type AxiosInstance } from "axios";
import * as vscode from "vscode";

export interface JobSummary {
  id: string;
  vision: string;
  status: string;
  progress: number;
  current_phase: string;
  created_at: string;
}

export interface MigrationIssue {
  id: string;
  job_id: string;
  migration_id: string;
  title: string;
  severity: string;
  effort: string;
  files: string;
  description: string;
  migration_hint: string;
  status: string;
  error: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface MigrationSummary {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
  skipped: number;
}

export interface MigrationStatus {
  job_id: string;
  summary: MigrationSummary;
  issues: MigrationIssue[];
}

export interface MigrationFileChange {
  path: string;
  change_type: string;
  insertions: number;
  deletions: number;
}

export interface MigrationChanges {
  job_id: string;
  baseline_commit: string;
  head_commit: string;
  total_files: number;
  total_insertions: number;
  total_deletions: number;
  files: MigrationFileChange[];
}

function getBaseUrl(): string {
  const config = vscode.workspace.getConfiguration("crew-ai");
  const autoChe = config.get<boolean>("autoDetectChe", true);
  if (autoChe) {
    const cheApi = process.env.CHE_API ?? process.env.DEVWORKSPACE_NAMESPACE;
    if (cheApi) {
      const host = process.env.BACKEND_SERVICE_HOST ?? "backend";
      const port = process.env.BACKEND_SERVICE_PORT ?? "8080";
      return `http://${host}:${port}`;
    }
  }
  return config.get<string>("backendUrl", "http://localhost:8080").replace(/\/$/, "");
}

function client(): AxiosInstance {
  return axios.create({
    baseURL: getBaseUrl(),
    headers: { "Content-Type": "application/json" },
    timeout: 60000,
  });
}

export async function getJobs(): Promise<JobSummary[]> {
  const { data } = await client().get<{ jobs: JobSummary[] }>("/api/jobs");
  return data.jobs;
}

export async function getJob(jobId: string) {
  const { data } = await client().get(`/api/jobs/${jobId}`);
  return data;
}

export async function createJob(vision: string, backend?: string) {
  const { data } = await client().post("/api/jobs", { vision, backend });
  return data;
}

export async function getMigrationStatus(jobId: string): Promise<MigrationStatus> {
  const { data } = await client().get<MigrationStatus>(`/api/jobs/${jobId}/migration`);
  return data;
}

export async function startMigration(
  jobId: string,
  migrationGoal: string,
  migrationNotes?: string
) {
  const { data } = await client().post(`/api/jobs/${jobId}/migrate`, {
    migration_goal: migrationGoal,
    migration_notes: migrationNotes ?? undefined,
  });
  return data;
}

export async function getMigrationChanges(jobId: string): Promise<MigrationChanges | null> {
  try {
    const { data } = await client().get<MigrationChanges>(`/api/jobs/${jobId}/migration/changes`);
    return data;
  } catch {
    return null;
  }
}

export async function refineJob(
  jobId: string,
  prompt: string,
  filePath?: string
): Promise<{ status: string; message?: string; refinement_id?: string }> {
  const { data } = await client().post(`/api/jobs/${jobId}/refine`, {
    prompt,
    file_path: filePath,
  });
  return data;
}

export async function getHealth(): Promise<{ status: string }> {
  const { data } = await client().get<{ status: string }>("/health");
  return data;
}

export function getBackendUrl(): string {
  return getBaseUrl();
}
