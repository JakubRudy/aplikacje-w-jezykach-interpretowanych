import { StatusCodes } from 'http-status-codes';
import { productRepository } from '../repositories/productRepository.js';
import { categoryRepository } from '../repositories/categoryRepository.js';
import { HttpError } from '../utils/httpError.js';
import { parsePositiveIntId } from '../utils/validators.js';

function formatProduct(product) {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    unit_price: product.unitPrice,
    unit_weight: product.unitWeight,
    category_id: product.categoryId,
    ...(product.category && { category_name: product.category.name }),
  };
}

function validateProductFields({ name, description, unit_price, unit_weight, category_id }) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, 'Nazwa produktu nie może być pusta.', 'name');
  }
  if (typeof description !== 'string' || description.trim() === '') {
    throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, 'Opis produktu nie może być pusty.', 'description');
  }
  if (typeof unit_price !== 'number' || Number.isNaN(unit_price) || unit_price <= 0) {
    throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, 'Cena produktu musi być większa od zera.', 'unit_price');
  }
  if (typeof unit_weight !== 'number' || Number.isNaN(unit_weight) || unit_weight <= 0) {
    throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, 'Waga produktu musi być większa od zera.', 'unit_weight');
  }
  if (!Number.isInteger(category_id) || category_id <= 0) {
    throw new HttpError(
      StatusCodes.UNPROCESSABLE_ENTITY,
      'Wymagany jest poprawny identyfikator kategorii.',
      'category_id'
    );
  }
}

export const productService = {
  async getAllProducts() {
    const products = await productRepository.findAll();
    return products.map(formatProduct);
  },

  async getProductById(rawId) {
    const id = parsePositiveIntId(rawId, 'id', 'produktu');
    const product = await productRepository.findById(id);

    if (!product) {
      throw new HttpError(StatusCodes.NOT_FOUND, `Produkt o id ${id} nie istnieje.`);
    }

    return formatProduct(product);
  },

  async createProduct(payload) {
    const { name, description, unit_price, unit_weight, category_id } = payload;

    validateProductFields({ name, description, unit_price, unit_weight, category_id });

    const category = await categoryRepository.findById(category_id);
    if (!category) {
      throw new HttpError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        `Kategoria o id ${category_id} nie istnieje.`,
        'category_id'
      );
    }

    const created = await productRepository.create({
      name: name.trim(),
      description: description.trim(),
      unitPrice: unit_price,
      unitWeight: unit_weight,
      categoryId: category_id,
    });

    return formatProduct(created);
  },

  async updateProduct(rawId, payload) {
    const id = parsePositiveIntId(rawId, 'id', 'produktu');
    const current = await productRepository.findById(id);

    if (!current) {
      throw new HttpError(StatusCodes.NOT_FOUND, `Produkt o id ${id} nie istnieje.`);
    }

    const merged = {
      name: payload.name !== undefined ? payload.name : current.name,
      description: payload.description !== undefined ? payload.description : current.description,
      unit_price: payload.unit_price !== undefined ? payload.unit_price : Number(current.unitPrice),
      unit_weight: payload.unit_weight !== undefined ? payload.unit_weight : Number(current.unitWeight),
      category_id: payload.category_id !== undefined ? payload.category_id : current.categoryId,
    };

    validateProductFields(merged);

    if (payload.category_id !== undefined) {
      const category = await categoryRepository.findById(merged.category_id);
      if (!category) {
        throw new HttpError(
          StatusCodes.UNPROCESSABLE_ENTITY,
          `Kategoria o id ${merged.category_id} nie istnieje.`,
          'category_id'
        );
      }
    }

    const updated = await productRepository.update(id, {
      name: merged.name.trim(),
      description: merged.description.trim(),
      unitPrice: merged.unit_price,
      unitWeight: merged.unit_weight,
      categoryId: merged.category_id,
    });

    return formatProduct(updated);
  },
};