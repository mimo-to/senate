
export interface ApiError {
    code: string;
    message: string;
}

export enum ErrorCode {
    // Client/Request Errors
    MISSING_API_KEY = 'MISSING_API_KEY',
    INVALID_REQUEST = 'INVALID_REQUEST',

    // App/Logic Errors
    PHASE_BOUNDARY_VIOLATION = 'PHASE_BOUNDARY_VIOLATION',
    ABORTED = 'ABORTED',
    MISSING_DATA = 'MISSING_DATA',
    GLOBAL_FAIL = 'GLOBAL_FAIL',

    // Upstream/OpenRouter Errors
    OPENROUTER_ERROR = 'OPENROUTER_ERROR',
    PROVIDER_ERROR = 'PROVIDER_ERROR',
    TIMEOUT = 'TIMEOUT',

    // Catch-all
    INTERNAL_ERROR = 'INTERNAL_ERROR',
    UNKNOWN_ERROR = 'UNKNOWN_ERROR',
    NETWORK_ERROR = 'NETWORK_ERROR'
}

export interface ChatRequest {
    model: string;
    prompt: string;
}

export interface MultiChatRequest {
    models: string[];
    prompt: string;
}

export interface MultiChatResponse {
    requestId: string;
    order: string[];
    responses: Record<string, ModelResponse>;
}

export interface ModelResponse {
    status: 'success' | 'error';
    text?: string;
    error?: ApiError;
}

// Phase 4: Evaluation
export interface EvaluateRequest {
    responses: Record<string, string>; // modelId -> text
    evaluators: string[]; // modelIds of judges
}

export interface EvaluatorResult {
    id: string; // Judge Model ID
    status: 'valid' | 'invalid' | 'error';
    reason?: string;
    scores?: Record<string, number>; // Alias -> Score
    top2?: string[]; // Aliases
    winner?: string; // Alias
}

export interface EvaluateResponse {
    perEvaluator: Record<string, EvaluatorResult>;
    final: {
        scores: Record<string, number>;
        votes: Record<string, number>; // Alias -> Vote Count
        ranking: string[]; // Aliases ordered by rank
        top2: string[];
        winner: string;
    };
    aliasMap: Record<string, string>; // Alias (A) -> ModelID
}

// Phase 6: Synthesis
export interface SynthesizeRequest {
    primary: string;
    secondary: string;
    synthModel: { id: string, provider: string };
    keyring: Record<string, string>;
}

export interface SynthesizeResponse {
    status: 'success' | 'error';
    finalAnswer?: string;
    fallback?: boolean;
    fallbackReason?: string;
    fallbackSource?: 'primary' | 'secondary' | 'none';
    error?: ApiError;
}
