/**
 * PlagiCheck - Shared Types and Interfaces
 * Matches MySQL Schema and NLP Similarity Engine Output
 */

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  institution: string;
  createdAt: string;
}

export interface LoginOtpChallenge {
  requiresOtp: true;
  tempToken: string;
  maskedEmail: string;
  expiresInSeconds?: number;
  devOtp?: string;
  message?: string;
}

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH';
export type MatchType = 'VERBATIM' | 'PARAPHRASE' | 'ORIGINAL';

export interface TextMatchSpan {
  id: string;
  sentenceIndex: number;
  text: string;
  cleanText: string;
  startIndex: number;
  endIndex: number;
  similarityScore: number; // 0 to 100
  matchType: MatchType;
  matchedSourceIndex?: number;
  sourceName?: string;
  sourceUrl?: string;
  matchedSourceExcerpt?: string;
  sourceCategory?: 'research_paper' | 'research_library' | 'web' | 'database';
  isResearchPaper?: boolean;
  isAiPattern?: boolean;
  aiScore?: number; // 0 to 100% sentence-level AI score
  pageNumber?: number;
}

export interface AiAnalysisDetail {
  status?: 'COMPLETED' | 'INCONCLUSIVE';
  aiProbabilityPercentage: number | null;
  humanPercentage: number | null;
  verdict: string;
  uncertaintyNotice: string;
  flaggedPassages: { sentenceIndex: number; text: string; aiScore: number; reason: string }[];
  patternsDetected: { metric: string; value: string; interpretation: string }[];
}

export interface CitationAnalysis {
  formatDetected: string;
  inTextCitationsCount: number;
  referencesCount: number;
  missingReferences: { citation: string; format: string; reason: string }[];
  uncitedReferences: { entry: string; format: string; reason: string }[];
  potentiallyMissingCitations: { sentenceIndex: number; excerpt: string; reason: string }[];
  issues: { severity: string; type: string; message: string }[];
  suggestions: string[];
  consistencyScore: number;
}

export interface HeatmapData {
  wordsPerPage: number;
  totalPages: number;
  pages: {
    pageNumber: number;
    totalWords: number;
    matchedWords: number;
    verbatimWords: number;
    paraphraseWords: number;
    similarityPercentage: number;
  }[];
  legend: { category: string; label: string; color: string }[];
}

export interface SourceComparison {
  sourceIndex: number;
  sourceName: string;
  sourceUrl: string;
  matchPercentage: number;
  sourceCategory: string;
  accentColor: string;
  sourceDocumentText: string;
  matchedPairs: {
    sentenceIndex: number;
    uploadedText: string;
    sourceExcerpt: string;
    similarityScore: number;
    matchType: string;
  }[];
}

export interface ResearchPaperItem {
  id: number;
  title: string;
  authors: string;
  publicationYear?: number | null;
  journal?: string | null;
  doi?: string | null;
  fileHash: string;
  wordCount: number;
  uploadedBy?: number | null;
  createdAt: string;
}

export interface BatchItem {
  id: number;
  batchId: number;
  fileName: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  analysisId?: number | null;
  similarityPercentage?: number | null;
  errorMessage?: string | null;
  createdAt: string;
}

export interface BatchJob {
  id: number;
  userId: number;
  title: string;
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  status: 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  createdAt: string;
  items: BatchItem[];
}

export interface IntegrityCertificate {
  id: number;
  analysisId: number;
  userId: number;
  certificateCode: string;
  documentTitle: string;
  ownerName: string;
  ownerEmail: string;
  similarityPercentage: number;
  originalityPercentage: number;
  aiProbabilityPercentage: number;
  scopeDisclaimer: string;
  issuedAt: string;
}

export interface AnalysisVersion {
  id: number;
  title: string;
  versionNumber: number;
  similarityPercentage: number;
  similarityDelta: number;
  aiProbabilityPercentage: number;
  wordCount: number;
  reviewStatus: string;
  createdAt: string;
}

export interface ResearchPassageMatch {
  sentenceIndex: number;
  uploadedText: string;
  originalPassage: string;
  similarityScore: number;
  matchType: 'VERBATIM' | 'PARAPHRASE';
}

export interface ResearchPaperMatch {
  title: string;
  authors: string[];
  publicationYear?: number | null;
  venue?: string;
  doi?: string | null;
  sourceUrl: string;
  provider: string;
  comparisonScope?: 'full_text' | 'abstract_only';
  similarityPercentage: number;
  matchedText: string;
  originalText: string;
  matchedPassages: ResearchPassageMatch[];
}

export interface ResearchSourceStatus {
  provider: string;
  status: 'checked' | 'rate_limited' | 'unavailable' | 'disabled' | 'error';
  papersChecked: number;
  message: string;
}

export interface AnalysisSource {
  id: number;
  analysisId: number;
  sourceName: string;
  sourceUrl: string;
  matchedText: string;
  matchPercentage: number;
  matchedPhrasesCount: number;
  sourceCategory?: 'research_paper' | 'web' | 'database';
  searchEngine?: string; // 'Research Paper API' | 'Wikipedia Live API' | 'DuckDuckGo Search' | 'Crossref Academic DOI' | 'Open Library'
}

export interface Analysis {
  id: number;
  userId: number;
  title: string;
  submittedText: string;
  wordCount: number;
  characterCount: number;
  sentenceCount: number;
  similarityPercentage: number;
  exactMatchPercentage?: number;
  paraphrasedMatchPercentage?: number;
  researchPaperSimilarity?: number;
  webSimilarity?: number;
  databaseSimilarity?: number;
  matchingSourcesCount?: number;
  sourcesCheckedCount?: number;
  fullTextPapersCount?: number;
  verificationStatus?: 'MATCH_FOUND' | 'PARTIAL_MATCH' | 'NO_MATCH_IN_CHECKED_SOURCES' | 'UNVERIFIED_SOURCE_UNAVAILABLE';
  originalityPercentage: number;
  aiProbabilityPercentage: number; // 0 to 100% AI/ChatGPT detection
  humanPercentage?: number; // 0 to 100% Human authored
  aiVerdict: string; // e.g. "High AI Probability (Likely ChatGPT Generated)"
  riskLevel: RiskLevel;
  processingTimeMs: number;
  createdAt: string;
  sources: AnalysisSource[];
  matches: TextMatchSpan[];
  researchPaperMatches?: ResearchPaperMatch[];
  researchSourceStatuses?: ResearchSourceStatus[];
  papersCheckedCount?: number;
  parentAnalysisId?: number | null;
  versionNumber?: number;
  reviewStatus?: 'PENDING_REVIEW' | 'APPROVED' | 'FLAGGED' | 'REVISION_REQUESTED';
  teacherFeedback?: string | null;
  reviewedAt?: string | null;
  reportCode?: string;
  aiAnalysis?: AiAnalysisDetail;
  citationAnalysis?: CitationAnalysis;
  heatmapData?: HeatmapData;
  sourceComparisons?: SourceComparison[];
  studentName?: string;
  studentEmail?: string;
}

export interface PlagiarismReport {
  id: number;
  analysisId: number;
  reportCode: string;
  summaryText: string;
  reportData: {
    analysis: Analysis;
    sources: AnalysisSource[];
    matches: TextMatchSpan[];
    findingsSummary: string;
    methodology: string;
    verbatimCount: number;
    paraphraseCount: number;
    originalCount: number;
  };
  createdAt: string;
}

export interface DashboardStats {
  totalChecks: number;
  averageSimilarity: number;
  reportsGenerated: number;
  documentsChecked: number;
  recentChecks: Analysis[];
}

export interface NLPAnalysisResult {
  similarityPercentage: number;
  exactMatchPercentage?: number;
  paraphrasedMatchPercentage?: number;
  researchPaperSimilarity?: number;
  webSimilarity?: number;
  databaseSimilarity?: number;
  matchingSourcesCount?: number;
  sourcesCheckedCount?: number;
  fullTextPapersCount?: number;
  verificationStatus?: 'MATCH_FOUND' | 'PARTIAL_MATCH' | 'NO_MATCH_IN_CHECKED_SOURCES' | 'UNVERIFIED_SOURCE_UNAVAILABLE';
  originalityPercentage: number;
  aiProbabilityPercentage: number;
  humanPercentage: number;
  aiVerdict: string;
  riskLevel: RiskLevel;
  wordCount: number;
  characterCount: number;
  sentenceCount: number;
  processingTimeMs: number;
  sources: AnalysisSource[];
  matches: TextMatchSpan[];
  researchPaperMatches?: ResearchPaperMatch[];
  researchSourceStatuses?: ResearchSourceStatus[];
  papersCheckedCount?: number;
  findingsSummary: string;
  methodology: string;
}

export interface RegisterOtpChallenge {
  requiresOtp: true;
  tempToken: string;
  maskedEmail: string;
  expiresInSeconds?: number;
  devOtp?: string;
  message?: string;
}

export interface ForgotPasswordChallenge {
  tempToken: string;
  maskedEmail: string;
  devOtp?: string;
  message?: string;
}

export interface RecoveryCode {
  codes: string[]; // shown only once
}

export type PageRoute =
  | 'home'
  | 'features'
  | 'pricing'
  | 'about'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'checker'
  | 'analysis-progress'
  | 'result'
  | 'detailed-report'
  | 'reports'
  | 'history'
  | 'profile'
  | 'subscription'
  | 'forgot-password'
  | 'account-security'
  | 'research-library'
  | 'batch-check'
  | 'teacher-review'
  | 'verify-certificate';
