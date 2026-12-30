// Cuentas: solo se entra con correo o con Google. Todo lo demás se cierra.

const NAME_RULE = /^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ_-]{3,16}$/;

function fail(message: string, code: nkruntime.Codes): never {
  throw { message: message, code: code } as nkruntime.Error;
}

const beforeEmail: nkruntime.BeforeHookFunction<nkruntime.AuthenticateEmailRequest> = function (_ctx, _logger, nk, data) {
  if (!data.create) return data;
  checkName(nk, data.username || "", "");
  return data;
};

/** Falla si el nombre no vale o lo tiene otro. */
function checkName(nk: nkruntime.Nakama, name: string, user: string): void {
  if (!NAME_RULE.test(name)) fail("El nombre tiene que tener de 3 a 16 letras o números, sin espacios.", nkruntime.Codes.INVALID_ARGUMENT);
  // Nakama distingue mayúsculas; las personas, no.
  if (nk.sqlQuery("SELECT 1 FROM users WHERE lower(username) = lower($1) AND id::text <> $2 LIMIT 1", [name, user]).length > 0) fail("Ese nombre ya está cogido.", nkruntime.Codes.ALREADY_EXISTS);
}

/**
 * El juego no trae la credencial de Google, sino el código que da el navegador. Se cambia aquí porque
 * hace falta una clave que no puede ir dentro del juego. Después Nakama comprueba la firma y para quién es.
 */
const beforeGoogle: nkruntime.BeforeHookFunction<nkruntime.AuthenticateGoogleRequest> = function (ctx, logger, nk, data) {
  const id = ctx.env["GOOGLE_CLIENT_ID"], secret = ctx.env["GOOGLE_CLIENT_SECRET"];
  if (!id || !secret) fail("Entrar con Google todavía no está activado. Usa tu correo.", nkruntime.Codes.FAILED_PRECONDITION);
  const account = data.account || {}, vars = (account.vars || {}) as { [key: string]: string };
  // Solo vuelve al propio ordenador de quien entra.
  if (!account.token || !vars.verifier || !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(vars.redirect || "")) fail("Petición no válida.", nkruntime.Codes.INVALID_ARGUMENT);
  const fields: { [key: string]: string } = {
    grant_type: "authorization_code", code: account.token, code_verifier: vars.verifier, redirect_uri: vars.redirect, client_id: id, client_secret: secret,
  };
  const body = Object.keys(fields).map(function (k) { return k + "=" + encodeURIComponent(fields[k]); }).join("&");
  const answer = nk.httpRequest("https://oauth2.googleapis.com/token", "post", { "Content-Type": "application/x-www-form-urlencoded" }, body, 8000);
  if (answer.code !== 200) {
    logger.warn("Google ha dicho que no: %s", answer.body);
    fail("Google no ha confirmado tu cuenta. Prueba otra vez.", nkruntime.Codes.UNAUTHENTICATED);
  }
  return { account: { token: JSON.parse(answer.body).id_token, vars: {} }, create: true, username: "", importEmail: false };
};

/** Quien entra con Google recibe un nombre al azar y elige el suyo, una sola vez. */
const rpcAccountName: nkruntime.RpcFunction = function (ctx, _logger, nk, payload) {
  if (!ctx.userId) fail("No permitido.", nkruntime.Codes.PERMISSION_DENIED);
  const user = nk.accountGetId(ctx.userId).user, metadata = user.metadata || {};
  if (!user.googleId || metadata.named) fail("Tu nombre ya está elegido.", nkruntime.Codes.FAILED_PRECONDITION);
  const name = String(JSON.parse(payload || "{}").name || "");
  checkName(nk, name, ctx.userId);
  metadata.named = true;
  nk.accountUpdateId(ctx.userId, name, null, null, null, null, null, metadata);
  return JSON.stringify({ name: name });
};

/** Para lo que el juego no usa. Si un cliente pudiera, se saltaría las reglas de arriba o escribiría sus estadísticas. */
function forbid(): void {
  fail("No permitido.", nkruntime.Codes.PERMISSION_DENIED);
}
