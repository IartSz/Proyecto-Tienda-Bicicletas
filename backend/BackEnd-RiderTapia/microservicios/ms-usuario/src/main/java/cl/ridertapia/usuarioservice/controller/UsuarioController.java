package cl.ridertapia.usuarioservice.controller;

import static org.springframework.hateoas.server.mvc.WebMvcLinkBuilder.linkTo;
import static org.springframework.hateoas.server.mvc.WebMvcLinkBuilder.methodOn;

import cl.ridertapia.usuarioservice.dto.EstadoRequest;
import cl.ridertapia.usuarioservice.dto.LoginRequest;
import cl.ridertapia.usuarioservice.dto.LoginResponse;
import cl.ridertapia.usuarioservice.dto.RecuperarPasswordRequest;
import cl.ridertapia.usuarioservice.dto.UsuarioRequest;
import cl.ridertapia.usuarioservice.dto.UsuarioResponse;
import cl.ridertapia.usuarioservice.dto.UsuarioUpdateRequest;
import cl.ridertapia.usuarioservice.exception.ApiException;
import cl.ridertapia.usuarioservice.model.CambioEstadoUsuario;
import cl.ridertapia.usuarioservice.service.EstadoUsuarioService;
import cl.ridertapia.usuarioservice.service.JwtService;
import cl.ridertapia.usuarioservice.service.UsuarioService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.hateoas.CollectionModel;
import org.springframework.hateoas.EntityModel;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/usuarios")
@RequiredArgsConstructor
@CrossOrigin(origins = "*") // Solo para desarrollo: el front en HTML/JS corre en otro puerto
@Tag(name = "Usuarios", description = "Gestión de cuentas de acceso (clientes y personal interno)")
public class UsuarioController {

    // Rol de quien llama, lo agrega el gateway desde el token
    static final String CABECERA_ROL = "X-Usuario-Rol";

    private final UsuarioService usuarioService;
    private final JwtService jwtService;
    private final EstadoUsuarioService estadoUsuarioService;
    private final UsuarioModelAssembler assembler;

    @Operation(summary = "Registrar un usuario nuevo",
            description = "Si no se indica rol, se crea como CLIENTE. La contraseña se guarda cifrada.")
    @ApiResponse(responseCode = "201", description = "Usuario creado")
    @ApiResponse(responseCode = "400", description = "Datos inválidos o RUT con dígito verificador incorrecto")
    @ApiResponse(responseCode = "403", description = "Solo un administrador puede crear cuentas ADMIN")
    @ApiResponse(responseCode = "409", description = "Ya existe un usuario con ese RUT o email")
    @PostMapping
    public ResponseEntity<EntityModel<UsuarioResponse>> guardarUsuario(@Valid @RequestBody UsuarioRequest request,
                                                                       @RequestHeader(value = CABECERA_ROL, required = false) String rolSolicitante) {
        if ("ADMIN".equals(request.rol())) {
            exigirAdmin(rolSolicitante);
        }
        EntityModel<UsuarioResponse> modelo = assembler.toModel(usuarioService.guardarUsuario(request));
        return ResponseEntity.created(modelo.getRequiredLink("self").toUri()).body(modelo);
    }

    @Operation(summary = "Listar todos los usuarios")
    @ApiResponse(responseCode = "200", description = "Lista de usuarios (sin contraseñas)")
    @GetMapping
    public CollectionModel<EntityModel<UsuarioResponse>> listarUsuarios() {
        List<UsuarioResponse> usuarios = usuarioService.listarUsuarios();
        return assembler.toCollectionModel(usuarios)
                .add(linkTo(methodOn(UsuarioController.class).listarUsuarios()).withSelfRel());
    }

    @Operation(summary = "Buscar un usuario por RUT")
    @ApiResponse(responseCode = "200", description = "Usuario encontrado")
    @ApiResponse(responseCode = "404", description = "No existe un usuario con ese RUT")
    @GetMapping("/{rut}")
    public EntityModel<UsuarioResponse> findByRut(
            @Parameter(description = "RUT con guion, ej: 12345678-5", example = "12345678-5")
            @PathVariable String rut) {
        return assembler.toModel(usuarioService.findByRut(rut));
    }

    @Operation(summary = "Buscar un usuario por email")
    @ApiResponse(responseCode = "200", description = "Usuario encontrado")
    @ApiResponse(responseCode = "404", description = "No existe un usuario con ese email")
    @GetMapping("/buscar")
    public EntityModel<UsuarioResponse> findByEmailCliente(
            @Parameter(description = "Email del usuario", example = "pedro@correo.cl")
            @RequestParam String email) {
        return assembler.toModel(usuarioService.findByEmailCliente(email));
    }

    @Operation(summary = "Actualizar un usuario",
            description = "La contraseña y el rol son opcionales: si no se envían, se mantienen.")
    @ApiResponse(responseCode = "200", description = "Usuario actualizado")
    @ApiResponse(responseCode = "404", description = "No existe un usuario con ese RUT")
    @ApiResponse(responseCode = "403", description = "Solo un administrador puede cambiar el rol")
    @ApiResponse(responseCode = "409", description = "El email ya pertenece a otro usuario")
    @PutMapping("/{rut}")
    public EntityModel<UsuarioResponse> actualizarUsuario(@PathVariable String rut,
                                                          @Valid @RequestBody UsuarioUpdateRequest request,
                                                          @RequestHeader(value = CABECERA_ROL, required = false) String rolSolicitante) {
        if (request.rol() != null && !request.rol().equals(usuarioService.findByRut(rut).rol())) {
            exigirAdmin(rolSolicitante);
        }
        return assembler.toModel(usuarioService.actualizarUsuario(rut, request));
    }

    @Operation(summary = "Activar o desactivar una cuenta",
            description = "Una cuenta desactivada no puede iniciar sesión. Cada cambio queda en el registro.")
    @ApiResponse(responseCode = "200", description = "Estado actualizado")
    @ApiResponse(responseCode = "400", description = "Se intentó desactivar una cuenta de administrador")
    @ApiResponse(responseCode = "404", description = "No existe un usuario con ese RUT")
    @PatchMapping("/{rut}/estado")
    public EntityModel<UsuarioResponse> cambiarEstado(@PathVariable String rut,
                                                      @Valid @RequestBody EstadoRequest request) {
        return assembler.toModel(estadoUsuarioService.cambiarEstado(rut, request.activo()));
    }

    @Operation(summary = "Registro de activaciones y desactivaciones", description = "Del más reciente al más antiguo.")
    @ApiResponse(responseCode = "200", description = "Lista de cambios")
    @GetMapping("/cambios-estado")
    public CollectionModel<CambioEstadoUsuario> listarCambiosEstado() {
        return CollectionModel.of(estadoUsuarioService.listarCambios(),
                linkTo(methodOn(UsuarioController.class).listarCambiosEstado()).withSelfRel());
    }

    @Operation(summary = "Iniciar sesión", description = "Devuelve el token JWT que se envía como Authorization: Bearer.")
    @ApiResponse(responseCode = "200", description = "Credenciales correctas")
    @ApiResponse(responseCode = "401", description = "Email o contraseña incorrectos")
    @ApiResponse(responseCode = "403", description = "La cuenta está desactivada")
    @PostMapping("/login")
    public LoginResponse iniciarSesion(@Valid @RequestBody LoginRequest request) {
        return jwtService.generar(usuarioService.iniciarSesion(request));
    }

    @Operation(summary = "Recuperar contraseña",
            description = "Cambia la clave conociendo solo el email.")
    @ApiResponse(responseCode = "200", description = "Contraseña actualizada")
    @ApiResponse(responseCode = "404", description = "No existe un usuario con ese email")
    @PostMapping("/recuperar-password")
    public Map<String, String> recuperarPassword(@Valid @RequestBody RecuperarPasswordRequest request) {
        usuarioService.recuperarPassword(request);
        return Map.of("mensaje", "Contraseña actualizada correctamente");
    }

    // Crear cuentas ADMIN o cambiar roles solo lo hace un administrador
    private void exigirAdmin(String rolSolicitante) {
        if (!"ADMIN".equals(rolSolicitante)) {
            throw ApiException.prohibido("Solo un administrador puede asignar roles");
        }
    }
}
