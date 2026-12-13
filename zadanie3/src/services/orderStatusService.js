import { orderStatusRepository } from '../repositories/orderStatusRepository.js';

export const orderStatusService = {
  getAllOrderStatuses() {
    return orderStatusRepository.findAll();
  },
};