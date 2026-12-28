/** Erro de regra de negócio: a mensagem é segura pra mostrar, o status vai pra API. */
export class AgencyError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
