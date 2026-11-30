package com.ridertapia.gateway.seguridad;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationResult;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.authorization.AuthorizationContext;
import org.springframework.security.web.server.context.NoOpServerSecurityContextRepository;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsConfigurationSource;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

// Valida el JWT de ms-usuario y aplica las reglas por rol antes de enrutar
@Configuration
@EnableWebFluxSecurity
public class SeguridadConfig {

    public static final String ADMIN = "ADMIN";

    // Lectura publica de la tienda
    private static final String[] CATALOGO = {
        "/api/v1/productos/**", "/api/v1/categorias/**", "/api/v1/marcas/**", "/api/v1/variantes/**",
        "/api/v1/imagenes/**", "/api/v1/especificaciones/**", "/api/v1/ofertas/**", "/api/v1/resenas/**",
        "/api/v1/cupones/**", "/api/v1/items-inventario/**"
    };

    private static final String[] PAGOS = { "/api/v1/pagos-webpay", "/api/v1/pagos-transferencia", "/api/v1/pagos-presenciales" };

    // Lo que necesita una compra, tambien como invitado
    private static final String[] COMPRA = {
        "/api/v1/visitantes", "/api/v1/pedidos", "/api/v1/detalles", "/api/v1/historial-estados", "/api/v1/movimientos",
        "/api/v1/pagos-webpay", "/api/v1/pagos-transferencia", "/api/v1/pagos-presenciales"
    };

    // Un pedido puntual (el invitado lo ve al terminar la compra)
    private static final String[] UN_PEDIDO = {
        "/api/v1/pedidos/{id}", "/api/v1/detalles/pedido/{id}", "/api/v1/historial-estados/pedido/{id}",
        "/api/v1/notificaciones/pedido/{id}", "/api/v1/pagos-webpay/idPedido/{id}",
        "/api/v1/pagos-transferencia/idPedido/{id}", "/api/v1/pagos-presenciales/idPedido/{id}"
    };

    @Bean
    public SecurityWebFilterChain cadenaSeguridad(ServerHttpSecurity http, ReactiveJwtDecoder decoder) {
        return http
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .cors(Customizer.withDefaults())
                // Sin sesion en el servidor: cada peticion trae su token
                .securityContextRepository(NoOpServerSecurityContextRepository.getInstance())
                .authorizeExchange(reglas -> reglas
                        .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        // Cuenta
                        .pathMatchers(HttpMethod.POST, "/api/v1/usuarios", "/api/v1/usuarios/login", "/api/v1/usuarios/recuperar-password").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/v1/usuarios/buscar").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/v1/usuarios/cambios-estado").hasRole(ADMIN)
                        .pathMatchers(HttpMethod.GET, "/api/v1/usuarios/{rut}").access(this::propioOAdmin)
                        .pathMatchers(HttpMethod.PUT, "/api/v1/usuarios/{rut}").access(this::propioOAdmin)
                        .pathMatchers(HttpMethod.POST, "/api/v1/clientes").authenticated()
                        .pathMatchers(HttpMethod.GET, "/api/v1/clientes/{rut}").access(this::propioOAdmin)
                        .pathMatchers(HttpMethod.PUT, "/api/v1/clientes/{rut}").access(this::propioOAdmin)
                        // Catalogo y stock
                        .pathMatchers(HttpMethod.GET, CATALOGO).permitAll()
                        .pathMatchers(HttpMethod.PUT, "/api/v1/items-inventario/{id}").permitAll()
                        // Compra
                        .pathMatchers("/api/v1/carritos/**", "/api/v1/items-carrito/**").permitAll()
                        .pathMatchers(HttpMethod.POST, COMPRA).permitAll()
                        .pathMatchers(HttpMethod.GET, UN_PEDIDO).permitAll()
                        // Cliente con sesion
                        .pathMatchers(HttpMethod.GET, "/api/v1/pedidos/cliente/{rut}").access(this::propioOAdmin)
                        .pathMatchers(HttpMethod.PUT, "/api/v1/pedidos/{id}", "/api/v1/notificaciones/{id}").authenticated()
                        .pathMatchers(HttpMethod.PUT, conId(PAGOS)).authenticated()
                        .pathMatchers(HttpMethod.POST, "/api/v1/notificaciones").authenticated()
                        // Todo lo demas es del panel
                        .anyExchange().hasRole(ADMIN))
                .oauth2ResourceServer(servidor -> servidor
                        .jwt(jwt -> jwt.jwtDecoder(decoder).jwtAuthenticationConverter(convertidor()))
                        .authenticationEntryPoint((exchange, ex) -> responder(exchange, HttpStatus.UNAUTHORIZED, "Debes iniciar sesión."))
                        .accessDeniedHandler((exchange, ex) -> responder(exchange, HttpStatus.FORBIDDEN, "No tienes permiso para esta acción.")))
                .exceptionHandling(errores -> errores
                        .authenticationEntryPoint((exchange, ex) -> responder(exchange, HttpStatus.UNAUTHORIZED, "Debes iniciar sesión."))
                        .accessDeniedHandler((exchange, ex) -> responder(exchange, HttpStatus.FORBIDDEN, "No tienes permiso para esta acción.")))
                .build();
    }

    // Mismo secreto que usa ms-usuario para firmar
    @Bean
    public ReactiveJwtDecoder jwtDecoder(@Value("${jwt.secreto}") String secreto) {
        SecretKey clave = new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        return NimbusReactiveJwtDecoder.withSecretKey(clave).macAlgorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(@Value("${cors.origenes}") List<String> origenes) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(origenes);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource fuente = new UrlBasedCorsConfigurationSource();
        fuente.registerCorsConfiguration("/**", config);
        return fuente;
    }

    // El claim "rol" pasa a ROLE_ADMIN o ROLE_CLIENTE
    private Converter<Jwt, Mono<AbstractAuthenticationToken>> convertidor() {
        return jwt -> Mono.just(new JwtAuthenticationToken(jwt,
                List.of(new SimpleGrantedAuthority("ROLE_" + jwt.getClaimAsString("rol"))), jwt.getSubject()));
    }

    // El {rut} de la ruta debe ser el del token, salvo que sea ADMIN
    private Mono<AuthorizationResult> propioOAdmin(Mono<Authentication> autenticacion, AuthorizationContext contexto) {
        Object rut = contexto.getVariables().get("rut");
        return autenticacion
                .filter(Authentication::isAuthenticated)
                .filter(JwtAuthenticationToken.class::isInstance)
                .map(JwtAuthenticationToken.class::cast)
                .map(token -> ADMIN.equals(token.getToken().getClaimAsString("rol"))
                        || (rut != null && rut.toString().equalsIgnoreCase(token.getToken().getClaimAsString("rut"))))
                .<AuthorizationResult>map(AuthorizationDecision::new)
                .defaultIfEmpty(new AuthorizationDecision(false));
    }

    private static String[] conId(String[] rutas) {
        return Arrays.stream(rutas).map(r -> r + "/{id}").toArray(String[]::new);
    }

    // Respuesta JSON igual a la de los microservicios: { status, mensaje }
    private static Mono<Void> responder(ServerWebExchange exchange, HttpStatus status, String mensaje) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String cuerpo = "{\"status\":" + status.value() + ",\"mensaje\":\"" + mensaje + "\"}";
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(cuerpo.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }
}
