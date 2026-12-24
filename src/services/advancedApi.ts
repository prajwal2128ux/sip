/**
 * PlagiCheck Advanced Features API Client
 * Connects directly to Flask /api/v1 endpoints with JWT Bearer + HttpOnly cookie auth.
 */

import {
  Analysis,
  AnalysisVersion,
  BatchJob,
  IntegrityCertificate,
  ResearchPaperItem
} from '../types';
import { getStoredAuthToken, parseJsonResponse } from './dbStore';

const API_BASE = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include'
  });

  const data = await parseJsonResponse(res);
  if (!res.ok || data.success === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

// Feature 2: Research Paper Database
export async function fetchLibraryPapers(q = '', year?: number) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (year) params.set('year', String(year));
  return apiRequest<{ papers: ResearchPaperItem[]; total: number }>(
    `/api/v1/library/papers?${params.toString()}`
  );
}

export async function uploadLibraryPaper(formData: FormData) {
  return apiRequest<{ paper: ResearchPaperItem; message: string }>('/api/v1/library/papers', {
    method: 'POST',
    body: formData
  });
}

export async function deleteLibraryPaper(paperId: number) {
  return apiRequest<{ message: string }>(`/api/v1/library/papers/${paperId}`, {
    method: 'DELETE'
  });
}

// Feature 6: Batch Document Checking
export async function createBatchJob(formData: FormData) {
  return apiRequest<{ batch: BatchJob }>('/api/v1/batches', {
    method: 'POST',
    body: formData
  });
}

export async function fetchBatches() {
  return apiRequest<{ batches: BatchJob[] }>('/api/v1/batches');
}

export async function fetchBatchDetail(batchId: number) {
  return apiRequest<{ batch: BatchJob }>(`/api/v1/batches/${batchId}`);
}

// Feature 8: Teacher Review Dashboard
export async function fetchTeacherSubmissions(filters: {
  student?: string;
  status?: string;
  minSimilarity?: string;
  maxSimilarity?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v && v.trim()) params.set(k, v.trim());
  });
  return apiRequest<{ submissions: Analysis[] }>(`/api/v1/teacher/submissions?${params.toString()}`);
}

export async function fetchTeacherSubmissionDetail(analysisId: number) {
  return apiRequest<{ submission: Analysis }>(`/api/v1/teacher/submissions/${analysisId}`);
}

export async function submitTeacherReview(
  analysisId: number,
  reviewStatus: 'APPROVED' | 'FLAGGED' | 'REVISION_REQUESTED' | 'PENDING_REVIEW',
  feedback: string
) {
  return apiRequest<{ submission: Analysis; message: string }>(
    `/api/v1/teacher/submissions/${analysisId}/review`,
    {
      method: 'POST',
      body: JSON.stringify({ reviewStatus, feedback })
    }
  );
}

// Feature 9: Document History & Version Tracking
export async function fetchAnalysisVersions(analysisId: number) {
  return apiRequest<{ versions: AnalysisVersion[] }>(`/api/v1/analyses/${analysisId}/versions`);
}

export async function compareAnalysisVersions(v1: number, v2: number) {
  return apiRequest<{
    comparison: {
      v1: { id: number; title: string; versionNumber: number; similarityPercentage: number; wordCount: number };
      v2: { id: number; title: string; versionNumber: number; similarityPercentage: number; wordCount: number };
      similarityDelta: number;
      diffLines: string[];
    };
  }>(`/api/v1/analyses/compare?v1=${v1}&v2=${v2}`);
}

// Feature 10: Integrity Certificate Generation & Verification
export async function generateIntegrityCertificate(analysisId: number) {
  return apiRequest<{ certificate: IntegrityCertificate }>('/api/v1/certificates/generate', {
    method: 'POST',
    body: JSON.stringify({ analysisId })
  });
}

export async function verifyIntegrityCertificate(code: string) {
  return apiRequest<{ verified: boolean; certificate: IntegrityCertificate }>(
    `/api/v1/certificates/verify/${encodeURIComponent(code.trim())}`
  );
}

export async function fetchAnalysisByIdApi(analysisId: number) {
  return apiRequest<{ analysis: Analysis }>(`/api/v1/analyses/${analysisId}`);
}
