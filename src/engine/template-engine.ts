import Handlebars from 'handlebars';
import type { EnrichedGeneratorContext, GeneratorContext } from './types.js';
import { pluralize } from './pluralize.js';

// Register custom helpers
export function registerHelpers(): void {
  // {{#ifModule "billing-stripe"}}...{{/ifModule}}
  Handlebars.registerHelper('ifModule', function (
    this: GeneratorContext,
    moduleName: string,
    options: Handlebars.HelperOptions
  ) {
    if (this.enabledModules && this.enabledModules.includes(moduleName)) {
      return options.fn(this);
    }
    return options.inverse(this);
  });

  // {{camelCase "my-string"}} => "myString"
  Handlebars.registerHelper('camelCase', function (str: string) {
    return str
      .replace(/[-_\s]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
      .replace(/^[A-Z]/, (c) => c.toLowerCase());
  });

  // {{pascalCase "my-string"}} => "MyString"
  Handlebars.registerHelper('pascalCase', function (str: string) {
    return str
      .replace(/[-_\s]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
      .replace(/^[a-z]/, (c) => c.toUpperCase());
  });

  // {{kebabCase "myString"}} => "my-string"
  Handlebars.registerHelper('kebabCase', function (str: string) {
    return str
      .replace(/([a-z])([A-Z])/g, '$1-$2')
      .replace(/[\s_]+/g, '-')
      .toLowerCase();
  });

  // {{json obj}} — output JSON stringified
  Handlebars.registerHelper('json', function (obj: unknown) {
    return JSON.stringify(obj, null, 2);
  });

  // {{eq a b}} — equality check
  Handlebars.registerHelper('eq', function (a: unknown, b: unknown) {
    return a === b;
  });

  // {{pluralize "city"}} => "cities"
  Handlebars.registerHelper('pluralize', function (str: string) {
    return typeof str === 'string' ? pluralize(str) : '';
  });

  // {{lowercase "MyString"}} => "mystring"
  Handlebars.registerHelper('lowercase', function (str: string) {
    return typeof str === 'string' ? str.toLowerCase() : '';
  });
}

export function renderTemplate(
  templateContent: string,
  context: GeneratorContext | EnrichedGeneratorContext
): string {
  const template = Handlebars.compile(templateContent, { noEscape: true });
  return template(context);
}
