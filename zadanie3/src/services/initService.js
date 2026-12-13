import { parse } from 'csv-parse/sync';
import { StatusCodes } from 'http-status-codes';
import { productRepository } from '../repositories/productRepository.js';
import { HttpError } from '../utils/httpError.js';
import { normalizeProductInput } from './productService.js';

const CSV_HEADERS = ['name', 'description', 'unit_price', 'unit_weight', 'category_id'];

function parseCsv(body) {
  if (typeof body !== 'string' || body.trim() === '') {
    throw new HttpError(StatusCodes.BAD_REQUEST, 'Treść CSV jest pusta lub niepoprawna.');
  }

  let records;
  let headers = [];
  try {
    records = parse(body, {
      bom: true,
      columns: (columns) => {
        headers = columns.map((header) => header.trim().toLowerCase());
        return headers;
      },
      skip_empty_lines: true,
      trim: true,
    });
  } catch {
    throw new HttpError(StatusCodes.BAD_REQUEST, 'Niepoprawny format pliku CSV.');
  }

  if (CSV_HEADERS.some((header) => !headers.includes(header))) {
    throw new HttpError(
      StatusCodes.BAD_REQUEST,
      `CSV musi zawierać kolumny: ${CSV_HEADERS.join(', ')}.`
    );
  }

  return records.map((record) => ({
    ...record,
    unit_price: Number(record.unit_price),
    unit_weight: Number(record.unit_weight),
    category_id: Number(record.category_id),
  }));
}

function parseJson(body) {
  const products = Array.isArray(body) ? body : body?.products;
  if (!Array.isArray(products)) {
    throw new HttpError(
      StatusCodes.BAD_REQUEST,
      'Dane JSON muszą być tablicą produktów lub obiektem z polem products.'
    );
  }
  return products;
}

export const initService = {
  async initialize(body, contentType) {
    let rows;
    if (contentType?.includes('csv')) {
      rows = parseCsv(body);
    } else if (contentType?.includes('json')) {
      rows = parseJson(body);
    } else {
      throw new HttpError(
        StatusCodes.UNSUPPORTED_MEDIA_TYPE,
        'Obsługiwane formaty danych to application/json i text/csv.'
      );
    }

    if (rows.length === 0) {
      throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, 'Plik nie zawiera produktów.');
    }

    const seenNames = new Set();
    const products = rows.map((row, index) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          `Produkt w wierszu ${index + 1} ma niepoprawny format.`,
          'products'
        );
      }

      const product = normalizeProductInput(row);
      const normalizedName = product.name.toLocaleLowerCase('pl-PL');
      if (seenNames.has(normalizedName)) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          `Produkt "${product.name}" występuje w pliku więcej niż raz.`,
          'name'
        );
      }
      seenNames.add(normalizedName);
      return product;
    });

    const addedCount = await productRepository.initialize(products);
    return { added_count: addedCount };
  },
};
