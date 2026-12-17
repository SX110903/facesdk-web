/** Una pregunta de seguir o no seguir, con lo que dice cada botón. */
export class Confirmation {
  constructor(
    readonly title: string,
    readonly message: string,
    readonly accept: string,
    readonly cancel: string,
  ) {}
}
