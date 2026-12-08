export const variables = ['buro', 'serviciosPublicos', 'billeteras', 'ecommerce', 'recargas', 'educacion'] as const;
type Variable = typeof variables[number];
export type Variables = Record<Variable, number>;
export type Slot = 'BLUE' | 'GREEN';
export type Model = {
  slot: Slot;
  version: string;
  intercepto: number;
  pesos: Variables;
  promedios: Variables;
  umbral: number;
};

const promedios: Variables = {
  buro: 0.5, serviciosPublicos: 0.5, billeteras: 0.5, ecommerce: 0.5, recargas: 0.5, educacion: 0,
};
export const seedModels: Model[] = [
  { slot: 'BLUE', version: 'blue-1', intercepto: 2.1, promedios, umbral: 620,
    pesos: { buro: -2.1, serviciosPublicos: -1.2, billeteras: -1, ecommerce: -0.7, recargas: -0.5, educacion: -0.35 } },
  { slot: 'GREEN', version: 'green-1', intercepto: 1.9, promedios, umbral: 620,
    pesos: { buro: -1.75, serviciosPublicos: -1.45, billeteras: -1.2, ecommerce: -0.6, recargas: -0.6, educacion: -0.45 } },
];

export function explain(model: Model, values: Variables, withoutBureau: boolean) {
  const pesos = { ...model.pesos };
  if (withoutBureau) pesos.buro = 0;
  const logOddsBase = variables.reduce((sum, name) => sum + pesos[name] * model.promedios[name], model.intercepto);
  const shapValues = variables.map(variable => ({
    variable,
    valor: values[variable],
    promedio: model.promedios[variable],
    peso: pesos[variable],
    contribucion: pesos[variable] * (values[variable] - model.promedios[variable]),
  }));
  const logOdds = shapValues.reduce((sum, item) => sum + item.contribucion, logOddsBase);
  const probabilidadIncumplimiento = 1 / (1 + Math.exp(-logOdds));
  return { puntaje: Math.round(850 - 550 * probabilidadIncumplimiento),
    probabilidadIncumplimiento, logOddsBase, logOdds, shapValues, pesosModelo: pesos };
}
