/** Error carrying a stable HTTP status/code and a human-readable, actionable message. */
export class StudioError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'StudioError';
    this.code = code;
    this.status = status;
  }
}

export function asStudioError(error) {
  if (error instanceof StudioError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new StudioError('internal-error', `操作失败：${message}`, 500);
}
