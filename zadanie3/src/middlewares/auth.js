import jwt from 'jsonwebtoken';
import { StatusCodes } from 'http-status-codes';
import { HttpError, sendProblem } from '../utils/httpError.js';

const VALID_ROLES = new Set(['KLIENT', 'PRACOWNIK']);

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new HttpError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Uwierzytelnianie nie jest poprawnie skonfigurowane na serwerze.'
    );
  }
  return secret;
}

export function authenticate(req, res, next) {
  const authorization = req.get('authorization');
  if (!authorization || !authorization.startsWith('Bearer ')) {
    return sendProblem(res, StatusCodes.UNAUTHORIZED, 'Wymagany jest token Bearer.');
  }

  try {
    const payload = jwt.verify(authorization.slice(7), getJwtSecret());
    const userId = Number(payload.sub);
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !VALID_ROLES.has(payload.role) ||
      typeof payload.login !== 'string'
    ) {
      return sendProblem(res, StatusCodes.UNAUTHORIZED, 'Token jest nieprawidłowy.');
    }

    req.auth = {
      id: userId,
      login: payload.login,
      username: payload.username,
      email: payload.email,
      role: payload.role,
    };
    return next();
  } catch (error) {
    if (error instanceof HttpError) {
      return sendProblem(res, error.status, error.detail, error.field);
    }
    return sendProblem(res, StatusCodes.UNAUTHORIZED, 'Token jest nieprawidłowy lub wygasł.');
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      return sendProblem(res, StatusCodes.UNAUTHORIZED, 'Wymagane jest uwierzytelnienie.');
    }
    if (!roles.includes(req.auth.role)) {
      return sendProblem(res, StatusCodes.FORBIDDEN, 'Brak uprawnień do wykonania tej operacji.');
    }
    return next();
  };
}
