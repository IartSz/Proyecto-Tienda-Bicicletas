package com.ridertapia.gateway.seguridad;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

// Envia a los microservicios quien hace la peticion (sacado del token, no del cliente)
@Component
public class UsuarioHeadersFilter implements GlobalFilter, Ordered {

    public static final String RUT = "X-Usuario-Rut";
    public static final String ROL = "X-Usuario-Rol";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        return ReactiveSecurityContextHolder.getContext()
                .map(SecurityContext::getAuthentication)
                .filter(JwtAuthenticationToken.class::isInstance)
                .map(autenticacion -> ((JwtAuthenticationToken) autenticacion).getToken())
                .map(jwt -> conUsuario(exchange, jwt))
                .defaultIfEmpty(conUsuario(exchange, null))
                .flatMap(chain::filter);
    }

    // Borra las cabeceras que venga del navegador y pone las del token
    private ServerWebExchange conUsuario(ServerWebExchange exchange, Jwt jwt) {
        return exchange.mutate().request(peticion -> peticion.headers(cabeceras -> {
            cabeceras.remove(RUT);
            cabeceras.remove(ROL);
            if (jwt != null) {
                cabeceras.set(RUT, jwt.getClaimAsString("rut"));
                cabeceras.set(ROL, jwt.getClaimAsString("rol"));
            }
        })).build();
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
