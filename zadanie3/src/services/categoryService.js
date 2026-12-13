import { categoryRepository } from '../repositories/categoryRepository.js';

export const categoryService = {
  getAllCategories() {
    return categoryRepository.findAll();
  },
};