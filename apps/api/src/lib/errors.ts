import type { ApiErrorPayload } from "@orbis/shared";
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from "fastify-type-provider-zod";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
) {
  if (statusCode === 401) {
    void reply.header("WWW-Authenticate", "Bearer");
  }

  const payload: ApiErrorPayload = {
    error: {
      code,
      message,
      requestId: request.id,
    },
  };

  return reply.status(statusCode).send(payload);
}

export function registerErrorHandling(app: FastifyInstance) {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return sendError(request, reply, error.statusCode, error.code, error.message);
    }

    if (hasZodFastifySchemaValidationErrors(error)) {
      return sendError(
        request,
        reply,
        400,
        "VALIDATION_ERROR",
        "Los datos enviados no son válidos.",
      );
    }

    if (error instanceof ZodError) {
      return sendError(
        request,
        reply,
        400,
        "VALIDATION_ERROR",
        "Los datos enviados no son válidos.",
      );
    }

    if (isResponseSerializationError(error)) {
      request.log.error({ err: error }, "Response serialization failed");
      return sendError(request, reply, 500, "INTERNAL_ERROR", "Error interno del servidor.");
    }

    if (error.statusCode === 429) {
      return sendError(
        request,
        reply,
        429,
        "RATE_LIMITED",
        "Demasiadas solicitudes. Intenta de nuevo más tarde.",
      );
    }

    if (error.statusCode && error.statusCode < 500) {
      return sendError(
        request,
        reply,
        error.statusCode,
        "REQUEST_ERROR",
        "No se pudo procesar la solicitud.",
      );
    }

    request.log.error({ err: error }, "Unhandled error");
    return sendError(request, reply, 500, "INTERNAL_ERROR", "Error interno del servidor.");
  });

  app.setNotFoundHandler((request, reply) =>
    sendError(request, reply, 404, "NOT_FOUND", "Recurso no encontrado."),
  );
}
