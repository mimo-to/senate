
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

export interface ModelResponse {
    status: 'success' | 'error';
    text?: string;
    error?: ApiError;
}

export interface MultiChatResponse {
    requestId: string;
    order: string[];
    responses: Record<string, ModelResponse>;
}
