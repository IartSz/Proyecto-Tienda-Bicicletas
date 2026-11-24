package com.ridertapia.gateway;

import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import javax.crypto.spec.SecretKeySpec;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.reactive.server.WebTestClient;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

/**
 * Reglas de acceso del gateway. Los microservicios no estan levantados: si la seguridad deja
 * pasar, la respuesta es un error de conexion (no 401 ni 403).
 */
@SpringBootTest
class SeguridadGatewayTest {

    private static final String CLIENTE_RUT = "12345678-5";

    @Autowired
    private ApplicationContext contexto;

    @Value("${jwt.secreto}")
    private String secreto;

    private WebTestClient cliente;

    @BeforeEach
    void setUp() {
        cliente = WebTestClient.bindToApplicationContext(contexto).build();
    }

    private String token(String rut, String rol, Instant expira) {
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableSecret<>(
                new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), "HmacSHA256")));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(rol.toLowerCase() + "@correo.cl")
                .claim("rut", rut)
                .claim("rol", rol)
                .issuedAt(expira.minus(8, ChronoUnit.HOURS))
                .expiresAt(expira)
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }

    private String vigente(String rut, String rol) {
        return token(rut, rol, Instant.now().plus(1, ChronoUnit.HOURS));
    }

    private void pasaLaSeguridad(WebTestClient.ResponseSpec respuesta) {
        respuesta.expectStatus().value(status -> {
            assertNotEquals(HttpStatus.UNAUTHORIZED.value(), status);
            assertNotEquals(HttpStatus.FORBIDDEN.value(), status);
        });
    }

    @Test
    void rutaDelPanelSinToken_401() {
        cliente.get().uri("/api/v1/usuarios").exchange()
                .expectStatus().isUnauthorized()
                .expectBody().jsonPath("$.mensaje").isEqualTo("Debes iniciar sesión.");
    }

    @Test
    void crearProductoComoCliente_403() {
        cliente.post().uri("/api/v1/productos")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + vigente(CLIENTE_RUT, "CLIENTE"))
                .exchange()
                .expectStatus().isForbidden()
                .expectBody().jsonPath("$.mensaje").isEqualTo("No tienes permiso para esta acción.");
    }

    @Test
    void crearProductoComoAdmin_pasa() {
        pasaLaSeguridad(cliente.post().uri("/api/v1/productos")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + vigente("11111111-1", "ADMIN"))
                .exchange());
    }

    @Test
    void catalogoSinToken_pasa() {
        pasaLaSeguridad(cliente.get().uri("/api/v1/productos").exchange());
    }

    @Test
    void loginSinToken_pasa() {
        pasaLaSeguridad(cliente.post().uri("/api/v1/usuarios/login").exchange());
    }

    @Test
    void compraComoInvitado_pasa() {
        pasaLaSeguridad(cliente.post().uri("/api/v1/pedidos").exchange());
    }

    @Test
    void pedidosDeOtroCliente_403() {
        cliente.get().uri("/api/v1/pedidos/cliente/22222222-2")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + vigente(CLIENTE_RUT, "CLIENTE"))
                .exchange()
                .expectStatus().isForbidden();
    }

    @Test
    void pedidosPropios_pasa() {
        pasaLaSeguridad(cliente.get().uri("/api/v1/pedidos/cliente/" + CLIENTE_RUT)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + vigente(CLIENTE_RUT, "CLIENTE"))
                .exchange());
    }

    @Test
    void tokenVencido_401() {
        cliente.get().uri("/api/v1/usuarios")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token("11111111-1", "ADMIN", Instant.now().minus(1, ChronoUnit.HOURS)))
                .exchange()
                .expectStatus().isUnauthorized();
    }

    @Test
    void tokenAdulterado_401() {
        String token = vigente(CLIENTE_RUT, "CLIENTE");
        cliente.get().uri("/api/v1/usuarios")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token.substring(0, token.length() - 2) + "xx")
                .exchange()
                .expectStatus().isUnauthorized();
    }

    @Test
    void preflightDelFrontend_permitido() {
        cliente.options().uri("/api/v1/productos")
                .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173");
    }
}
