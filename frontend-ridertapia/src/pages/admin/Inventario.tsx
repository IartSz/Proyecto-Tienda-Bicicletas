import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import useProductos from '../../hooks/useProductos';
import useMovimientos from '../../hooks/useMovimientos';
import useAviso from '../../hooks/useAviso';
import InventarioService from '../../services/inventario.service';
import { responsableActual } from '../../services/sesion';
import type { TipoMovimiento } from '../../models/Movimiento';
import { diaLocal, fechaCorta } from '../../utils/formato';

const ETIQUETA_TIPO: Record<TipoMovimiento, string> = {
  INGRESO: 'Ingreso',
  AJUSTE: 'Ajuste',
  VENTA: 'Venta',
  TALLER: 'Taller'
};

const INGRESO = 'Ingreso de mercancía';
const MOTIVOS = [INGRESO, 'Conteo físico', 'Merma o daño', 'Corrección de error', 'Otro'];

// Detalle que se propone al elegir el motivo
const detalleMotivo = (motivo: string, proveedor: string): string => {
  if (motivo === INGRESO) return proveedor;
  if (motivo === 'Conteo físico') return `Conteo del ${new Date().toLocaleDateString('es-CL')}`;
  if (motivo === 'Merma o daño') return 'Unidad dañada en bodega';
  if (motivo === 'Corrección de error') return 'Corrige registro anterior';
  return '';
};

interface StockFormState {
  categoria: string; // solo filtra la lista de productos
  idProducto: string;
  cantidad: string; // positiva suma, negativa resta
  motivo: string;
  detalle: string;
}

const formInicial: StockFormState = { categoria: '', idProducto: '', cantidad: '', motivo: INGRESO, detalle: '' };

interface FiltrosMov {
  buscar: string;
  tipo: TipoMovimiento | '';
  desde: string;
  hasta: string;
}

type ErroresStock = Partial<Record<keyof StockFormState, string>>;

const esEntero = (valor: string): boolean => valor !== '' && Number.isInteger(Number(valor));

const Inventario = () => {
  const [params] = useSearchParams();
  const { productos, recargar: recargarProductos } = useProductos();
  const { movimientos, loading, recargar: recargarMovimientos } = useMovimientos();
  const { aviso, mostrar } = useAviso();
  // Desde Resumen llega ?producto=id con el producto ya elegido
  const [form, setForm] = useState<StockFormState>({ ...formInicial, idProducto: params.get('producto') ?? '' });
  const [errores, setErrores] = useState<ErroresStock>({});
  const [filtros, setFiltros] = useState<FiltrosMov>({ buscar: '', tipo: '', desde: '', hasta: '' });

  const activos = productos.filter((p) => p.estado !== 'OCULTO').sort((a, b) => a.nombre.localeCompare(b.nombre));
  const categorias = [...new Set(activos.map((p) => p.categoria.nombre))].sort((a, b) => a.localeCompare(b));
  // Productos agrupados por categoria (o solo la elegida)
  const grupos = categorias
    .filter((c) => !form.categoria || c === form.categoria)
    .map((c) => ({ categoria: c, productos: activos.filter((p) => p.categoria.nombre === c) }));
  const producto = productos.find((p) => String(p.idProducto) === form.idProducto);
  const stockActual = producto?.stockDisponible ?? 0;
  const esIngreso = form.motivo === INGRESO;

  const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setForm((prev) => {
      const siguiente = { ...prev, [name]: value };
      const anterior = productos.find((p) => String(p.idProducto) === prev.idProducto);
      const elegido = productos.find((p) => String(p.idProducto) === siguiente.idProducto);
      // Si cambia la categoria y el producto no es de ella, se quita
      if (name === 'categoria' && elegido && value && elegido.categoria.nombre !== value) siguiente.idProducto = '';
      // El detalle sugerido se actualiza mientras no se haya escrito otro
      if ((name === 'motivo' || name === 'idProducto') && (!prev.detalle.trim() || prev.detalle === detalleMotivo(prev.motivo, anterior?.proveedor ?? ''))) {
        siguiente.detalle = detalleMotivo(siguiente.motivo, elegido?.proveedor ?? '');
      }
      return siguiente;
    });
    setErrores((prev) => ({ ...prev, [name]: undefined }));
  };

  const validar = (): ErroresStock => {
    const cantidad = Number(form.cantidad);
    let errorCantidad: string | undefined;
    if (!esEntero(form.cantidad) || cantidad === 0) errorCantidad = 'Distinta de 0.';
    else if (esIngreso && cantidad < 0) errorCantidad = 'Un ingreso suma unidades.';
    else if (stockActual + cantidad < 0) errorCantidad = `Solo hay ${stockActual} unidades.`;
    return {
      idProducto: form.idProducto ? undefined : 'Elige un producto.',
      cantidad: errorCantidad,
      motivo: form.motivo ? undefined : 'Elige un motivo.',
      detalle: esIngreso && !form.detalle.trim() ? 'Indica el proveedor.' : undefined
    };
  };

  const handleGuardar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nuevosErrores = validar();
    if (Object.values(nuevosErrores).some(Boolean)) {
      setErrores(nuevosErrores);
      return;
    }
    try {
      const cantidad = Number(form.cantidad);
      const detalle = esIngreso ? form.detalle.trim() : form.motivo + (form.detalle.trim() ? ` · ${form.detalle.trim()}` : '');
      const actualizado = await InventarioService.mover(
        Number(form.idProducto), esIngreso ? 'INGRESO' : 'AJUSTE', cantidad, responsableActual(), detalle
      );
      mostrar({ texto: `${cantidad > 0 ? '+' : '−'}${Math.abs(cantidad)} unidades de ${actualizado.nombre}. Stock: ${actualizado.stockDisponible ?? 0}.`, tipo: 'success' });
      setForm({ ...formInicial, categoria: form.categoria });
      setErrores({});
      await Promise.all([recargarProductos(), recargarMovimientos()]);
    } catch (err) {
      console.error(err);
      mostrar({ texto: 'No se pudo registrar el movimiento.', tipo: 'danger' });
    }
  };

  const handleFiltro = (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = event.target;
    setFiltros((prev) => ({ ...prev, [name]: value }));
  };

  const texto = filtros.buscar.trim().toLowerCase();
  const lista = movimientos.filter((m) =>
    (!texto || [m.nombre, m.usuario, m.detalle].join(' ').toLowerCase().includes(texto))
    && (!filtros.tipo || m.tipo === filtros.tipo)
    && (!filtros.desde || diaLocal(m.fecha) >= filtros.desde)
    && (!filtros.hasta || diaLocal(m.fecha) <= filtros.hasta)
  );

  const unidades = esEntero(form.cantidad) ? Number(form.cantidad) : 0;

  const clase = (campo: keyof StockFormState, base = 'form-control'): string => (errores[campo] ? `${base} is-invalid` : base);

  return (
    <>
      {aviso && <div className={`alert alert-${aviso.tipo} py-2`}>{aviso.texto}</div>}

      <div className="panel mb-4">
        <div className="panel-head">
          <div>
            <h2>Mover stock</h2>
            <p className="panel-note">Suma unidades recibidas o corrige el stock (usa números negativos para restar). Queda registrado con tu nombre.</p>
          </div>
        </div>
        <form className="row g-3 align-items-end" noValidate onSubmit={(event) => void handleGuardar(event)} aria-label="Mover stock">
          <div className="col-md-3">
            <label className="form-label" htmlFor="movCategoria">Categoría</label>
            <select id="movCategoria" name="categoria" className="form-select" value={form.categoria} onChange={handleChange}>
              <option value="">Todas las categorías</option>
              {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="col-md-5">
            <label className="form-label" htmlFor="movProducto">Producto</label>
            <select id="movProducto" name="idProducto" className={clase('idProducto', 'form-select')} value={form.idProducto} onChange={handleChange}>
              <option value="">Elige el producto</option>
              {grupos.map((g) => (
                <optgroup key={g.categoria} label={g.categoria}>
                  {g.productos.map((p) => <option key={p.idProducto} value={p.idProducto}>{p.nombre} ({p.sku}) · stock {p.stockDisponible ?? 0}</option>)}
                </optgroup>
              ))}
            </select>
            <div className="invalid-feedback">{errores.idProducto}</div>
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label" htmlFor="movCantidad">Unidades</label>
            <input id="movCantidad" name="cantidad" type="number" step="1" className={clase('cantidad')} placeholder={esIngreso ? 'Ej: 10' : 'Ej: -2'} value={form.cantidad} onChange={handleChange} />
            <div className="invalid-feedback">{errores.cantidad}</div>
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label" htmlFor="movMotivo">Motivo</label>
            <select id="movMotivo" name="motivo" className={clase('motivo', 'form-select')} value={form.motivo} onChange={handleChange}>
              {MOTIVOS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <div className="invalid-feedback">{errores.motivo}</div>
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="movDetalle">{esIngreso ? 'Proveedor y N° de factura' : 'Detalle'}</label>
            <input id="movDetalle" name="detalle" type="text" maxLength={120} className={clase('detalle')} placeholder={esIngreso ? 'Ej: Distribuidora Sur Bike · Factura 10234' : 'Ej: Faltaba 1 unidad en la vitrina'} value={form.detalle} onChange={handleChange} />
            <div className="invalid-feedback">{errores.detalle}</div>
          </div>
          <div className="col-12 d-flex flex-wrap align-items-center gap-3">
            <button className="btn btn-brand" type="submit"><i className="bi bi-check2-circle me-1"></i>Guardar movimiento</button>
            {producto && (
              <span className="small text-muted">
                Stock actual: {stockActual} · mínimo {producto.stockMinimo ?? 0}
                {unidades !== 0 && stockActual + unidades >= 0 && <> · quedará en <strong className={unidades < 0 ? 'qty-neg' : 'qty-pos'}>{stockActual + unidades}</strong></>}
              </span>
            )}
          </div>
        </form>
      </div>

      <div className="panel-head">
        <h2 className="h4 m-0" style={{ fontFamily: 'var(--adm-display)', fontWeight: 700 }}>Movimientos de inventario</h2>
      </div>
      <div className="toolbar">
        <div className="input-icon align-self-end">
          <i className="bi bi-search"></i>
          <input name="buscar" type="search" className="form-control" placeholder="Buscar producto, usuario o detalle" aria-label="Buscar en movimientos" value={filtros.buscar} onChange={handleFiltro} />
        </div>
        <div className="field">
          <label htmlFor="fMovTipo">Tipo</label>
          <select id="fMovTipo" name="tipo" className="form-select" value={filtros.tipo} onChange={handleFiltro}>
            <option value="">Todos los tipos</option>
            {(Object.keys(ETIQUETA_TIPO) as TipoMovimiento[]).map((t) => <option key={t} value={t}>{ETIQUETA_TIPO[t]}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="fMovDesde">Desde</label><input id="fMovDesde" name="desde" type="date" className="form-control" value={filtros.desde} onChange={handleFiltro} /></div>
        <div className="field"><label htmlFor="fMovHasta">Hasta</label><input id="fMovHasta" name="hasta" type="date" className="form-control" value={filtros.hasta} onChange={handleFiltro} /></div>
      </div>
      <div className="panel panel-flush">
        <div className="table-responsive">
          <table className="table adm-table">
            <thead>
              <tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th className="num">Cantidad</th><th className="num">Stock resultante</th><th>Usuario</th><th>Detalle</th></tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="text-center text-muted py-4">Cargando movimientos...</td></tr>}
              {!loading && lista.length === 0 && (
                <tr><td colSpan={7} className="text-center text-muted py-4">Sin movimientos. Registra un ingreso, ajusta el stock o haz una compra en la tienda.</td></tr>
              )}
              {lista.map((m) => (
                <tr key={m.idMovimiento}>
                  <td>{fechaCorta(m.fecha)}</td>
                  <td>{m.nombre}</td>
                  <td><span className={`tag tag-${m.tipo.toLowerCase()}`}>{ETIQUETA_TIPO[m.tipo]}</span></td>
                  <td className={`num ${m.cantidad < 0 ? 'qty-neg' : 'qty-pos'}`}>{m.cantidad > 0 ? '+' : '−'}{Math.abs(m.cantidad)}</td>
                  <td className="num">{m.stockResultante}</td>
                  <td>{m.usuario}</td>
                  <td>{m.detalle}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="table-foot">{lista.length} movimientos</p>
    </>
  );
};

export default Inventario;
