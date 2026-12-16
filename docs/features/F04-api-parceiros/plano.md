# Plano — F04

1. `routes/partner.js`: chave, `GET /events`, `GET /tickets/:id`.
2. `POST …/purchases` + tratamento de corpo inválido; montagem em `routes/index.js`.
3. Testes HTTP: 401 nas 3 rotas (sem chave/errada), shapes, ordem de erros (422 antes de 404 antes de 409), consulta de ingresso da vitrine, rascunho fora da lista.
4. Teste de carga HTTP: 30 compras simultâneas × 2 rodadas em eventos novos (lotação 5) ⇒ 5×202 e 25×409.
5. PR para `main`.
