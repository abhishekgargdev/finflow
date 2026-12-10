import { setupServer } from 'msw/node';
import { defaultMswHandlers } from './msw-handlers';

export const mswServer = setupServer(...defaultMswHandlers);
