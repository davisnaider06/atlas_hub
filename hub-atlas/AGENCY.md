# Micro agency: time de agentes de IA

Módulo em `/dashboard/agency`, visível só para sócio (`agency.manage`).

O Hub mostra, registra e decide. **Ele não executa agente nenhum**: cada um roda
fora (projeto no Claude, opus-agents) e conversa por API. Se o Hub também fosse o
motor, um erro de tela poderia parar o atendimento.

## Como o trabalho anda

1. O agente lê a própria especificação (`GET /me`).
2. Pega a próxima tarefa (`POST /tasks/next`), trabalha e entrega (`PATCH /tasks/:id`).
3. Se as entregas dele passam por aprovação, a tarefa vai para a Fila.
4. Aprovada, vira tarefa do próximo agente, com a entrega anterior como origem.

Mudar instrução, parâmetro, permissão, fluxo ou criar agente é editar na tela.
Não exige migration nem deploy. Cada mudança gera uma versão, e dá para voltar.

## O que está garantido no código

- O preço da venda sai do catálogo. O agente informa só qual oferta.
- As primeiras 10 vendas dos agentes esperam ok (número ajustável).
- Só uma pessoa marca pagamento. Ao marcar, nasce o cliente no CRM e o contrato
  no Financeiro, na mesma transação.
- Duas falhas seguidas, ou o teto de gasto do dia, param o agente e avisam.
- Lead assumido por uma pessoa, ou que pediu para não ser contatado, fica
  bloqueado para os agentes.
- A chave da API é guardada como hash e aparece uma vez só.

## API

Base: `/api/agency/v1`. Cabeçalho: `Authorization: Bearer agy_...` (gerada na tela
do agente). Erro vem como `{ "error": "mensagem" }`.

`externalId` (opcional, em tarefas, decisões, vendas e execuções) identifica o
envio: repetir o mesmo não duplica.

| Rota | Permissão | Uso |
| --- | --- | --- |
| `GET /me` | | Especificação, versão e `canWork` |
| `GET /tasks?status=` | | Tarefas do próprio agente |
| `POST /tasks` | `tasks.create` para outro agente | `{ title, brief, kind, dueAt, agent, parentId, externalId }` |
| `POST /tasks/next` | | Pega a próxima. `{ "task": null }` = nada a fazer |
| `PATCH /tasks/:id` | | `{ result, link, costUsd }` ou `{ error, costUsd }` |
| `GET /decisions`, `GET /decisions/:id` | | Respostas da pessoa |
| `POST /decisions` | `leads.read` se houver `leadId` | `{ type, title, detail, link, leadId, options, externalId }` |
| `GET /leads?phone=&stage=` | `leads.read` | Funil |
| `POST /leads` | `leads.write` | Não altera lead existente: volta `created: false` |
| `PATCH /leads/:id` | `leads.write` | Dados, `stage`, `note`, `lossReason` |
| `GET /offers` | `offers.read` | Só ofertas ativas |
| `GET /sales`, `POST /sales` | `sales.create` | `{ leadId, offer, notes, externalId }`. Cobrar só em `AWAITING_PAYMENT` |
| `POST /runs` | | Trabalho sem tarefa (uma conversa): `{ summary, costUsd, error, externalId }` |
| `GET /overview` | `overview.read` | Números, fila e time, para o boletim |

Tipos de decisão: `CUSTOMER` (cliente precisa de gente; exige `leadId`) e
`STOPPED` avisam no WhatsApp na hora. `APPROVAL` fica na fila e aceita até 6
`options`.

Uma tarefa em andamento há mais de 3 horas volta para a fila.

## Avisos no WhatsApp

Variáveis `TWILIO_*` em `.env.vps.example`. O modelo aprovado precisa de três
variáveis: 1 = tipo, 2 = título, 3 = link. Sem configuração, o aviso fica na Fila
com o motivo de não ter sido enviado.

## Testes

```bash
TEST_DATABASE_URL=postgresql://usuario:senha@localhost:5432/hub_test npm test
```

O banco de teste é apagado a cada teste, por isso o nome precisa terminar em `_test`.
