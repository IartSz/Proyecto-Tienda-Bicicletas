package cl.ridertapia.usuarioservice.service;

import cl.ridertapia.usuarioservice.dto.LoginResponse;
import cl.ridertapia.usuarioservice.dto.UsuarioResponse;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

/** Firma el token JWT (HS256) que el gateway valida en cada peticion. */
@Service
public class JwtService {

    private final JwtEncoder encoder;
    private final long horas;

    public JwtService(@Value("${jwt.secreto:ridertapia-clave-de-desarrollo-cambiar-en-produccion}") String secreto,
                      @Value("${jwt.horas:8}") long horas) {
        SecretKey clave = new SecretKeySpec(secreto.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(clave));
        this.horas = horas;
    }

    // sub = email; rut y rol van como claims
    public LoginResponse generar(UsuarioResponse usuario) {
        Instant ahora = Instant.now();
        Instant expira = ahora.plus(horas, ChronoUnit.HOURS);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("ms-usuario")
                .subject(usuario.emailCliente())
                .claim("rut", usuario.rutUsuario())
                .claim("rol", usuario.rol())
                .issuedAt(ahora)
                .expiresAt(expira)
                .build();
        JwsHeader cabecera = JwsHeader.with(MacAlgorithm.HS256).build();
        String token = encoder.encode(JwtEncoderParameters.from(cabecera, claims)).getTokenValue();
        return new LoginResponse(token, expira.toString(), usuario);
    }
}
