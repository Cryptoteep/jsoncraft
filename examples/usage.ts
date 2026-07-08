// Example usage of the jsoncraft library API
// Run with: bun run examples/usage.ts

import {
  query,
  pick,
  omit,
  flatten,
  groupBy,
  sortBy,
  convert,
  format,
  diff,
  merge,
  validate,
  formatErrors,
} from '../src/index.js';

const books = {
  store: {
    book: [
      { category: 'reference', author: 'Nigel Rees', title: 'Sayings', price: 8.95 },
      { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', price: 8.99 },
      { category: 'fiction', author: 'Tolkien', title: 'LOTR', price: 22.99 },
    ],
  },
};

console.log('— All authors:');
console.log(query(books, '$.store.book[*].author'));

console.log('\n— Books cheaper than 10:');
console.log(query(books, '$.store.book[?(@.price < 10)].title'));

console.log('\n— Pick keys from an object:');
console.log(pick(books.store.book[0], ['author', 'title']));

console.log('\n— Flatten a nested object:');
console.log(flatten({ a: { b: { c: 1, d: 2 } }, e: 3 }));

console.log('\n— Group by category:');
console.log(groupBy(books.store.book, 'category'));

console.log('\n— Sort by price descending:');
console.log(sortBy(books.store.book, 'price', 'desc').map((b) => ({ title: b.title, price: b.price })));

console.log('\n— Convert JSON to YAML:');
console.log(convert(JSON.stringify(books), 'json', 'yaml'));

console.log('\n— Diff two objects:');
console.log(diff({ a: 1, b: 2 }, { a: 1, c: 3 }));

console.log('\n— Deep merge:');
console.log(merge({ a: 1, b: { x: 1 } }, { b: { y: 2 }, c: 3 }));

console.log('\n— Validate against a schema:');
const schema = {
  type: 'object',
  properties: {
    name: { type: 'string', required: true },
    age: { type: 'number', min: 0, max: 150 },
    role: { type: 'string', enum: ['admin', 'user'] },
  },
};
const result = validate({ name: 'Alice', age: 30, role: 'admin' }, schema);
console.log(result.valid ? '✓ Valid' : formatErrors(result));

console.log('\n— Format with colors (if your terminal supports it):');
console.log(format(books, { color: true, indent: 2 }));
