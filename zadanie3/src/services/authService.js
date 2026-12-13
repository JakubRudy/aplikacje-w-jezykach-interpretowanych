import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { StatusCodes } from 'http-status-codes';
import { userRepository } from '../repositories/userRepository.js';
import { HttpError } from '../utils/httpError.js';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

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

export const authService = {
  async login(payload) {
    const { login, password } = payload;
    if (
      typeof login !== 'string' ||
      login.trim() === '' ||
      typeof password !== 'string' ||
      password.length === 0
    ) {
      throw new HttpError(StatusCodes.BAD_REQUEST, 'Wymagane są pola login i password.');
    }

    const user = await userRepository.findByLogin(login.trim());
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(StatusCodes.UNAUTHORIZED, 'Nieprawidłowy login lub hasło.');
    }

    const token = jwt.sign(
      {
        login: user.login,
        username: user.username,
        email: user.email,
        role: user.role.name,
      },
      getJwtSecret(),
      { subject: String(user.id), expiresIn: TOKEN_LIFETIME_SECONDS }
    );

    return {
      token,
      token_type: 'Bearer',
      expires_in: TOKEN_LIFETIME_SECONDS,
    };
  },
};
