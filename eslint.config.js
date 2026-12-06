// Leichte Code-Prüfung: nur echte Fehlerquellen (undefinierte Namen, unbenutzte Variablen, doppelte
// Schlüssel, unerreichbarer Code ...), keine Formatierungsregeln. Das Dashboard (web/dashboard/*.js) bleibt
// außen vor: seine Teile werden zu einem Skript zusammengesetzt und teilen sich Namen über Dateigrenzen.
//
// ChaosCore selbst hat keine npm-Abhängigkeiten, deshalb wird ESLint nur für die Prüfung geholt:
//   npm i --no-save eslint@9 @eslint/js@9 globals@17 && npm run lint
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['web/**', 'data/**', 'dist/**', 'build/cache/**', 'node_modules/**', 'games/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
      'no-control-regex': 'off', // gewollt: Steuerzeichen werden aus Namen und Texten gefiltert
      // Das globale "crypto" ist WebCrypto (ohne randomBytes); in Node immer node:crypto importieren.
      'no-restricted-globals': ['error', { name: 'crypto', message: "import crypto from 'node:crypto'" }],
    },
  },
  // Die Tests steuern das Dashboard im Browser (Playwright): dort laufen Teile im Seitenkontext
  { files: ['test/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
