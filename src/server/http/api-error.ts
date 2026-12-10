import { NextRequest } from 'next/server';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

export async function parseJsonBody<T = unknown>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Corpo da requisição vazio ou JSON inválido.');
  }
}

export function handleApiError(error: unknown, requestId: string) {
  if (error instanceof ApiError) {
    return Response.json(
      {
        status: error.status,
        code: error.code,
        message: error.message,
        details: error.details,
        requestId,
        timestamp: new Date().toISOString(),
      },
      { status: error.status }
    );
  }

  console.error(
    JSON.stringify({
      level: 'ERROR',
      requestId,
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString(),
    })
  );

  return Response.json(
    {
      status: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno ao processar a solicitação.',
      requestId,
      timestamp: new Date().toISOString(),
    },
    { status: 500 }
  );
}
