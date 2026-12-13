import { StatusCodes } from 'http-status-codes';
import { HttpError, sendProblem } from '../utils/httpError.js';

export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return sendProblem(res, err.status, err.detail, err.field);
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendProblem(res, StatusCodes.BAD_REQUEST, 'Niepoprawna składnia JSON w treści żądania.');
  }

  console.error(err);
  return sendProblem(
    res,
    StatusCodes.INTERNAL_SERVER_ERROR,
    'Wystąpił nieoczekiwany błąd serwera.'
  );
}