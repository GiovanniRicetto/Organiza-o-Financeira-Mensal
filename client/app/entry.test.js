import { createSeed } from './seed.js';
import { startApp } from './main.js';

startApp({
  mode: 'test',
  createDefaultState: createSeed,
  dataKey: 'ofm:test:data:v1',
  filtersKey: 'ofm:test:filters'
});
