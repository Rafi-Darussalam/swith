export class OrderDomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    httpStatus: number,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "OrderDomainError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}
