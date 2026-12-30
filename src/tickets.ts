// Pase con el que un jugador entra en un servidor de partida: datos en base64url, un punto y la firma.
// Lo comprueba scripts/Online/Ticket.cs, en el juego.

const TICKET_SECONDS = 2 * 60 * 60;

interface TicketData {
  user: string;
  name: string;
  room: string;
  /** 1, 2 o 0 si le da igual. */
  team: number;
  achievements: string[];
  expires: number;
}

function signTicket(ctx: nkruntime.Context, nk: nkruntime.Nakama, data: TicketData): string {
  const body = nk.base64UrlEncode(JSON.stringify(data), false);
  return body + "." + nk.base64UrlEncode(nk.hmacSha256Hash(body, ctx.env["TICKET_SECRET"]), false);
}
