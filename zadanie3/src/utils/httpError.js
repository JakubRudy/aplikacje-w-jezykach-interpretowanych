import { getReasonPhrase } from 'http-status-codes';

export class HttpError extends Error {
  constructor(status, detail, field = undefined) {
    super(detail);
    this.name = 'HttpError';
    this.status = status;
    this.detail = detail;
    this.field = field;
  }
}

export function sendProblem(res, status, detail, field = undefined) {
  const body = {
    type: 'about:blank',
    title: getReasonPhrase(status),
    status,
    detail,
  };
  if (field) {
    body.field = field;
  }
  return res.status(status).type('application/problem+json').json(body);
}