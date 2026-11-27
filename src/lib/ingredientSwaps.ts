type Recipe = { name: string; steps: string[] };
type Swap = { substitute: string; amount: string; note: string };

type Rule = {
  ingredient: RegExp;
  substitute: string;
  note: string;
  amount?: string;
};

const baking: Rule[] = [
  { ingredient: /^buttermilk$/, substitute: 'plain unsweetened yoghurt mixed with milk', amount: 'For each cup of buttermilk, mix ¾ cup plain yoghurt with ¼ cup milk.', note: 'The batter may be a little thicker, especially with strained yoghurt.' },
  { ingredient: /^(?:light |dark )?brown sugar$/, substitute: 'white granulated sugar', note: 'The bake may be lighter in colour and slightly less moist, with less caramel flavour.' },
  { ingredient: /^(?:unsalted |salted )?butter,? melted$/, substitute: 'neutral oil, such as canola oil', amount: 'Use ¾ cup oil for each cup of melted butter.', note: 'The crumb may be softer and will have less buttery flavour.' },
  { ingredient: /^(?:whole |full cream |dairy )?milk$/, substitute: 'unsweetened soy milk', note: 'Use plain, unsweetened soy milk. The crumb and flavour may change slightly.' },
  { ingredient: /^(?:white |granulated )sugar$/, substitute: 'caster sugar', note: 'Caster sugar dissolves more quickly because the grains are finer.' },
  { ingredient: /^(?:sunflower or canola|sunflower|canola|vegetable) oil$/, substitute: 'another neutral oil, such as plain grapeseed oil', note: 'A neutral oil keeps the flavour mild.' },
  { ingredient: /^vanilla (?:essence|extract|essence or extract|extract or essence)$/, substitute: 'vanilla bean paste', note: 'Look for a paste labelled as a 1:1 replacement. It may leave small vanilla flecks.' },
];

const glaze: Rule[] = [
  { ingredient: /^(?:freshly squeezed |fresh )?lime juice$/, substitute: 'lemon juice', note: 'The glaze will have a lemon flavour.' },
  { ingredient: /^(?:low-sodium |light )?soy sauce$/, substitute: 'tamari', note: 'Saltiness varies by brand. Taste the glaze before adding extra salt.' },
  { ingredient: /^(?:runny )?honey$/, substitute: 'maple syrup', note: 'The glaze may be thinner and have a maple flavour.' },
  { ingredient: /^(?:freshly squeezed |fresh )?lemon juice$/, substitute: 'lime juice', note: 'The glaze will have a lime flavour.' },
];

export function findIngredientSwap(recipe: Recipe, line: string): Swap | null {
  const method = recipe.steps.join(' ').toLowerCase();
  const context = (recipe.name + ' ' + method).toLowerCase();
  if (/\b(?:canning|pressure canner|water bath canner|curing|preserving|ferment\w*)\b/.test(context)) return null;

  // Keep the quantity separate from the ingredient, including a metric equivalent in parentheses.
  const ingredient = line.toLowerCase().trim()
    .replace(/(?:^[-•]\s*)/, '')
    .replace(/^[\d\s./¼½¾⅓⅔⅛⅜⅝⅞]+\s*(?:(?:cups?|tablespoons?|teaspoons?|tbsp|tsp|millilitres?|ml|grams?|g|kg)\b\.?\s*)?(?:\([^)]*\)\s*)?/, '')
    .replace(/^of\s+/, '').trim();
  const batters = /\b(?:muffins?|cupcakes?|pancakes?|waffles?|cakes?|brownies?)\b/.test(recipe.name.toLowerCase())
    && /\b(?:mix|combine|whisk|fold|stir|batter)\b/.test(method);
  const isGlaze = /\bglaz(?:e|es|ed|ing)\b/.test(context);
  const rule = (batters ? baking : isGlaze ? glaze : []).find(item => item.ingredient.test(ingredient));
  if (!rule) return null;

  return { substitute: rule.substitute, note: rule.note, amount: rule.amount ?? 'Use the same amount called for in the recipe.' };
}
