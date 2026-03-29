/**
 * Domain modules barrel index (client-safe surface).
 * Server-only services and Mongoose models are imported via `@/modules/<name>/server`.
 */
export * as accountsModule from './accounts';
export * as categoriesModule from './categories';
export * as incomeModule from './income';
