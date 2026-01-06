export interface ApiError {
    error: {
        code: string;
        message: string;
    };
}

export interface ChatRequest {
    model: string;
    prompt: string;
}
