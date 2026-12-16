import { startGatewayWorker } from './services/gateway.js';

// Tarefas de fundo (ex.: worker do gateway, F03). Cada tarefa devolve uma função stop().
export function startBackground(ctx) {
  const stops = [];
  stops.push(startGatewayWorker(ctx));
  return () => stops.forEach((stop) => stop());
}
