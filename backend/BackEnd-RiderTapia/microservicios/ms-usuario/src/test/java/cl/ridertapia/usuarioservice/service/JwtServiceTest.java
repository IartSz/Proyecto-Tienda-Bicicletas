package cl.ridertapia.usuarioservice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import cl.ridertapia.usuarioservice.dto.LoginResponse;
import cl.ridertapia.usuarioservice.dto.UsuarioResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

/** El token se valida con el mismo secreto, como lo hace el gateway. */
class JwtServiceTest {

    private static final String SECRETO = "secreto-de-prueba-con-al-menos-32-caracteres";

    private final JwtService jwtService = new JwtService(SECRETO, 8);

    private NimbusJwtDecoder decoder(String secreto) {
        return NimbusJwtDecoder.withSecretKey(new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), "HmacSHA256")).build();
    }

    @Test
    @DisplayName("El token lleva email, RUT y rol del usuario")
    void generar_claims() {
        LoginResponse respuesta = jwtService.generar(new UsuarioResponse("12345678-5", "pedro@correo.cl", "CLIENTE", true, null));

        Jwt jwt = decoder(SECRETO).decode(respuesta.token());
        assertThat(jwt.getSubject()).isEqualTo("pedro@correo.cl");
        assertThat(jwt.getClaimAsString("rut")).isEqualTo("12345678-5");
        assertThat(jwt.getClaimAsString("rol")).isEqualTo("CLIENTE");
        assertThat(respuesta.usuario().rutUsuario()).isEqualTo("12345678-5");
    }

    @Test
    @DisplayName("El token vence a las 8 horas")
    void generar_expiracion() {
        LoginResponse respuesta = jwtService.generar(new UsuarioResponse("11111111-1", "admin@ridertapia.cl", "ADMIN", true, null));

        Jwt jwt = decoder(SECRETO).decode(respuesta.token());
        Duration vigencia = Duration.between(Instant.now(), jwt.getExpiresAt());
        assertThat(vigencia).isBetween(Duration.ofHours(7).plusMinutes(59), Duration.ofHours(8));
        assertThat(respuesta.expiraEn()).isEqualTo(jwt.getExpiresAt().toString());
    }

    @Test
    @DisplayName("Un token firmado con otro secreto se rechaza")
    void generar_otroSecreto() {
        LoginResponse respuesta = jwtService.generar(new UsuarioResponse("12345678-5", "pedro@correo.cl", "CLIENTE", true, null));

        assertThatThrownBy(() -> decoder("otro-secreto-distinto-de-al-menos-32-caracteres").decode(respuesta.token()))
                .isInstanceOf(JwtException.class);
    }
}
