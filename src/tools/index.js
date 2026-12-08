import WordCounter from './WordCounter.jsx';
import CaseConverter from './CaseConverter.jsx';
import JsonFormatter from './JsonFormatter.jsx';
import PasswordGenerator from './PasswordGenerator.jsx';
import Base64Converter from './Base64Converter.jsx';
import { imageTools } from './images.js';
import { pdfTools } from './pdf.js';
import { developerTools } from './developer.js';
import { textTools } from './text.js';
import { securityTools } from './security.js';
import { mediaTools } from './media.js';
import { fileTools } from './files.js';

export const categories = [
  { id: 'images', name: 'Images', color: '#9db8ff' },
  { id: 'pdf', name: 'PDF', color: '#ffb48f' },
  { id: 'text', name: 'Text', color: '#ffd27a' },
  { id: 'developer', name: 'Developer', color: '#8fdcc0' },
  { id: 'security', name: 'Security', color: '#ffaaa0' },
  { id: 'files', name: 'Files', color: '#a9d98c' },
  { id: 'media', name: 'Media', color: '#d3b3ff' },
];

const t = (id, category, name, desc, component, group) => ({ id, category, name, desc, component, group });

// To add a tool, add one line here. The order is the "Recommended" order.
export const tools = [
  ...imageTools, // see images.js
  ...pdfTools, // see pdf.js
  ...developerTools, // see developer.js
  ...textTools, // see text.js
  t('words', 'text', 'Word Counter', 'Count words, characters and reading time.', WordCounter, 'Counting'),
  t('case', 'text', 'Case Converter', 'Change text to UPPER, lower or Title Case.', CaseConverter, 'Case'),
  t('json', 'developer', 'JSON Formatter', 'Check, format and minify JSON.', JsonFormatter),
  t('base64', 'developer', 'Base64 Converter', 'Encode and decode text.', Base64Converter),
  t('password', 'security', 'Password Generator', 'Create strong random passwords.', PasswordGenerator, 'Passwords & tokens'),
  ...securityTools, // see security.js
  ...mediaTools, // see media.js
  ...fileTools, // see files.js
];

// Tools from other categories that also appear under Security.
const SHARED = ['jwt', 'sha256', 'sha512', 'sha1', 'base64', 'uuid', 'secret', 'url-clean', 'encrypt', 'decrypt', 'redact', 'clean', 'pdf-clean'];
tools.forEach((tool) => { if (SHARED.includes(tool.id)) tool.also = 'security'; });

// Security tools that also appear under Files.
tools.forEach((tool) => { if (['encrypt-file', 'decrypt-file', 'file-hash', 'file-inspector'].includes(tool.id)) tool.also = 'files'; });
