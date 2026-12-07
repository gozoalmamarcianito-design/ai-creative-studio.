export type AIErrorCode =
  | "NOT_CONFIGURED"
  | "AUTH"
  | "RATE_LIMITED"
  | "CONTENT_POLICY"
  | "INVALID_REQUEST"
  | "UNSUPPORTED"
  | "TIMEOUT"
  | "PROVIDER_ERROR";

export class AIError extends Error {
  constructor(
    public code: AIErrorCode,
    message: string,
    public retryable = false,
    public provider?: string,
  ) {
    super(message);
    this.name = "AIError";
  }
}

const USER_MESSAGES: Record<AIErrorCode, string> = {
  NOT_CONFIGURED: "El proveedor de IA no está configurado.",
  AUTH: "La clave API del proveedor no es válida o no tiene permisos.",
  RATE_LIMITED: "El proveedor de IA está limitando las solicitudes. Inténtalo más tarde.",
  CONTENT_POLICY: "La solicitud fue rechazada por las políticas de contenido del proveedor.",
  INVALID_REQUEST: "El proveedor rechazó la solicitud.",
  UNSUPPORTED: "Esta operación no está disponible con el proveedor elegido.",
  TIMEOUT: "El proveedor tardó demasiado en responder.",
  PROVIDER_ERROR: "El proveedor de IA devolvió un error.",
};

export function userMessage(e: AIError): string {
  // Para errores de solicitud se muestra el detalle del proveedor (ya sin datos sensibles).
  if (e.code === "INVALID_REQUEST" || e.code === "CONTENT_POLICY" || e.code === "NOT_CONFIGURED" || e.code === "UNSUPPORTED") {
    return `${USER_MESSAGES[e.code]} ${e.message}`.trim();
  }
  return USER_MESSAGES[e.code];
}
