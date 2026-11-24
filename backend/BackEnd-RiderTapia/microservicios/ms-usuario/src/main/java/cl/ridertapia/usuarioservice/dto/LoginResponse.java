package cl.ridertapia.usuarioservice.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** Respuesta del login: el token se envia como "Authorization: Bearer <token>". */
@Schema(description = "Token de acceso y datos del usuario")
public record LoginResponse(
        @Schema(description = "JWT firmado (HS256)") String token,
        @Schema(example = "2026-11-24T22:00:00Z", description = "Fecha de vencimiento del token") String expiraEn,
        UsuarioResponse usuario) {
}
