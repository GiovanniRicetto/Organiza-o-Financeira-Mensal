import { createEmptyState } from './schema.js';
import { startApp } from './main.js';

startApp({
  mode: 'production',
  createDefaultState: createEmptyState,
  dataKey: 'ofm:data:v1',
  filtersKey: 'ofm:filters'
});
