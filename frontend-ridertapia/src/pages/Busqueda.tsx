import { type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import ProductList from '../components/ProductList';
import useProductos from '../hooks/useProductos';
import { coincideBusqueda } from '../utils/formato';

const Busqueda = () => {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const { productos, loading, error } = useProductos();

  // Busca en nombre, marca, categoria, tipo y codigo
  const resultados = q.trim()
    ? productos.filter((p) => p.estado === 'PUBLICADO'
      && coincideBusqueda(q, [p.nombre, p.marca.nombre, p.categoria.nombre, p.subtipo ?? '', p.sku ?? '']))
    : [];

  const handleBuscar = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const texto = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    setParams(texto ? { q: texto } : {});
  };

  return (
    <>
      <section className="store-section py-5">
        <div className="container">
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-2" style={{ fontSize: '.85rem' }}>
              <li className="breadcrumb-item">
                <Link to="/" style={{ color: 'inherit', opacity: 0.8 }}>Inicio</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page" style={{ color: 'inherit' }}>Búsqueda</li>
            </ol>
          </nav>
          <h2 className="mb-3">{q ? `Resultados para "${q}"` : 'Buscar productos'}</h2>
          <form className="d-flex gap-2" role="search" onSubmit={handleBuscar} style={{ maxWidth: '520px' }}>
            <input key={q} name="q" type="search" className="form-control" placeholder="Ej: casco fox, neumático 29, luces" aria-label="Buscar productos" defaultValue={q} autoFocus />
            <button className="btn btn-dark" type="submit"><i className="bi bi-search me-1"></i>Buscar</button>
          </form>
        </div>
      </section>

      <section className="py-5 bg-light">
        <div className="container">
          {loading && <p className="text-muted">Cargando productos...</p>}
          {error && <p className="text-danger">No se pudieron cargar los productos.</p>}
          {!loading && (
            <>
              {q && <p className="text-muted">{resultados.length} {resultados.length === 1 ? 'producto encontrado' : 'productos encontrados'}</p>}
              <ProductList
                productos={resultados}
                conOrden={resultados.length > 0}
                mensajeVacio={q ? 'No encontramos productos con esa búsqueda. Prueba con otra palabra o revisa las categorías.' : 'Escribe qué estás buscando.'}
              />
            </>
          )}
        </div>
      </section>
    </>
  );
};

export default Busqueda;
