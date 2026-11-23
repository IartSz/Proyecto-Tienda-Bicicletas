import { type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import usePedidos from '../../hooks/usePedidos';
import useProductos from '../../hooks/useProductos';
import useDatos from '../../hooks/useDatos';
import ClienteService from '../../services/cliente.service';
import { ESTADOS_PEDIDO } from '../../utils/estadosPedido';
import { coincideBusqueda, fechaCorta, formatoCLP } from '../../utils/formato';

const MAXIMO = 10;

// Resultados del buscador de la cabecera
const Busqueda = () => {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const { pedidos, loading: cargandoPedidos } = usePedidos();
  const { productos, loading: cargandoProductos } = useProductos();
  const { datos: clientes, loading: cargandoClientes } = useDatos(ClienteService.listar, []);

  const hay = q.length > 0;
  const enPedidos = hay
    ? pedidos.filter((p) => coincideBusqueda(q, [
      p.numero,
      p.cliente ? `${p.cliente.nombre} ${p.cliente.apellido} ${p.cliente.email} ${p.cliente.rut}` : '',
      p.datosVisitante ? `${p.datosVisitante.nombre} ${p.datosVisitante.correo}` : ''
    ])).sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion))
    : [];
  const enProductos = hay
    ? productos.filter((p) => coincideBusqueda(q, [p.nombre, p.sku ?? '', p.marca.nombre, p.categoria.nombre]))
    : [];
  const enClientes = hay
    ? clientes.filter((c) => coincideBusqueda(q, [c.nombre, c.email, c.rut, c.telefono]))
    : [];

  const handleBuscar = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const texto = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    setParams(texto ? { q: texto } : {});
  };

  const barra = (
    <form className="toolbar" role="search" onSubmit={handleBuscar}>
      <div className="input-icon" style={{ maxWidth: '520px' }}>
        <i className="bi bi-search"></i>
        <input key={q} name="q" type="search" className="form-control" placeholder="N° de pedido, producto, código, cliente, RUT o correo" aria-label="Buscar en el panel" defaultValue={q} autoFocus />
      </div>
      <button className="btn btn-brand" type="submit">Buscar</button>
    </form>
  );

  if (!hay) return barra;

  return (
    <>
      {barra}
      <p className="panel-note mb-3">Resultados para <strong>"{q}"</strong></p>
      <div className="row g-4">
        <div className="col-xl-4">
          <div className="panel h-100">
            <div className="panel-head">
              <h2>Pedidos <span className="sub d-inline">({enPedidos.length})</span></h2>
              {enPedidos.length > MAXIMO && <Link className="btn btn-sm btn-outline-light" to={`/admin/pedidos?buscar=${encodeURIComponent(q)}`}>Ver todos</Link>}
            </div>
            {cargandoPedidos && <p className="text-muted m-0">Cargando...</p>}
            {!cargandoPedidos && enPedidos.length === 0 && <p className="text-muted m-0">Sin coincidencias.</p>}
            {enPedidos.slice(0, MAXIMO).map((p) => (
              <Link className="alert-row text-decoration-none" key={p.idPedido} to={`/admin/pedidos?ver=${encodeURIComponent(p.numero)}`}>
                <div><strong>{p.numero}</strong><span className="sub">{p.cliente ? `${p.cliente.nombre} ${p.cliente.apellido}` : p.datosVisitante?.nombre} · {fechaCorta(p.fechaCreacion)}</span></div>
                <span className={`tag ${ESTADOS_PEDIDO[p.estado].tag}`}>{ESTADOS_PEDIDO[p.estado].etiqueta}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="col-xl-4">
          <div className="panel h-100">
            <div className="panel-head">
              <h2>Productos <span className="sub d-inline">({enProductos.length})</span></h2>
              {enProductos.length > MAXIMO && <Link className="btn btn-sm btn-outline-light" to={`/admin/productos?buscar=${encodeURIComponent(q)}`}>Ver todos</Link>}
            </div>
            {cargandoProductos && <p className="text-muted m-0">Cargando...</p>}
            {!cargandoProductos && enProductos.length === 0 && <p className="text-muted m-0">Sin coincidencias.</p>}
            {enProductos.slice(0, MAXIMO).map((p) => (
              <Link className="alert-row text-decoration-none" key={p.idProducto} to={`/admin/productos/${p.idProducto}/editar`}>
                <div><strong>{p.nombre}</strong><span className="sub">{p.sku} · {p.marca.nombre} · stock {p.stockDisponible ?? 0}</span></div>
                <span className="sub">{formatoCLP(p.precioOferta ?? p.precioNormal)}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="col-xl-4">
          <div className="panel h-100">
            <div className="panel-head">
              <h2>Clientes <span className="sub d-inline">({enClientes.length})</span></h2>
              {enClientes.length > MAXIMO && <Link className="btn btn-sm btn-outline-light" to={`/admin/clientes?buscar=${encodeURIComponent(q)}`}>Ver todos</Link>}
            </div>
            {cargandoClientes && <p className="text-muted m-0">Cargando...</p>}
            {!cargandoClientes && enClientes.length === 0 && <p className="text-muted m-0">Sin coincidencias.</p>}
            {enClientes.slice(0, MAXIMO).map((c) => (
              <Link className="alert-row text-decoration-none" key={c.email} to={`/admin/clientes?buscar=${encodeURIComponent(c.email)}`}>
                <div><strong>{c.nombre}</strong><span className="sub">{c.email}{c.rut && ` · ${c.rut}`}</span></div>
                <span className="sub">{c.pedidos} pedidos</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};

export default Busqueda;
