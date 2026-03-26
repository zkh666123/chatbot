module.exports = {
  root: true,
  env: {
    browser: true,
    es2022: true,
    node: true,
  },
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
    ecmaFeatures: {
      jsx: true,
    },
  },
  settings: {
    react: {
      version: "detect",
    },
  },
  parser: "@typescript-eslint/parser",
  plugins: ["react", "react-hooks", "react-refresh", "@typescript-eslint"],
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:react/recommended",
    "plugin:react-hooks/recommended",
  ],
  ignorePatterns: ["dist/", "node_modules/", ".data/"],
  overrides: [
    {
      files: ["server/**/*.js", "scripts/**/*.js"],
      rules: {
        "@typescript-eslint/no-unused-vars": "off",
        "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      },
    },
  ],
  rules: {
    "no-unused-vars": "off",
    "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^React$" }],
    "react/react-in-jsx-scope": "off",
    "react/prop-types": "off",
  },
};
