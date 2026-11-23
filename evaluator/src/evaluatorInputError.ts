export class EvaluatorInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EvaluatorInputError'
  }
}

export function getEvaluatorErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function isEvaluatorScaleOrLevelError(error: unknown): boolean {
  const message = getEvaluatorErrorMessage(error).trim().toLowerCase()
  return [
    'scale mismatch',
    'encrypted1 and encrypted2 parameter mismatch',
    'scale out of bounds',
  ].includes(message)
}
