// Cuentas: solo se entra con correo (y con Google cuando esté). Todo lo demás se cierra.

const NAME_RULE = /^[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ_-]{3,16}$/;

function fail(message: string, code: nkruntime.Codes): never {
  throw { message: message, code: code } as nkruntime.Error;
}

const beforeEmail: nkruntime.BeforeHookFunction<nkruntime.AuthenticateEmailRequest> = function (_ctx, _logger, nk, data) {
  if (!data.create) return data;
  if (!NAME_RULE.test(data.username || "")) fail("El nombre tiene que tener de 3 a 16 letras o números, sin espacios.", nkruntime.Codes.INVALID_ARGUMENT);
  // Nakama distingue mayúsculas; las personas, no.
  if (nk.sqlQuery("SELECT 1 FROM users WHERE lower(username) = lower($1) LIMIT 1", [data.username]).length > 0) fail("Ese nombre ya está cogido.", nkruntime.Codes.ALREADY_EXISTS);
  return data;
};

/** Para lo que el juego no usa. Si un cliente pudiera, se saltaría las reglas de arriba o escribiría sus estadísticas. */
function forbid(): void {
  fail("No permitido.", nkruntime.Codes.PERMISSION_DENIED);
}
