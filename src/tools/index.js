import WordCounter from './WordCounter.jsx';
import CaseConverter from './CaseConverter.jsx';
import JsonFormatter from './JsonFormatter.jsx';
import PasswordGenerator from './PasswordGenerator.jsx';
import Base64Converter from './Base64Converter.jsx';
import { imageTools } from './images.js';
import { pdfTools } from './pdf.js';
import { developerTools } from './developer.js';

export const categories = [
  { id: 'images', name: 'Images', color: '#9db8ff' },
  { id: 'pdf', name: 'PDF', color: '#ffb48f' },
  { id: 'text', name: 'Text', color: '#ffd27a' },
  { id: 'developer', name: 'Developer', color: '#8fdcc0' },
  { id: 'security', name: 'Security', color: '#ffaaa0' },
];

const t = (id, category, name, desc, component) => ({ id, category, name, desc, component });

// To add a tool, add one line here. The order is the "Recommended" order.
export const tools = [
  ...imageTools, // see images.js
  ...pdfTools, // see pdf.js
  ...developerTools, // see developer.js
  t('words', 'text', 'Word Counter', 'Count words, characters and reading time.', WordCounter),
  t('case', 'text', 'Case Converter', 'Change text to UPPER, lower or Title Case.', CaseConverter),
  t('json', 'developer', 'JSON Formatter', 'Check, format and minify JSON.', JsonFormatter),
  t('base64', 'developer', 'Base64 Converter', 'Encode and decode text.', Base64Converter),
  t('password', 'security', 'Password Generator', 'Create strong random passwords.', PasswordGenerator),
];
