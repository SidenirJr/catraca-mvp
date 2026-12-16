# Contrato — F07 Painel

## Pré-requisitos de ambiente
Main com F01–F06. `PORT=3107 DB_PATH=/tmp/f07.db node src/server.js &` (modo padrão; esperas de ≤5 s por confirmação). Organizador A e B, participante da seed.

## Itens
| Item | Como verificar | Esperado |
|---|---|---|
| **C01** | Evento lotação 2, R$100: comprar 1 pela vitrine (…0001) e 1 pela API (…0001); esperar confirmar; ler `data-testid="panel-*"` na gestão | `confirmed 2, pending 0, checkins 0, available 0, revenue "R$ 200,00", refunded 0` |
| **C02** | Com um ingresso pendente (…0004, lento): painel; esperar 45 s | pendente: `pending 1`, `available` reduz; após recusa `pending 0` e vaga volta |
| **C03** | Check-in de um confirmado (F05) e reler o painel | `checkins 1`, `confirmed` inalterado |
| **C04** | Mudar preço R$100→R$150 e lotação para 3 entre compras (cenário E1 do brief: 1 a R$100 + … ) e comprar mais um | receita = soma dos preços de cada compra (ex.: 3 confirmados R$100+R$100+R$150 = "R$ 350,00") |
| **C05** | Cenário E3: compra …0003 (pendente) e …0001 (confirmado), cancelar (F06) e ler painel | `confirmed 0, pending 0, checkins 0, available 0, revenue "R$ 0,00", refunded 1` |
| **C06** | Painel visto por B em evento de A; por participante e anônimo | B 404 sem números; participante 403; anônimo 302 `/login` |
| **C07** | `npm test` cobre cálculos (canal API e vitrine, check-in, estorno, preços distintos) | passam |

## Mapeamento critério → itens
| Critério | Itens |
|---|---|
| F07-A1 | C01, C07 |
| F07-A2 | C03, C07 |
| F07-A3 | C04 |
| F07-A4 | C05 |
| F07-A5 | C01, C05 |
| F07-A6 | C06 |
| X-09 | C01, C06 |
| X-10 | C04 |
| X-11 | C03 |
| X-12 | C05 |
