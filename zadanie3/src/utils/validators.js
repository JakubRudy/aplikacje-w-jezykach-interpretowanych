import { StatusCodes } from 'http-status-codes';
import { HttpError } from './httpError.js';

export function parsePositiveIntId(rawValue, fieldName = 'id', entityLabel = 'zasobu') {
  const id = Number(rawValue);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(
      StatusCodes.BAD_REQUEST,
      `Niepoprawny identyfikator ${entityLabel}.`,
      fieldName
    );
  }
  return id;
}

export function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  return trimmed.length > 0 && trimmed.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isValidPhone(phone) {
  if (typeof phone !== 'string') return false;
  const trimmed = phone.trim();
  if (trimmed.length === 0 || trimmed.length > 30) return false;
  if (!/^\+?[0-9\s\-()]+$/.test(trimmed)) return false;
  const digitsCount = (trimmed.match(/\d/g) || []).length;
  return digitsCount >= 7 && digitsCount <= 15;
}